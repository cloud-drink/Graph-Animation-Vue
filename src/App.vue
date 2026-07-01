<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import GraphCanvas from './components/GraphCanvas.vue';
import SidePanel from './components/SidePanel.vue';
import Timeline from './components/Timeline.vue';
import Toolbar from './components/Toolbar.vue';
import { buildAnimationSteps } from './algorithms/builders';
import { buildGraphSearchSteps } from './algorithms/search';
import { definitions } from './algorithms/definitions';
import type { AlgorithmParams, DelaunayStrategy, GraphType, InteractionMode, Point2D } from './types/graph';

const width = 920;
const height = 560;
const graphType = ref<GraphType>('rng');
const mode = ref<InteractionMode>('insert');
const count = ref(14);
const k = ref(3);
const maxDegree = ref(4);
const delaunayStrategy = ref<DelaunayStrategy>('library');
const speed = ref(1.2);
const isPlaying = ref(false);
const currentIndex = ref(0);
const points = ref<Point2D[]>([]);
const steps = ref(buildAnimationSteps(graphType.value, points.value, params()));
let timer: number | undefined;
let pointSerial = 1;

const currentStep = computed(() => steps.value[currentIndex.value]);
const currentEdges = computed(() => currentStep.value?.edges.filter((edge) => edge.status === 'kept' || edge.status === 'added').length ?? 0);
const canStep = computed(() => steps.value.length > 0);
const currentDefinition = computed(() => definitions[graphType.value]);

function params(): AlgorithmParams {
  return { width, height, k: k.value, maxDegree: maxDegree.value, delaunayStrategy: delaunayStrategy.value };
}

function makePoint(x: number, y: number): Point2D {
  return { id: `p${pointSerial++}`, x: Math.round(x), y: Math.round(y) };
}

function randomUnit() {
  const value = new Uint32Array(1);
  crypto.getRandomValues(value);
  return value[0] / 4_294_967_296;
}

function generateRandomPoints(total: number) {
  const marginX = 58;
  const marginTop = 42;
  const marginBottom = 48;
  const usableWidth = width - marginX * 2;
  const usableHeight = height - marginTop - marginBottom;
  const areaPerPoint = (usableWidth * usableHeight) / Math.max(1, total);
  const baseMinimumDistance = Math.max(24, Math.min(72, Math.sqrt(areaPerPoint) * 0.56));
  const generated: Point2D[] = [];

  for (let index = 0; index < total; index += 1) {
    let candidate = { x: marginX, y: marginTop };
    let minimumDistance = baseMinimumDistance;

    for (let attempt = 0; attempt < 600; attempt += 1) {
      candidate = {
        x: marginX + randomUnit() * usableWidth,
        y: marginTop + randomUnit() * usableHeight,
      };
      const hasEnoughSpace = generated.every((point) => Math.hypot(point.x - candidate.x, point.y - candidate.y) >= minimumDistance);
      if (hasEnoughSpace) break;
      if ((attempt + 1) % 120 === 0) minimumDistance *= 0.88;
    }

    generated.push(makePoint(candidate.x, candidate.y));
  }

  return generated;
}

function rebuild(resetIndex = true) {
  steps.value = buildAnimationSteps(graphType.value, points.value, params());
  if (resetIndex) currentIndex.value = 0;
  if (currentIndex.value >= steps.value.length) currentIndex.value = Math.max(0, steps.value.length - 1);
}

function generateRandom() {
  stop();
  pointSerial = 1;
  points.value = generateRandomPoints(count.value);
  rebuild();
}

function clearPoints() {
  stop();
  pointSerial = 1;
  points.value = [];
  rebuild();
}

function addPoint(point: { x: number; y: number }) {
  stop();
  points.value.push(makePoint(point.x, point.y));
  rebuild();
}

function deletePoint(id: string) {
  stop();
  points.value = points.value.filter((point) => point.id !== id);
  rebuild();
}

function dragStart() {
  stop();
  steps.value = [];
}

function dragPoint(id: string, point: { x: number; y: number }) {
  const target = points.value.find((p) => p.id === id);
  if (!target) return;
  target.x = Math.max(18, Math.min(width - 18, Math.round(point.x)));
  target.y = Math.max(18, Math.min(height - 18, Math.round(point.y)));
}

function dragEnd(_id: string) {
  rebuild();
}

function searchGraph(query: { x: number; y: number }) {
  stop();
  if (!points.value.length) return;
  const construction = buildAnimationSteps(graphType.value, points.value.map((point) => ({ ...point })), params());
  const finalStep = construction[construction.length - 1];
  const finalEdges = finalStep?.edges.filter((edge) => edge.status === 'kept' || edge.status === 'added') ?? [];
  const nsgEntry = construction.find((step) => step.title === '选择 Navigating Node')?.focusPointIds?.[0];
  const center = { x: width / 2, y: height / 2 };
  const fallbackEntry = [...points.value].sort((a, b) => Math.hypot(a.x - center.x, a.y - center.y) - Math.hypot(b.x - center.x, b.y - center.y))[0].id;
  steps.value = buildGraphSearchSteps({
    graphType: graphType.value,
    points: points.value.map((point) => ({ ...point })),
    edges: finalEdges,
    query,
    entryId: nsgEntry ?? fallbackEntry,
    k: k.value,
    poolSize: Math.max(k.value, maxDegree.value * 2, 10),
  });
  currentIndex.value = 0;
}

function next() {
  if (!steps.value.length) return;
  currentIndex.value = Math.min(steps.value.length - 1, currentIndex.value + 1);
  if (currentIndex.value === steps.value.length - 1) stop();
}

function prev() {
  if (!steps.value.length) return;
  currentIndex.value = Math.max(0, currentIndex.value - 1);
}

function reset() {
  currentIndex.value = 0;
}

function play() {
  if (!steps.value.length) return;
  isPlaying.value = true;
  window.clearInterval(timer);
  timer = window.setInterval(next, Math.max(180, 1200 / speed.value));
}

function stop() {
  isPlaying.value = false;
  window.clearInterval(timer);
}

async function insertSequential() {
  stop();
  clearPoints();
  const randomPoints = generateRandomPoints(count.value);
  for (const point of randomPoints) {
    points.value.push(point);
    rebuild();
    currentIndex.value = Math.max(0, steps.value.length - 1);
    await new Promise((resolve) => window.setTimeout(resolve, 220));
  }
  reset();
  play();
}

watch([graphType, k, maxDegree, delaunayStrategy], () => rebuild());
watch(speed, () => {
  if (isPlaying.value) play();
});

onBeforeUnmount(stop);
generateRandom();
</script>

<template>
  <div class="app-shell">
    <Toolbar
      v-model:graph-type="graphType"
      v-model:mode="mode"
      v-model:count="count"
      v-model:k="k"
      v-model:max-degree="maxDegree"
      v-model:delaunay-strategy="delaunayStrategy"
      v-model:speed="speed"
      :is-playing="isPlaying"
      :can-step="canStep"
      @play="play"
      @pause="stop"
      @prev="prev"
      @next="next"
      @reset="reset"
      @generate="generateRandom"
      @insert-sequential="insertSequential"
      @clear="clearPoints"
    />
    <div class="workspace">
      <SidePanel
        :definition="currentDefinition"
        :current-step="currentStep"
        :point-count="points.length"
        :edge-count="currentEdges"
        :current-index="currentIndex"
        :total-steps="steps.length"
      />
      <GraphCanvas
        :width="width"
        :height="height"
        :mode="mode"
        :points="points"
        :step="currentStep"
        @canvas-click="addPoint"
        @point-click="deletePoint"
        @point-drag-start="dragStart"
        @point-drag="dragPoint"
        @point-drag-end="dragEnd"
        @search-query="searchGraph"
      />
    </div>
    <Timeline :steps="steps" :current-index="currentIndex" @select="currentIndex = $event" />
  </div>
</template>
