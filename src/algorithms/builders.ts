import { Delaunay } from 'd3-delaunay';
import type { AlgorithmParams, AnimationStep, GraphEdge, GraphType, Overlay, Point2D, PointId } from '../types/graph';

const eps = 1e-6;

function clonePoints(points: Point2D[]) {
  return points.map((p) => ({ ...p }));
}

function edgeId(a: PointId, b: PointId, directed = false, layer?: number) {
  return `${directed ? 'd' : 'u'}:${layer ?? 'x'}:${directed || a < b ? `${a}-${b}` : `${b}-${a}`}`;
}

function dist(a: Point2D, b: Point2D) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function findPoint(points: Point2D[], id: PointId) {
  const point = points.find((p) => p.id === id);
  if (!point) throw new Error(`Missing point ${id}`);
  return point;
}

function pushStep(
  steps: AnimationStep[],
  title: string,
  description: string,
  points: Point2D[],
  edges: GraphEdge[],
  overlays: Overlay[] = [],
  focusPointIds: PointId[] = [],
  focusEdgeIds: string[] = [],
) {
  steps.push({
    id: `step-${steps.length + 1}`,
    title,
    description,
    points: clonePoints(points),
    edges: edges.map((edge) => ({ ...edge })),
    overlays,
    focusPointIds,
    focusEdgeIds,
  });
}

function pairEdges(points: Point2D[], directed = false) {
  const pairs: GraphEdge[] = [];
  for (let i = 0; i < points.length; i += 1) {
    for (let j = 0; j < points.length; j += 1) {
      if (i === j || (!directed && j <= i)) continue;
      pairs.push({
        id: edgeId(points[i].id, points[j].id, directed),
        source: points[i].id,
        target: points[j].id,
        directed,
        status: 'candidate',
        weight: dist(points[i], points[j]),
      });
    }
  }
  return pairs.sort((a, b) => (a.weight ?? 0) - (b.weight ?? 0));
}

function blockersInLune(points: Point2D[], p: Point2D, q: Point2D) {
  const radius = dist(p, q);
  return points.filter((r) => r.id !== p.id && r.id !== q.id && dist(p, r) < radius - eps && dist(q, r) < radius - eps);
}

function blockersInDiameterCircle(points: Point2D[], p: Point2D, q: Point2D) {
  const center = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
  const radius = dist(p, q) / 2;
  return points.filter((r) => r.id !== p.id && r.id !== q.id && Math.hypot(r.x - center.x, r.y - center.y) < radius - eps);
}

function nearest(points: Point2D[], p: Point2D, count: number) {
  return points
    .filter((q) => q.id !== p.id)
    .map((q) => ({ point: q, distance: dist(p, q) }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, count);
}

function finalKeptStep(steps: AnimationStep[], points: Point2D[], edges: GraphEdge[], title = '完成构建') {
  pushStep(steps, title, '所有候选都已检查，绿色边组成当前图结构。', points, edges.filter((e) => e.status === 'kept' || e.status === 'added').map((e) => ({ ...e, status: 'kept' })));
}

function bruteDelaunayData(points: Point2D[]) {
  const edgeMap = new Map<string, GraphEdge>();
  const triangles: [PointId, PointId, PointId][] = [];

  if (points.length < 2) return { edges: [] as GraphEdge[], triangles };
  if (points.length === 2) {
    const [a, b] = points;
    return {
      edges: [{
        id: edgeId(a.id, b.id),
        source: a.id,
        target: b.id,
        directed: false,
        status: 'kept' as const,
        weight: dist(a, b),
      }],
      triangles,
    };
  }

  for (let i = 0; i < points.length; i += 1) {
    for (let j = i + 1; j < points.length; j += 1) {
      for (let k = j + 1; k < points.length; k += 1) {
        const a = points[i];
        const b = points[j];
        const c = points[k];
        const circle = circumcircle(a, b, c);
        if (!circle) continue;
        const hasInsidePoint = points.some((point) => (
          point.id !== a.id
          && point.id !== b.id
          && point.id !== c.id
          && Math.hypot(point.x - circle.center.x, point.y - circle.center.y) < circle.radius - eps
        ));
        if (hasInsidePoint) continue;
        triangles.push([a.id, b.id, c.id]);
        for (const [source, target] of [[a, b], [b, c], [c, a]] as [Point2D, Point2D][]) {
          edgeMap.set(edgeId(source.id, target.id), {
            id: edgeId(source.id, target.id),
            source: source.id,
            target: target.id,
            directed: false,
            status: 'kept',
            weight: dist(source, target),
          });
        }
      }
    }
  }

  if (!edgeMap.size) {
    const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
    for (let i = 0; i < sorted.length - 1; i += 1) {
      const a = sorted[i];
      const b = sorted[i + 1];
      edgeMap.set(edgeId(a.id, b.id), {
        id: edgeId(a.id, b.id),
        source: a.id,
        target: b.id,
        directed: false,
        status: 'kept',
        weight: dist(a, b),
      });
    }
  }

  return { edges: [...edgeMap.values()].sort((a, b) => a.id.localeCompare(b.id)), triangles };
}

function delaunayData(points: Point2D[], width: number, height: number) {
  if (points.length === 0) {
    return { edges: [] as GraphEdge[], triangles: [] as [PointId, PointId, PointId][], voronoiCells: [] as string[] };
  }
  if (points.length === 1) {
    return {
      edges: [] as GraphEdge[],
      triangles: [] as [PointId, PointId, PointId][],
      voronoiCells: [`M 0,0 L ${width},0 L ${width},${height} L 0,${height} Z`],
    };
  }
  const delaunay = Delaunay.from(
    points,
    (p: Point2D) => p.x,
    (p: Point2D) => p.y,
  );
  const edgeMap = new Map<string, GraphEdge>();
  for (let i = 0; i < points.length; i += 1) {
    for (const n of delaunay.neighbors(i)) {
      const a = points[i];
      const b = points[n];
      edgeMap.set(edgeId(a.id, b.id), {
        id: edgeId(a.id, b.id),
        source: a.id,
        target: b.id,
        directed: false,
        status: 'kept',
        weight: dist(a, b),
      });
    }
  }

  const triangles: [PointId, PointId, PointId][] = [];
  for (let i = 0; i < delaunay.triangles.length; i += 3) {
    const a = points[delaunay.triangles[i]];
    const b = points[delaunay.triangles[i + 1]];
    const c = points[delaunay.triangles[i + 2]];
    if (a && b && c && a.id !== b.id && b.id !== c.id && c.id !== a.id) triangles.push([a.id, b.id, c.id]);
  }

  const voronoi = delaunay.voronoi([0, 0, width, height]);
  const voronoiCells = points
    .map((_, index) => voronoi.cellPolygon(index))
    .filter(Boolean)
    .map((polygon) => `M ${polygon!.map((p: [number, number]) => `${p[0]},${p[1]}`).join(' L ')} Z`);

  return { edges: [...edgeMap.values()].sort((a, b) => a.id.localeCompare(b.id)), triangles, voronoiCells };
}

interface FortuneEvent {
  type: 'site' | 'circle';
  x: number;
  y: number;
  siteIds: PointId[];
  center?: { x: number; y: number };
  radius?: number;
  arcTriple?: [PointId, PointId, PointId];
  disappearingArcId?: PointId;
}

function circumcircle(a: Point2D, b: Point2D, c: Point2D) {
  const denominator = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(denominator) < eps) return undefined;
  const aa = a.x * a.x + a.y * a.y;
  const bb = b.x * b.x + b.y * b.y;
  const cc = c.x * c.x + c.y * c.y;
  const x = (aa * (b.y - c.y) + bb * (c.y - a.y) + cc * (a.y - b.y)) / denominator;
  const y = (aa * (c.x - b.x) + bb * (a.x - c.x) + cc * (b.x - a.x)) / denominator;
  const radius = Math.hypot(x - a.x, y - a.y);
  return { center: { x, y }, radius };
}

function fortuneEvents(points: Point2D[], triangles: [PointId, PointId, PointId][]) {
  const pointMap = new Map(points.map((point) => [point.id, point]));
  const events: FortuneEvent[] = points.map((point) => ({ type: 'site', x: point.x, y: point.y, siteIds: [point.id] }));
  for (const ids of triangles) {
    const [a, b, c] = ids.map((id) => pointMap.get(id));
    if (!a || !b || !c) continue;
    const circle = circumcircle(a, b, c);
    if (!circle) continue;
    events.push({
      type: 'circle',
      x: circle.center.x + circle.radius,
      y: circle.center.y,
      siteIds: ids,
      center: circle.center,
      radius: circle.radius,
    });
  }
  return events.sort((a, b) => a.x - b.x || (a.type === b.type ? a.y - b.y : a.type === 'site' ? -1 : 1));
}

function parabolaX(site: Point2D, sweepX: number, y: number) {
  const delta = sweepX - site.x;
  if (delta <= eps) return undefined;
  return (sweepX + site.x) / 2 - ((y - site.y) * (y - site.y)) / (2 * delta);
}

function beachLineState(processed: Point2D[], sweepX: number, width: number, height: number) {
  if (!processed.length) return { beachLinePaths: [] as string[], parabolaPaths: [] as { siteId: PointId; path: string }[], breakpoints: [] as { x: number; y: number; leftSiteId: PointId; rightSiteId: PointId }[], beachLineQueue: [] as PointId[] };
  const yMin = -60;
  const yMax = height + 60;
  const step = 3;
  const samples: { x: number; y: number; owner: PointId }[] = [];
  const parabolaPaths = processed
    .map((site) => {
      const points: string[] = [];
      for (let y = yMin; y <= yMax; y += step) {
        const x = parabolaX(site, sweepX, y);
        if (x === undefined) continue;
        const clampedX = Math.max(-80, Math.min(width + 80, x));
        points.push(`${clampedX.toFixed(2)},${y}`);
      }
      return points.length > 1 ? { siteId: site.id, path: `M ${points.join(' L ')}` } : undefined;
    })
    .filter(Boolean) as { siteId: PointId; path: string }[];

  for (let y = yMin; y <= yMax; y += step) {
    let best: { x: number; owner: PointId } | undefined;
    for (const site of processed) {
      const x = parabolaX(site, sweepX, y);
      if (x === undefined) continue;
      if (!best || x > best.x) best = { x, owner: site.id };
    }
    if (best) samples.push({ x: Math.max(-80, Math.min(width + 80, best.x)), y, owner: best.owner });
  }
  const paths: string[] = [];
  const breakpoints: { x: number; y: number; leftSiteId: PointId; rightSiteId: PointId }[] = [];
  const beachLineQueue: PointId[] = [];
  let segment: typeof samples = [];
  for (const sample of samples) {
    if (segment.length && segment[segment.length - 1].owner !== sample.owner) {
      if (segment.length > 1) paths.push(`M ${segment.map((item) => `${item.x.toFixed(2)},${item.y}`).join(' L ')}`);
      const previous = segment[segment.length - 1];
      breakpoints.push({
        x: (previous.x + sample.x) / 2,
        y: (previous.y + sample.y) / 2,
        leftSiteId: previous.owner,
        rightSiteId: sample.owner,
      });
      beachLineQueue.push(segment[0].owner);
      segment = [];
    }
    segment.push(sample);
  }
  if (segment.length > 1) {
    paths.push(`M ${segment.map((item) => `${item.x.toFixed(2)},${item.y}`).join(' L ')}`);
    beachLineQueue.push(segment[0].owner);
  }
  return { beachLinePaths: paths, parabolaPaths, breakpoints, beachLineQueue };
}

function circleArcTriple(queue: PointId[], eventSiteIds: PointId[]) {
  if (queue.length >= 3) {
    for (let i = 0; i <= queue.length - 3; i += 1) {
      const triple = queue.slice(i, i + 3) as [PointId, PointId, PointId];
      if (eventSiteIds.every((id) => triple.includes(id))) return triple;
    }
  }
  return eventSiteIds.slice(0, 3) as [PointId, PointId, PointId];
}

function buildVoronoi(points: Point2D[], params: AlgorithmParams) {
  const steps: AnimationStep[] = [];
  const data = delaunayData(points, params.width, params.height);
  const events = fortuneEvents(points, data.triangles);
  const processed = new Set<PointId>();
  pushStep(
    steps,
    '初始化 Fortune 事件队列',
    `将 ${points.length} 个 site 按 x 坐标排序。扫描线将从左向右移动；beach line 是已处理 site 与扫描线等距的抛物线下包络的旋转等价形式。`,
    points,
    [],
    [{ type: 'fortune', sweepX: 0, beachLinePaths: [], parabolaPaths: [], breakpoints: [], beachLineQueue: [], cells: data.voronoiCells, processedSiteIds: [] }],
  );
  for (const event of events) {
    if (event.type === 'site') processed.add(event.siteIds[0]);
    const sweepX = Math.max(0, Math.min(params.width, event.x + (event.type === 'site' ? 0.5 : 0)));
    const processedPoints = points.filter((point) => processed.has(point.id));
    const state = beachLineState(processedPoints, sweepX + 0.5, params.width, params.height);
    if (event.type === 'circle') {
      event.arcTriple = circleArcTriple(state.beachLineQueue, event.siteIds);
      event.disappearingArcId = event.arcTriple[1];
    }
    const overlay: Overlay = {
      type: 'fortune',
      sweepX,
      beachLinePaths: state.beachLinePaths,
      parabolaPaths: state.parabolaPaths,
      breakpoints: state.breakpoints,
      beachLineQueue: state.beachLineQueue,
      cells: data.voronoiCells,
      processedSiteIds: [...processed],
      event,
    };
    if (event.type === 'site') {
      const site = findPoint(points, event.siteIds[0]);
      pushStep(
        steps,
        `Site Event：${site.id}`,
        `扫描线到达 x=${site.x.toFixed(0)}。${site.id} 被插入 beach line；若它命中普通弧，会分裂该弧并产生两个 breakpoint。画布已标出当前可见 breakpoint。`,
        points,
        [],
        [overlay],
        [site.id],
      );
    } else if (event.center && event.radius) {
      pushStep(
        steps,
        `Circle Event：${event.siteIds.join(' / ')}`,
        `三条相邻 beach-line 弧 ${event.arcTriple?.join(' → ') ?? event.siteIds.join(' → ')} 发生共圆事件；中间弧 ${event.disappearingArcId ?? event.siteIds[1]} 消失，breakpoint 在 (${event.center.x.toFixed(1)}, ${event.center.y.toFixed(1)}) 会合，形成 Voronoi 顶点。`,
        points,
        [],
        [overlay],
        event.siteIds,
      );
    }
  }
  pushStep(
    steps,
    '扫描完成',
    'Site events 和有效 circle events 已处理完毕。将未封闭的 Voronoi 边延伸到画布边界，得到完整 Voronoi Diagram。',
    points,
    [],
    [{ type: 'voronoi', cells: data.voronoiCells }],
  );
  return steps;
}

function buildDelaunay(points: Point2D[], params: AlgorithmParams) {
  const steps: AnimationStep[] = [];
  const data = delaunayData(points, params.width, params.height);
  const kept: GraphEdge[] = [];
  pushStep(steps, '显示点集', 'Delaunay Graph 由空外接圆三角形诱导。', points, []);
  data.triangles.forEach((triangle) => {
    const [aId, bId, cId] = triangle;
    const triEdges = [
      { source: aId, target: bId },
      { source: bId, target: cId },
      { source: cId, target: aId },
    ].map(({ source, target }) => ({
      id: edgeId(source, target),
      source,
      target,
      directed: false,
      status: 'candidate' as const,
    }));
    const newEdges = triEdges.filter((edge) => !kept.some((e) => e.id === edge.id)).map((edge) => ({ ...edge, status: 'kept' as const }));
    kept.push(...newEdges);
    pushStep(steps, '检查 Delaunay 三角形', '该三角形来自 d3-delaunay；它的边会加入 Delaunay Graph。', points, [...kept, ...triEdges], [{ type: 'triangle', points: triangle, status: 'candidate', label: '空外接圆三角形' }], triangle, triEdges.map((e) => e.id));
  });
  finalKeptStep(steps, points, data.edges);
  return steps;
}

function buildDelaunayDivide(points: Point2D[], params: AlgorithmParams) {
  const steps: AnimationStep[] = [];
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const finalData = bruteDelaunayData(points);
  const kept = new Map<string, GraphEdge>();

  pushStep(
    steps,
    '按 x 坐标排序',
    `分治法先将点从左到右排序：${sorted.map((point) => point.id).join(' < ')}。随后递归拆成左右子问题。`,
    points,
    [],
    [],
    sorted.map((point) => point.id),
  );

  const solve = (subset: Point2D[], depth: number): GraphEdge[] => {
    const ids = subset.map((point) => point.id);
    if (subset.length <= 1) {
      pushStep(steps, `子问题 depth=${depth}`, `子集 ${ids.join(', ')} 只有 ${subset.length} 个点，不产生 Delaunay 边。`, points, [...kept.values()], [], ids);
      return [];
    }

    if (subset.length <= 3) {
      const local = bruteDelaunayData(subset);
      for (const edge of local.edges) kept.set(edge.id, { ...edge, status: 'kept' });
      const overlays: Overlay[] = local.triangles.map((triangle) => ({ type: 'triangle', points: triangle, status: 'kept', label: 'base case empty circumcircle' }));
      pushStep(
        steps,
        `直接求解子问题 depth=${depth}`,
        `子集 ${ids.join(', ')} 规模不超过 3，直接用空外接圆条件得到局部 Delaunay 结构。`,
        points,
        [...kept.values()],
        overlays,
        ids,
        local.edges.map((edge) => edge.id),
      );
      return local.edges;
    }

    const mid = Math.floor(subset.length / 2);
    const left = subset.slice(0, mid);
    const right = subset.slice(mid);
    const splitX = (left[left.length - 1].x + right[0].x) / 2;
    pushStep(
      steps,
      `划分子问题 depth=${depth}`,
      `用 x=${splitX.toFixed(1)} 将 ${ids.join(', ')} 分为左侧 ${left.map((point) => point.id).join(', ')} 和右侧 ${right.map((point) => point.id).join(', ')}。`,
      points,
      [...kept.values()],
      [{ type: 'partition', axis: 'x', value: splitX, label: `split d=${depth}` }],
      ids,
    );

    const leftEdges = solve(left, depth + 1);
    const rightEdges = solve(right, depth + 1);
    for (const edge of [...leftEdges, ...rightEdges]) kept.set(edge.id, { ...edge, status: 'kept' });

    const leftIds = new Set(left.map((point) => point.id));
    const rightIds = new Set(right.map((point) => point.id));
    const mergedIds = new Set(ids);
    const crossEdges = finalData.edges.filter((edge) => (
      mergedIds.has(edge.source)
      && mergedIds.has(edge.target)
      && ((leftIds.has(edge.source) && rightIds.has(edge.target)) || (leftIds.has(edge.target) && rightIds.has(edge.source)))
    ));
    const candidateEdges: GraphEdge[] = crossEdges.map((edge) => ({ ...edge, status: 'candidate' }));
    pushStep(
      steps,
      `合并左右子图 depth=${depth}`,
      crossEdges.length
        ? `从左右凸包之间寻找合法跨边；这里展示最终通过空外接圆检验的跨边候选：${crossEdges.map((edge) => `${edge.source}-${edge.target}`).join(', ')}。`
        : '左右子图在该层没有产生新的跨边；直接合并局部结果。',
      points,
      [...kept.values(), ...candidateEdges],
      [{ type: 'partition', axis: 'x', value: splitX, label: `merge d=${depth}` }],
      ids,
      candidateEdges.map((edge) => edge.id),
    );

    for (const edge of crossEdges) kept.set(edge.id, { ...edge, status: 'kept', reason: 'merge cross edge passes empty circumcircle test' });
    const localFinalEdges = finalData.edges.filter((edge) => mergedIds.has(edge.source) && mergedIds.has(edge.target));
    pushStep(
      steps,
      `完成合并 depth=${depth}`,
      `左右局部三角剖分已通过跨边缝合。保留边数：${localFinalEdges.length}。`,
      points,
      localFinalEdges.map((edge) => ({ ...edge, status: 'kept' as const })),
      [],
      ids,
      crossEdges.map((edge) => edge.id),
    );

    return localFinalEdges;
  };

  solve(sorted, 0);
  finalKeptStep(steps, points, finalData.edges, '分治法 Delaunay 构建完成');
  return steps;
}

function buildRng(points: Point2D[]) {
  const steps: AnimationStep[] = [];
  const kept: GraphEdge[] = [];
  pushStep(steps, '开始 RNG 检查', '逐条候选边检查 lune 区域是否存在阻挡点。', points, []);
  for (const edge of pairEdges(points)) {
    const p = findPoint(points, edge.source);
    const q = findPoint(points, edge.target);
    const blockers = blockersInLune(points, p, q);
    const candidate = { ...edge, status: 'candidate' as const };
    pushStep(steps, `候选边 ${p.id}-${q.id}`, '两个同半径圆的交叠区域是 lune；若存在第三点则当前边被剪掉。', points, [...kept, candidate], [{ type: 'lune', p: p.id, q: q.id, radius: dist(p, q), blockers: blockers.map((b) => b.id) }], [p.id, q.id], [candidate.id]);
    if (blockers.length) {
      pushStep(steps, '删除候选边', `${blockers[0].id} 落在 lune 内，因此 ${p.id}-${q.id} 不是相对邻居。`, points, [...kept, { ...edge, status: 'deleted', reason: `${blockers[0].id} blocks lune` }], [{ type: 'lune', p: p.id, q: q.id, radius: dist(p, q), blockers: blockers.map((b) => b.id) }], [p.id, q.id, blockers[0].id], [edge.id]);
    } else {
      kept.push({ ...edge, status: 'kept', reason: 'lune is empty' });
      pushStep(steps, '保留边', `lune(${p.id}, ${q.id}) 为空，保留这条无向边。`, points, kept, [{ type: 'lune', p: p.id, q: q.id, radius: dist(p, q), blockers: [] }], [p.id, q.id], [edge.id]);
    }
  }
  finalKeptStep(steps, points, kept);
  return steps;
}

function buildRngStar(points: Point2D[]) {
  const steps: AnimationStep[] = [];
  const kept: GraphEdge[] = [];
  pushStep(
    steps,
    '开始构建 RNG*',
    '对每个起点 p 独立处理：候选按 d(p,·) 递增排序，选择最近未处理点 r，再用 r 剪枝剩余候选。',
    points,
    [],
  );

  for (const p of points) {
    let candidates = points
      .filter((point) => point.id !== p.id)
      .sort((a, b) => dist(p, a) - dist(p, b));
    const initialCandidates: GraphEdge[] = candidates.map((candidate) => ({
      id: edgeId(p.id, candidate.id, true),
      source: p.id,
      target: candidate.id,
      directed: true,
      status: 'candidate',
      weight: dist(p, candidate),
      reason: `d(${p.id},${candidate.id}) = ${dist(p, candidate).toFixed(2)}`,
    }));
    pushStep(
      steps,
      `排序 ${p.id} 的候选集`,
      `按到 ${p.id} 的距离从近到远排列：${candidates.map((candidate) => `${candidate.id}(${dist(p, candidate).toFixed(1)})`).join(' < ')}。`,
      points,
      [...kept, ...initialCandidates],
      [],
      [p.id],
      initialCandidates.map((edge) => edge.id),
    );

    while (candidates.length) {
      const r = candidates.shift()!;
      const selectedEdge: GraphEdge = {
        id: edgeId(p.id, r.id, true),
        source: p.id,
        target: r.id,
        directed: true,
        status: 'kept',
        weight: dist(p, r),
        reason: `${r.id} 是当前最近的未剪枝候选`,
      };
      kept.push(selectedEdge);
      pushStep(
        steps,
        `选择出邻居 ${p.id} → ${r.id}`,
        `${r.id} 是当前最近的未处理候选，添加有向边 ${p.id} → ${r.id}。`,
        points,
        kept,
        [{ type: 'searchPath', pointIds: [p.id, r.id], label: 'selected neighbor' }],
        [p.id, r.id],
        [selectedEdge.id],
      );

      const survivors: Point2D[] = [];
      for (const s of candidates) {
        const distancePS = dist(p, s);
        const distanceRS = dist(r, s);
        const shouldPrune = distancePS > distanceRS;
        const candidateEdge: GraphEdge = {
          id: edgeId(p.id, s.id, true),
          source: p.id,
          target: s.id,
          directed: true,
          status: shouldPrune ? 'blocked' : 'candidate',
          weight: distancePS,
          reason: `d(${p.id},${s.id})=${distancePS.toFixed(2)} ${shouldPrune ? '>' : '≤'} d(${r.id},${s.id})=${distanceRS.toFixed(2)}`,
        };
        const comparisonEdge: GraphEdge = {
          id: `compare:${p.id}:${r.id}:${s.id}`,
          source: r.id,
          target: s.id,
          directed: false,
          status: 'highlight',
          weight: distanceRS,
          reason: `比较边 ${r.id}-${s.id}`,
        };
        pushStep(
          steps,
          shouldPrune ? `剪枝 ${p.id} → ${s.id}` : `保留候选 ${p.id} → ${s.id}`,
          shouldPrune
            ? `${distancePS.toFixed(2)} > ${distanceRS.toFixed(2)}，经 ${r.id} 到 ${s.id} 更近，删除候选边 ${p.id} → ${s.id}。`
            : `${distancePS.toFixed(2)} ≤ ${distanceRS.toFixed(2)}，${r.id} 不能替代 ${p.id} → ${s.id}，候选继续保留。`,
          points,
          [...kept, candidateEdge, comparisonEdge],
          [{ type: 'searchPath', pointIds: [p.id, r.id, s.id], label: 'pruning comparison' }],
          [p.id, r.id, s.id],
          [candidateEdge.id],
        );
        if (!shouldPrune) survivors.push(s);
      }
      candidates = survivors;
    }
  }

  finalKeptStep(steps, points, kept, 'RNG* 构建完成');
  return steps;
}

function buildGabriel(points: Point2D[]) {
  const steps: AnimationStep[] = [];
  const kept: GraphEdge[] = [];
  pushStep(steps, '开始 Gabriel 检查', '逐条候选边检查以边为直径的圆是否为空。', points, []);
  for (const edge of pairEdges(points)) {
    const p = findPoint(points, edge.source);
    const q = findPoint(points, edge.target);
    const blockers = blockersInDiameterCircle(points, p, q);
    const center = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
    const radius = dist(p, q) / 2;
    const overlay: Overlay = { type: 'circle', center, radius, status: blockers.length ? 'blocked' : 'empty', label: 'diameter circle' };
    pushStep(steps, `候选边 ${p.id}-${q.id}`, 'Gabriel Graph 的空区域比 RNG 的 lune 更小。', points, [...kept, { ...edge, status: 'candidate' }], [overlay], [p.id, q.id], [edge.id]);
    if (blockers.length) {
      pushStep(steps, '删除候选边', `${blockers[0].id} 位于直径圆内，删除 ${p.id}-${q.id}。`, points, [...kept, { ...edge, status: 'deleted' }], [overlay], [p.id, q.id, blockers[0].id], [edge.id]);
    } else {
      kept.push({ ...edge, status: 'kept' });
      pushStep(steps, '保留边', `直径圆为空，保留 ${p.id}-${q.id}。`, points, kept, [overlay], [p.id, q.id], [edge.id]);
    }
  }
  finalKeptStep(steps, points, kept);
  return steps;
}

function buildUrquhart(points: Point2D[], params: AlgorithmParams) {
  const steps: AnimationStep[] = [];
  const data = delaunayData(points, params.width, params.height);
  const kept = new Map(data.edges.map((edge) => [edge.id, { ...edge, status: 'kept' as const }]));
  pushStep(steps, '先构造 Delaunay', 'Urquhart Graph 从 Delaunay Graph 出发，逐个三角形删除最长边。', points, [...kept.values()]);
  data.triangles.forEach((triangle) => {
    const [aId, bId, cId] = triangle;
    const candidates = [
      [aId, bId],
      [bId, cId],
      [cId, aId],
    ].map(([a, b]) => ({ id: edgeId(a, b), source: a, target: b, length: dist(findPoint(points, a), findPoint(points, b)) }));
    const longest = candidates.sort((a, b) => b.length - a.length)[0];
    pushStep(steps, '寻找三角形最长边', `三角形 ${triangle.join(', ')} 中最长边是 ${longest.source}-${longest.target}。`, points, [...kept.values(), { ...longest, directed: false, status: 'highlight' }], [{ type: 'triangle', points: triangle, status: 'candidate' }], triangle, [longest.id]);
    kept.delete(longest.id);
    pushStep(steps, '删除最长边', '删除每个 Delaunay 三角形的最长边，剩余边组成 Urquhart 近似图。', points, [...kept.values(), { ...longest, directed: false, status: 'deleted' }], [{ type: 'triangle', points: triangle, status: 'deleted' }], triangle, [longest.id]);
  });
  finalKeptStep(steps, points, [...kept.values()]);
  return steps;
}

function buildMrng(points: Point2D[]) {
  const steps: AnimationStep[] = [];
  const kept: GraphEdge[] = [];
  pushStep(steps, '开始严格 MRNG 构建', '每个起点 p 独立扫描全部候选；候选 pq 不是任何已选三角形中的唯一最长边时才保留。', points, []);
  for (const p of points) {
    const selected: Point2D[] = [];
    const ordered = nearest(points, p, points.length - 1);
    pushStep(
      steps,
      `排序 ${p.id} 的全部候选`,
      ordered.map(({ point, distance }) => `${point.id}(${distance.toFixed(1)})`).join(' < '),
      points,
      kept,
      [],
      [p.id],
    );
    for (const { point: q } of ordered) {
      const distancePQ = dist(p, q);
      const blockers = selected.filter((r) => distancePQ > dist(p, r) + eps && distancePQ > dist(q, r) + eps);
      const edge: GraphEdge = {
        id: edgeId(p.id, q.id, true),
        source: p.id,
        target: q.id,
        directed: true,
        status: 'candidate',
        weight: distancePQ,
      };
      pushStep(
        steps,
        `检查 ${p.id} → ${q.id}`,
        '检查已选邻居 r 是否使 pq 成为三角形 pqr 的唯一最长边。',
        points,
        [...kept, edge],
        [{ type: 'lune', p: p.id, q: q.id, radius: distancePQ, blockers: blockers.map((b) => b.id) }],
        [p.id, q.id, ...blockers.map((b) => b.id)],
        [edge.id],
      );
      if (blockers.length) {
        const blocker = blockers[0];
        pushStep(
          steps,
          'MRNG 最长边剪枝',
          `d(${p.id},${q.id})=${distancePQ.toFixed(2)} 同时大于 d(${p.id},${blocker.id})=${dist(p, blocker).toFixed(2)} 和 d(${q.id},${blocker.id})=${dist(q, blocker).toFixed(2)}，删除 ${p.id} → ${q.id}。`,
          points,
          [...kept, { ...edge, status: 'blocked', reason: `${blocker.id} makes pq the longest edge` }],
          [{ type: 'lune', p: p.id, q: q.id, radius: distancePQ, blockers: blockers.map((b) => b.id) }],
          [p.id, q.id, blocker.id],
          [edge.id],
        );
      } else {
        selected.push(q);
        kept.push({ ...edge, status: 'kept', reason: 'pq is not the unique longest edge for any selected neighbor' });
        pushStep(steps, '保留 MRNG 出边', `没有已选邻居使 pq 成为唯一最长边，保留 ${p.id} → ${q.id}。`, points, kept, [], [p.id, q.id], [edge.id]);
      }
    }
  }
  finalKeptStep(steps, points, kept, '严格 MRNG 构建完成');
  return steps;
}

function buildNng(points: Point2D[], k: number) {
  const steps: AnimationStep[] = [];
  const kept: GraphEdge[] = [];
  pushStep(steps, k === 1 ? '开始 NNG' : `开始 ${k}-NNG`, '逐个点扫描距离最近的候选并建立有向邻居关系。', points, []);
  for (const p of points) {
    const candidates = nearest(points, p, k);
    candidates.forEach(({ point: q }, index) => {
      const edge: GraphEdge = { id: edgeId(p.id, q.id, true), source: p.id, target: q.id, directed: true, status: 'kept', weight: dist(p, q) };
      kept.push(edge);
      pushStep(steps, `${p.id} 的第 ${index + 1} 近邻`, `${q.id} 是当前最近候选之一，加入 ${p.id} 的邻居列表。`, points, kept, [{ type: 'searchPath', pointIds: [p.id, q.id], label: 'nearest' }], [p.id, q.id], [edge.id]);
    });
  }
  finalKeptStep(steps, points, kept);
  return steps;
}

interface NeighborEntry {
  id: PointId;
  distance: number;
  isNew: boolean;
}

function seededRandom(points: Point2D[]) {
  let seed = 2166136261;
  for (const point of points) {
    const value = `${point.id}:${point.x.toFixed(3)}:${point.y.toFixed(3)}`;
    for (let i = 0; i < value.length; i += 1) {
      seed ^= value.charCodeAt(i);
      seed = Math.imul(seed, 16777619);
    }
  }
  return () => {
    seed += 0x6d2b79f5;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildNnDescent(points: Point2D[], params: AlgorithmParams) {
  const steps: AnimationStep[] = [];
  const k = Math.min(params.k, Math.max(1, points.length - 1));
  const lists = new Map<PointId, NeighborEntry[]>();
  const random = seededRandom(points);

  for (const p of points) {
    const shuffled = points.filter((q) => q.id !== p.id);
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    lists.set(
      p.id,
      shuffled.slice(0, k).map((q) => ({ id: q.id, distance: dist(p, q), isNew: true })).sort((a, b) => a.distance - b.distance),
    );
  }

  const snapshotEdges = (status: GraphEdge['status'] = 'kept'): GraphEdge[] =>
    [...lists.entries()].flatMap(([source, entries]) => entries.map((entry) => ({
      id: edgeId(source, entry.id, true),
      source,
      target: entry.id,
      directed: true,
      status,
      weight: entry.distance,
      reason: entry.isNew ? 'new neighbor' : 'old neighbor',
    })));

  const tryInsert = (sourceId: PointId, targetId: PointId) => {
    if (sourceId === targetId) return undefined;
    const source = findPoint(points, sourceId);
    const target = findPoint(points, targetId);
    const entries = lists.get(sourceId)!;
    if (entries.some((entry) => entry.id === targetId)) return undefined;
    const distance = dist(source, target);
    const worst = entries[entries.length - 1];
    if (entries.length >= k && distance >= worst.distance - eps) return undefined;
    const removed = entries.length >= k ? entries.pop() : undefined;
    entries.push({ id: targetId, distance, isNew: true });
    entries.sort((a, b) => a.distance - b.distance);
    return { removed, distance };
  };

  pushStep(steps, '随机初始化 kNN 列表', `为每个点随机选择 ${k} 个不同邻居，并全部标记为 new。随机种子由当前点集确定，便于复现实验。`, points, snapshotEdges('candidate'));

  const convergenceThreshold = 0.001 * points.length * k;
  const maxIterations = 50;
  let round = 0;
  let updates = Number.POSITIVE_INFINITY;

  while (updates > convergenceThreshold && round < maxIterations) {
    round += 1;
    updates = 0;
    const forwardNew = new Map<PointId, Set<PointId>>();
    const forwardOld = new Map<PointId, Set<PointId>>();
    const reverseNew = new Map<PointId, Set<PointId>>();
    const reverseOld = new Map<PointId, Set<PointId>>();

    for (const point of points) {
      forwardNew.set(point.id, new Set());
      forwardOld.set(point.id, new Set());
      reverseNew.set(point.id, new Set());
      reverseOld.set(point.id, new Set());
    }

    for (const point of points) {
      for (const entry of lists.get(point.id) ?? []) {
        const forward = entry.isNew ? forwardNew : forwardOld;
        const reverse = entry.isNew ? reverseNew : reverseOld;
        forward.get(point.id)!.add(entry.id);
        reverse.get(entry.id)!.add(point.id);
        entry.isNew = false;
      }
    }

    const comparedPairs = new Set<string>();
    const comparePair = (a: PointId, b: PointId, pivot: PointId) => {
      if (a === b) return;
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      if (comparedPairs.has(key)) return;
      comparedPairs.add(key);

      for (const [sourceId, targetId] of [[a, b], [b, a]] as [PointId, PointId][]) {
        const result = tryInsert(sourceId, targetId);
        if (!result) continue;
        updates += 1;
        const addedEdge: GraphEdge = {
          id: edgeId(sourceId, targetId, true),
          source: sourceId,
          target: targetId,
          directed: true,
          status: 'added',
          weight: result.distance,
          reason: `Local Join via ${pivot}`,
        };
        const removedEdge: GraphEdge | undefined = result.removed ? {
          id: edgeId(sourceId, result.removed.id, true),
          source: sourceId,
          target: result.removed.id,
          directed: true,
          status: 'removed',
          weight: result.removed.distance,
          reason: 'replaced farthest neighbor',
        } : undefined;
        pushStep(
          steps,
          `第 ${round} 轮 Local Join`,
          `${sourceId} 通过枢轴 ${pivot} 发现 ${targetId}：距离 ${result.distance.toFixed(2)}${removedEdge ? ` 小于最远邻居 ${removedEdge.target} 的 ${removedEdge.weight!.toFixed(2)}` : ''}。`,
          points,
          removedEdge ? [...snapshotEdges(), addedEdge, removedEdge] : [...snapshotEdges(), addedEdge],
          [{ type: 'searchPath', pointIds: [sourceId, pivot, targetId], label: 'local join' }],
          [sourceId, pivot, targetId, ...(removedEdge ? [removedEdge.target] : [])],
          [addedEdge.id],
        );
      }
    };

    for (const pivot of points) {
      const newPool = new Set([...(forwardNew.get(pivot.id) ?? []), ...(reverseNew.get(pivot.id) ?? [])]);
      const oldPool = new Set([...(forwardOld.get(pivot.id) ?? []), ...(reverseOld.get(pivot.id) ?? [])]);
      const newIds = [...newPool].filter((id) => id !== pivot.id);
      const oldIds = [...oldPool].filter((id) => id !== pivot.id);

      for (let i = 0; i < newIds.length; i += 1) {
        for (let j = i + 1; j < newIds.length; j += 1) comparePair(newIds[i], newIds[j], pivot.id);
        for (const oldId of oldIds) comparePair(newIds[i], oldId, pivot.id);
      }
    }

    pushStep(
      steps,
      `第 ${round} 轮结束`,
      `本轮产生 ${updates} 次有向邻居更新；停止阈值为 ${convergenceThreshold.toFixed(3)}。${updates <= convergenceThreshold ? ' 已收敛。' : ' 继续下一轮。'}`,
      points,
      snapshotEdges(),
    );
  }

  finalKeptStep(steps, points, snapshotEdges(), round >= maxIterations && updates > convergenceThreshold ? 'NN-Descent 达到安全迭代上限' : 'NN-Descent 收敛');
  return steps;
}

function buildNsg(points: Point2D[], params: AlgorithmParams) {
  const steps: AnimationStep[] = [];
  if (!points.length) return steps;
  const k = Math.min(params.k, Math.max(1, points.length - 1));
  const maxDegree = Math.min(params.maxDegree, Math.max(1, points.length - 1));
  const searchPoolSize = Math.min(points.length, Math.max(k, maxDegree * 2, 10));
  const knn = new Map<PointId, PointId[]>();
  for (const point of points) knn.set(point.id, nearest(points, point, k).map(({ point: neighbor }) => neighbor.id));

  const knnEdges: GraphEdge[] = [...knn.entries()].flatMap(([source, targets]) => targets.map((target) => ({
    id: `knn:${source}:${target}`,
    source,
    target,
    directed: true,
    status: 'candidate' as const,
    weight: dist(findPoint(points, source), findPoint(points, target)),
  })));
  pushStep(steps, `构造 ${k}-NN 预图`, '教学规模使用精确 kNN 图作为 NSG 的输入预图；后续搜索只沿这些有向邻接边展开。', points, knnEdges);

  const searchOnGraph = (entryId: PointId, query: Point2D) => {
    const pool = new Map<PointId, { distance: number; checked: boolean }>();
    const checkedOrder: PointId[] = [];
    pool.set(entryId, { distance: dist(findPoint(points, entryId), query), checked: false });

    while (true) {
      const next = [...pool.entries()]
        .filter(([, item]) => !item.checked)
        .sort((a, b) => a[1].distance - b[1].distance)[0];
      if (!next) break;
      const [currentId, current] = next;
      current.checked = true;
      checkedOrder.push(currentId);

      for (const neighborId of knn.get(currentId) ?? []) {
        if (!pool.has(neighborId)) {
          pool.set(neighborId, { distance: dist(findPoint(points, neighborId), query), checked: false });
        }
      }

      const ranked = [...pool.entries()].sort((a, b) => a[1].distance - b[1].distance);
      for (const [id] of ranked.slice(searchPoolSize)) pool.delete(id);
    }

    return checkedOrder;
  };

  const centroid: Point2D = {
    id: '__centroid__',
    x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
    y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
  };
  const centroidSearch = searchOnGraph(points[0].id, centroid);
  const nav = centroidSearch
    .map((id) => findPoint(points, id))
    .sort((a, b) => dist(a, centroid) - dist(b, centroid))[0] ?? points[0];
  const kept: GraphEdge[] = [];
  pushStep(
    steps,
    '选择 Navigating Node',
    `计算数据质心 (${centroid.x.toFixed(1)}, ${centroid.y.toFixed(1)})，从 ${points[0].id} 在 kNN 预图上搜索，返回节点中 ${nav.id} 最接近质心。`,
    points,
    knnEdges,
    [{ type: 'searchPath', pointIds: centroidSearch, label: 'centroid search' }],
    [nav.id],
  );

  for (const p of points) {
    const checked = searchOnGraph(nav.id, p);
    const candidateIds = new Set<PointId>([...checked, ...(knn.get(p.id) ?? [])]);
    candidateIds.delete(p.id);
    const candidates = [...candidateIds]
      .map((id) => findPoint(points, id))
      .sort((a, b) => dist(p, a) - dist(p, b));
    const candidateEdges: GraphEdge[] = candidates.map((candidate) => ({
      id: `nsg-candidate:${p.id}:${candidate.id}`,
      source: p.id,
      target: candidate.id,
      directed: true,
      status: 'candidate',
      weight: dist(p, candidate),
    }));
    pushStep(
      steps,
      `搜索 ${p.id} 的候选池`,
      `从 ${nav.id} 运行 Search-on-Graph，检查 ${checked.length} 个节点，再合并 ${p.id} 在预图中的 kNN 邻居。`,
      points,
      [...kept, ...candidateEdges],
      [{ type: 'searchPath', pointIds: checked, label: 'Search-on-Graph checked order' }],
      [p.id, ...checked],
      candidateEdges.map((edge) => edge.id),
    );

    const selected: Point2D[] = [];
    for (const q of candidates) {
      const distancePQ = dist(p, q);
      const blocker = selected.find((r) => distancePQ > dist(p, r) + eps && distancePQ > dist(q, r) + eps);
      const edge: GraphEdge = {
        id: edgeId(p.id, q.id, true),
        source: p.id,
        target: q.id,
        directed: true,
        status: blocker ? 'blocked' : 'kept',
        weight: distancePQ,
      };
      const overlays: Overlay[] = blocker ? [{ type: 'lune', p: p.id, q: q.id, radius: distancePQ, blockers: [blocker.id] }] : [];
      if (!selected.length) {
        selected.push(q);
        kept.push(edge);
        pushStep(steps, '保留最近候选', `${q.id} 是候选池中距离 ${p.id} 最近的节点，必定进入结果集。`, points, kept, [], [p.id, q.id], [edge.id]);
      } else if (blocker) {
        pushStep(
          steps,
          'NSG 冲突剪枝',
          `${p.id} → ${q.id} 与已选边 ${p.id} → ${blocker.id} 冲突：pq 是三角形中的最长边。`,
          points,
          [...kept, edge],
          overlays,
          [p.id, q.id, blocker.id],
          [edge.id],
        );
      } else {
        selected.push(q);
        kept.push(edge);
        pushStep(steps, '保留 NSG 出边', `${q.id} 与全部已选出边均不冲突，加入 ${p.id} 的结果集。`, points, kept, [], [p.id, q.id], [edge.id]);
      }
      if (selected.length >= maxDegree) break;
    }
  }

  const reachableFromNav = () => {
    const adjacency = new Map<PointId, PointId[]>();
    for (const point of points) adjacency.set(point.id, []);
    for (const edge of kept) adjacency.get(edge.source)!.push(edge.target);
    const visited = new Set<PointId>();
    const stack = [nav.id];
    while (stack.length) {
      const current = stack.pop()!;
      if (visited.has(current)) continue;
      visited.add(current);
      for (const next of adjacency.get(current) ?? []) if (!visited.has(next)) stack.push(next);
    }
    return visited;
  };

  while (true) {
    const reachable = reachableFromNav();
    pushStep(
      steps,
      'DFS 连通性检查',
      `从 ${nav.id} 沿有向边可达 ${reachable.size}/${points.length} 个节点。`,
      points,
      kept,
      [{ type: 'searchPath', pointIds: [...reachable], label: 'directed DFS' }],
      [...reachable],
    );
    if (reachable.size === points.length) break;

    const outside = points.filter((point) => !reachable.has(point.id));
    const inside = points.filter((point) => reachable.has(point.id));
    let bestPair: { source: Point2D; target: Point2D; distance: number } | undefined;
    for (const source of inside) {
      for (const target of outside) {
        const distance = dist(source, target);
        if (!bestPair || distance < bestPair.distance) bestPair = { source, target, distance };
      }
    }
    if (!bestPair) break;
    const bridge: GraphEdge = {
      id: edgeId(bestPair.source.id, bestPair.target.id, true),
      source: bestPair.source.id,
      target: bestPair.target.id,
      directed: true,
      status: 'added',
      weight: bestPair.distance,
      reason: 'DFS connectivity repair',
    };
    kept.push(bridge);
    pushStep(
      steps,
      '补充连通边',
      `选择已连通集合中的 ${bestPair.source.id} 与未连通集合中的最近节点 ${bestPair.target.id}，添加 ${bestPair.source.id} → ${bestPair.target.id}。`,
      points,
      kept,
      [{ type: 'searchPath', pointIds: [bestPair.source.id, bestPair.target.id], label: 'connectivity bridge' }],
      [bestPair.source.id, bestPair.target.id],
      [bridge.id],
    );
  }

  finalKeptStep(steps, points, kept, 'NSG 构建完成');
  return steps;
}

export function buildAnimationSteps(type: GraphType, points: Point2D[], params: AlgorithmParams): AnimationStep[] {
  if (points.length === 0) return [];
  if (points.length === 1) {
    if (type === 'voronoi') return buildVoronoi(clonePoints(points), params);
    return [{ id: 'step-1', title: '只有一个点', description: '请继续插入点以形成图结构。', points: clonePoints(points), edges: [] }];
  }
  switch (type) {
    case 'voronoi':
      return buildVoronoi(clonePoints(points), params);
    case 'delaunay':
      return params.delaunayStrategy === 'divide' ? buildDelaunayDivide(clonePoints(points), params) : buildDelaunay(clonePoints(points), params);
    case 'rng':
      return buildRng(clonePoints(points));
    case 'rngStar':
      return buildRngStar(clonePoints(points));
    case 'gabriel':
      return buildGabriel(clonePoints(points));
    case 'urquhart':
      return buildUrquhart(clonePoints(points), params);
    case 'mrng':
      return buildMrng(clonePoints(points));
    case 'nsg':
      return buildNsg(clonePoints(points), params);
    case 'nng':
      return buildNng(clonePoints(points), 1);
    case 'kNng':
      return buildNng(clonePoints(points), params.k);
    case 'nnDescent':
      return buildNnDescent(clonePoints(points), params);
    default:
      return [];
  }
}
