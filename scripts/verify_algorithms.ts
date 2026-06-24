import assert from 'node:assert/strict';
import { buildAnimationSteps } from '../src/algorithms/builders.ts';
import { buildGraphSearchSteps } from '../src/algorithms/search.ts';
import type { AlgorithmParams, GraphEdge, Point2D } from '../src/types/graph.ts';

const points: Point2D[] = [
  { id: 'p1', x: 80, y: 90 },
  { id: 'p2', x: 190, y: 70 },
  { id: 'p3', x: 320, y: 120 },
  { id: 'p4', x: 130, y: 230 },
  { id: 'p5', x: 280, y: 260 },
  { id: 'p6', x: 430, y: 210 },
  { id: 'p7', x: 480, y: 380 },
  { id: 'p8', x: 240, y: 410 },
  { id: 'p9', x: 70, y: 390 },
];

const params: AlgorithmParams = { width: 920, height: 560, k: 3, maxDegree: 4 };
const distance = (a: Point2D, b: Point2D) => Math.hypot(a.x - b.x, a.y - b.y);
const finalEdges = (type: 'mrng' | 'nnDescent' | 'nsg', source = points) => {
  const steps = buildAnimationSteps(type, source, params);
  return { steps, edges: steps[steps.length - 1].edges };
};

function referenceMrng() {
  const ids: string[] = [];
  for (const p of points) {
    const selected: Point2D[] = [];
    const candidates = points.filter((q) => q.id !== p.id).sort((a, b) => distance(p, a) - distance(p, b));
    for (const q of candidates) {
      const pq = distance(p, q);
      const blocked = selected.some((r) => pq > distance(p, r) + 1e-6 && pq > distance(q, r) + 1e-6);
      if (!blocked) {
        selected.push(q);
        ids.push(`d:x:${p.id}-${q.id}`);
      }
    }
  }
  return ids.sort();
}

const mrng = finalEdges('mrng').edges.map((edge) => edge.id).sort();
assert.deepEqual(mrng, referenceMrng(), 'MRNG edges must match an independent full-candidate reference implementation');

const nnDescent = finalEdges('nnDescent');
const initialNnEdges = nnDescent.steps[0].edges;
for (const point of points) {
  const outgoing = nnDescent.edges.filter((edge) => edge.source === point.id);
  assert.equal(outgoing.length, params.k, `NN-Descent ${point.id} must keep exactly k outgoing neighbors`);
  assert.equal(new Set(outgoing.map((edge) => edge.target)).size, params.k, `NN-Descent ${point.id} neighbors must be unique`);
  assert.ok(outgoing.every((edge) => edge.target !== point.id), 'NN-Descent must not create self edges');
}
const totalWeight = (edges: GraphEdge[]) => edges.reduce((sum, edge) => sum + (edge.weight ?? distance(points.find((p) => p.id === edge.source)!, points.find((p) => p.id === edge.target)!)), 0);
assert.ok(totalWeight(nnDescent.edges) <= totalWeight(initialNnEdges) + 1e-6, 'NN-Descent must not worsen total neighbor distance');

const nsg = finalEdges('nsg');
assert.ok(nsg.edges.every((edge) => edge.directed), 'NSG final edges must be directed');
const navStep = nsg.steps.find((step) => step.title === '选择 Navigating Node');
const nav = navStep?.focusPointIds?.[0];
assert.ok(nav, 'NSG must select a navigating node');
const adjacency = new Map(points.map((point) => [point.id, [] as string[]]));
for (const edge of nsg.edges) adjacency.get(edge.source)!.push(edge.target);
const reachable = new Set<string>();
const stack = [nav!];
while (stack.length) {
  const current = stack.pop()!;
  if (reachable.has(current)) continue;
  reachable.add(current);
  stack.push(...(adjacency.get(current) ?? []));
}
assert.equal(reachable.size, points.length, 'Every NSG node must be reachable from the navigating node');

const searchSteps = buildGraphSearchSteps({
  graphType: 'nsg',
  points,
  edges: nsg.edges,
  query: { x: 360, y: 330 },
  entryId: nav!,
  k: params.k,
  poolSize: 10,
});
assert.ok(searchSteps.length > 2, 'Graph search must produce expansion steps');
const searchFinal = searchSteps[searchSteps.length - 1];
const searchResults = searchFinal.points.filter((point) => point.visualStatus === 'result');
assert.equal(searchResults.length, params.k, 'Graph search must return k results');
assert.equal(new Set(searchResults.map((point) => point.id)).size, params.k, 'Graph search results must be unique');
assert.ok(searchFinal.points.some((point) => point.isQuery), 'Graph search animation must retain the query point');

const twoPoints = points.slice(0, 2);
const delaunayTwo = buildAnimationSteps('delaunay', twoPoints, params);
const voronoiTwo = buildAnimationSteps('voronoi', twoPoints, params);
assert.equal(delaunayTwo[delaunayTwo.length - 1].edges.length, 1, 'Two-point Delaunay graph must contain one edge');
assert.equal(voronoiTwo[voronoiTwo.length - 1].overlays?.[0]?.type, 'voronoi');
assert.equal(voronoiTwo[voronoiTwo.length - 1].overlays?.[0]?.type === 'voronoi' ? voronoiTwo[voronoiTwo.length - 1].overlays![0].cells.length : 0, 2, 'Two-point Voronoi diagram must contain two cells');

console.log('Algorithm invariants passed: strict MRNG, NN-Descent, NSG, graph search, and two-point geometry.');
