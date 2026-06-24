import type { AnimationStep, GraphEdge, GraphType, Point2D, PointId } from '../types/graph';

interface SearchOptions {
  graphType: GraphType;
  points: Point2D[];
  edges: GraphEdge[];
  query: { x: number; y: number };
  entryId: PointId;
  k: number;
  poolSize: number;
}

interface PoolItem {
  distance: number;
  checked: boolean;
  parent?: PointId;
}

function distance(a: { x: number; y: number }, b: { x: number; y: number }) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function buildGraphSearchSteps(options: SearchOptions): AnimationStep[] {
  const { graphType, points, edges, entryId } = options;
  const queryPoint: Point2D = { id: 'query', x: Math.round(options.query.x), y: Math.round(options.query.y), isQuery: true };
  const pointMap = new Map(points.map((point) => [point.id, point]));
  const adjacency = new Map<PointId, PointId[]>(points.map((point) => [point.id, []]));
  for (const edge of edges) {
    adjacency.get(edge.source)?.push(edge.target);
    if (!edge.directed) adjacency.get(edge.target)?.push(edge.source);
  }

  const k = Math.min(Math.max(1, options.k), points.length);
  const poolSize = Math.min(points.length, Math.max(k, options.poolSize));
  const pool = new Map<PointId, PoolItem>();
  const visited = new Set<PointId>();
  const steps: AnimationStep[] = [];

  const renderPoints = (currentId?: PointId, finalResults: PointId[] = []) => {
    const resultSet = new Set(finalResults);
    return [
      ...points.map((point) => {
        let visualStatus: Point2D['visualStatus'];
        if (resultSet.has(point.id)) visualStatus = 'result';
        else if (point.id === currentId) visualStatus = 'current';
        else if (visited.has(point.id)) visualStatus = 'visited';
        else if (pool.has(point.id)) visualStatus = 'candidate';
        else if (point.id === entryId) visualStatus = 'entry';
        return { ...point, visualStatus };
      }),
      queryPoint,
    ];
  };

  const renderEdges = (path: PointId[] = []) => {
    const pathIds = new Set<string>();
    for (let i = 0; i + 1 < path.length; i += 1) {
      const a = path[i];
      const b = path[i + 1];
      const found = edges.find((edge) => (edge.source === a && edge.target === b) || (!edge.directed && edge.source === b && edge.target === a));
      if (found) pathIds.add(found.id);
    }
    return edges.map((edge) => ({ ...edge, status: pathIds.has(edge.id) ? 'highlight' as const : 'kept' as const }));
  };

  const pathTo = (id: PointId) => {
    const path: PointId[] = [];
    let current: PointId | undefined = id;
    const guard = new Set<PointId>();
    while (current && !guard.has(current)) {
      path.unshift(current);
      guard.add(current);
      current = pool.get(current)?.parent;
    }
    return path;
  };

  if (!pointMap.has(entryId) || !edges.length) {
    return [{
      id: 'search-1',
      title: '当前图无法执行图搜索',
      description: '当前结构没有可遍历边。请选择 RNG*、MRNG、NSG、NNG、k-NNG、NN-Descent 或其他已生成边的图。',
      points: [...points, queryPoint],
      edges,
      focusPointIds: [queryPoint.id],
    }];
  }

  const entry = pointMap.get(entryId)!;
  pool.set(entryId, { distance: distance(entry, queryPoint), checked: false });
  steps.push({
    id: 'search-1',
    title: `从入口 ${entryId} 开始搜索`,
    description: `查询点 q=(${queryPoint.x}, ${queryPoint.y})。将入口 ${entryId} 放入候选池，d(${entryId},q)=${distance(entry, queryPoint).toFixed(2)}，候选池容量 L=${poolSize}。`,
    points: renderPoints(),
    edges: renderEdges(),
    overlays: [{ type: 'searchPath', pointIds: [entryId, queryPoint.id], label: 'entry to query' }],
    focusPointIds: [entryId, queryPoint.id],
  });

  while (true) {
    const next = [...pool.entries()]
      .filter(([, item]) => !item.checked)
      .sort((a, b) => a[1].distance - b[1].distance)[0];
    if (!next) break;
    const [currentId, currentItem] = next;
    currentItem.checked = true;
    visited.add(currentId);
    const discovered: PointId[] = [];

    for (const neighborId of adjacency.get(currentId) ?? []) {
      if (!pointMap.has(neighborId) || pool.has(neighborId)) continue;
      pool.set(neighborId, {
        distance: distance(pointMap.get(neighborId)!, queryPoint),
        checked: false,
        parent: currentId,
      });
      discovered.push(neighborId);
    }

    const ranked = [...pool.entries()].sort((a, b) => a[1].distance - b[1].distance);
    const removed = ranked.slice(poolSize).map(([id]) => id);
    for (const id of removed) pool.delete(id);
    const path = pathTo(currentId);
    const queueText = [...pool.entries()]
      .sort((a, b) => a[1].distance - b[1].distance)
      .map(([id, item]) => `${id}:${item.distance.toFixed(1)}${item.checked ? '✓' : ''}`)
      .join(', ');

    steps.push({
      id: `search-${steps.length + 1}`,
      title: `展开 ${currentId}`,
      description: `d(${currentId},q)=${currentItem.distance.toFixed(2)}；检查 ${adjacency.get(currentId)?.length ?? 0} 条出边，新增候选 ${discovered.length} 个${removed.length ? `，淘汰 ${removed.join(', ')}` : ''}。候选池：[${queueText}]`,
      points: renderPoints(currentId),
      edges: renderEdges(path),
      overlays: [{ type: 'searchPath', pointIds: [...path, queryPoint.id], label: 'current search path' }],
      focusPointIds: [currentId, queryPoint.id, ...discovered],
    });
  }

  const results = [...pool.entries()]
    .sort((a, b) => a[1].distance - b[1].distance)
    .slice(0, k)
    .map(([id]) => id);
  steps.push({
    id: `search-${steps.length + 1}`,
    title: `搜索完成：返回 ${results.length} 个近邻`,
    description: `候选池中已没有未展开节点。${results.map((id, index) => `#${index + 1} ${id}=${distance(pointMap.get(id)!, queryPoint).toFixed(2)}`).join('，')}。`,
    points: renderPoints(undefined, results),
    edges: renderEdges(),
    overlays: results.map((id) => ({ type: 'searchPath' as const, pointIds: [id, queryPoint.id], label: 'result distance' })),
    focusPointIds: [queryPoint.id, ...results],
  });

  return steps;
}
