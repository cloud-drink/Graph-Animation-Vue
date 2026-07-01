<script setup lang="ts">
import { computed, ref } from 'vue';
import type { AnimationStep, GraphEdge, InteractionMode, Overlay, Point2D, PointId } from '../types/graph';

const props = defineProps<{
  width: number;
  height: number;
  mode: InteractionMode;
  step?: AnimationStep;
  points: Point2D[];
}>();

const emit = defineEmits<{
  canvasClick: [point: { x: number; y: number }];
  pointClick: [id: PointId];
  pointDragStart: [id: PointId];
  pointDrag: [id: PointId, point: { x: number; y: number }];
  pointDragEnd: [id: PointId];
  searchQuery: [point: { x: number; y: number }];
}>();

const draggingId = ref<PointId | null>(null);

const visiblePoints = computed(() => (draggingId.value ? props.points : props.step?.points ?? props.points));
const visibleEdges = computed(() => (draggingId.value ? [] : props.step?.edges ?? []));
const visibleOverlays = computed(() => (draggingId.value ? [] : props.step?.overlays ?? []));
const xTicks = computed(() => Array.from({ length: Math.floor(props.width / 100) + 1 }, (_, index) => index * 100));
const yTicks = computed(() => Array.from({ length: Math.floor(props.height / 100) + 1 }, (_, index) => index * 100));
const xMinorTicks = computed(() => Array.from({ length: Math.floor(props.width / 50) + 1 }, (_, index) => index * 50).filter((value) => value % 100 !== 0));
const yMinorTicks = computed(() => Array.from({ length: Math.floor(props.height / 50) + 1 }, (_, index) => index * 50).filter((value) => value % 100 !== 0));

function pointById(id: PointId) {
  return visiblePoints.value.find((p) => p.id === id);
}

function edgeClass(edge: GraphEdge) {
  return ['edge', edge.status, edge.directed ? 'directed' : '', props.step?.focusEdgeIds?.includes(edge.id) ? 'focus' : ''].filter(Boolean).join(' ');
}

function pointClass(point: Point2D) {
  return [
    'point',
    props.step?.focusPointIds?.includes(point.id) ? 'focus' : '',
    point.selected ? 'selected' : '',
    point.isQuery ? 'query' : '',
    point.visualStatus ?? '',
  ].filter(Boolean).join(' ');
}

function pointerPosition(event: PointerEvent) {
  const svg = (event.currentTarget as Element).closest('svg') as SVGSVGElement;
  const rect = svg.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * props.width,
    y: ((event.clientY - rect.top) / rect.height) * props.height,
  };
}

function onCanvasPointerDown(event: PointerEvent) {
  if ((event.target as Element).closest('.point-hit')) return;
  if (props.mode === 'insert') emit('canvasClick', pointerPosition(event));
  if (props.mode === 'search') emit('searchQuery', pointerPosition(event));
}

function onPointPointerDown(event: PointerEvent, id: PointId) {
  event.stopPropagation();
  if (pointById(id)?.isQuery) return;
  if (props.mode === 'delete') {
    emit('pointClick', id);
    return;
  }
  if (props.mode === 'drag') {
    draggingId.value = id;
    emit('pointDragStart', id);
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
  }
}

function onPointPointerMove(event: PointerEvent) {
  if (!draggingId.value || props.mode !== 'drag') return;
  emit('pointDrag', draggingId.value, pointerPosition(event));
}

function onPointPointerUp(event: PointerEvent) {
  if (draggingId.value) {
    const id = draggingId.value;
    (event.currentTarget as Element).releasePointerCapture(event.pointerId);
    draggingId.value = null;
    emit('pointDragEnd', id);
    return;
  }
  draggingId.value = null;
}

function onSvgPointerMove(event: PointerEvent) {
  if (!draggingId.value || props.mode !== 'drag') return;
  emit('pointDrag', draggingId.value, pointerPosition(event));
}

function onSvgPointerUp(event: PointerEvent) {
  if (!draggingId.value || props.mode !== 'drag') return;
  const id = draggingId.value;
  draggingId.value = null;
  emit('pointDragEnd', id);
}

function trianglePoints(overlay: Extract<Overlay, { type: 'triangle' }>) {
  return overlay.points
    .map(pointById)
    .filter(Boolean)
    .map((p) => `${p!.x},${p!.y}`)
    .join(' ');
}

function pathForSearch(overlay: Extract<Overlay, { type: 'searchPath' }>) {
  return overlay.pointIds
    .map(pointById)
    .filter(Boolean)
    .map((p) => `${p!.x},${p!.y}`)
    .join(' ');
}

function pointLabelX(point: Point2D) {
  return point.x > props.width - 120 ? point.x - 10 : point.x + 12;
}

function pointLabelAnchor(point: Point2D) {
  return point.x > props.width - 120 ? 'end' : 'start';
}

function pointLabelY(point: Point2D) {
  return point.y < 42 ? point.y + 20 : point.y - 15;
}
</script>

<template>
  <main class="canvas-shell">
    <svg
      :class="['graph-canvas', `mode-${mode}`]"
      :viewBox="`0 0 ${width} ${height}`"
      role="img"
      aria-label="Graph construction animation canvas"
      @pointerdown="onCanvasPointerDown"
      @pointermove="onSvgPointerMove"
      @pointerup="onSvgPointerUp"
      @pointercancel="onSvgPointerUp"
    >
      <defs>
        <marker id="arrow" markerWidth="5" markerHeight="5" refX="4.6" refY="2.5" orient="auto" markerUnits="strokeWidth">
          <path d="M 0 0 L 5 2.5 L 0 5 z" fill="currentColor" />
        </marker>
      </defs>

      <rect class="canvas-bg" :width="width" :height="height" />
      <g class="coordinate-grid minor" aria-hidden="true">
        <line v-for="x in xMinorTicks" :key="`xm-${x}`" :x1="x" y1="0" :x2="x" :y2="height" />
        <line v-for="y in yMinorTicks" :key="`ym-${y}`" x1="0" :y1="y" :x2="width" :y2="y" />
      </g>
      <g class="coordinate-grid" aria-hidden="true">
        <line v-for="x in xTicks" :key="`x-${x}`" :x1="x" y1="0" :x2="x" :y2="height" />
        <line v-for="y in yTicks" :key="`y-${y}`" x1="0" :y1="y" :x2="width" :y2="y" />
      </g>
      <g class="coordinate-axis" aria-hidden="true">
        <line x1="0" :y1="height - 28" :x2="width" :y2="height - 28" />
        <line x1="32" y1="0" x2="32" :y2="height" />
        <text v-for="x in xTicks" :key="`xl-${x}`" :x="x + 4" :y="height - 8">{{ x }}</text>
        <text v-for="y in yTicks" :key="`yl-${y}`" x="7" :y="y + 14">{{ y }}</text>
        <text class="axis-name" :x="width - 38" :y="height - 38">x →</text>
        <text class="axis-name" x="42" y="18">y ↓</text>
      </g>

      <g class="overlays">
        <template v-for="(overlay, index) in visibleOverlays" :key="`${overlay.type}-${index}`">
          <g v-if="overlay.type === 'voronoi'" class="voronoi">
            <path
              v-for="(cell, cellIndex) in overlay.cells"
              :key="cellIndex"
              :d="cell"
              :class="{ active: overlay.highlightIndex === cellIndex }"
            />
          </g>
          <g v-else-if="overlay.type === 'fortune'" class="fortune-sweep">
            <defs>
              <clipPath :id="`fortune-clip-${index}`">
                <rect x="0" y="0" :width="overlay.sweepX" :height="height" />
              </clipPath>
            </defs>
            <g class="fortune-built" :clip-path="`url(#fortune-clip-${index})`">
              <path v-for="(cell, cellIndex) in overlay.cells" :key="`built-${cellIndex}`" :d="cell" />
            </g>
            <path
              v-for="parabola in overlay.parabolaPaths"
              :key="`parabola-${parabola.siteId}`"
              class="fortune-parabola"
              :d="parabola.path"
            />
            <path v-for="(path, pathIndex) in overlay.beachLinePaths" :key="`beach-${pathIndex}`" class="beach-line" :d="path" />
            <g v-for="(breakpoint, breakpointIndex) in overlay.breakpoints" :key="`bp-${breakpointIndex}`" class="breakpoint-marker">
              <circle :cx="breakpoint.x" :cy="breakpoint.y" r="5" />
              <text :x="breakpoint.x + 8" :y="breakpoint.y - 7">bp {{ breakpoint.leftSiteId }}|{{ breakpoint.rightSiteId }}</text>
            </g>
            <line class="sweep-line" :x1="overlay.sweepX" y1="0" :x2="overlay.sweepX" :y2="height" />
            <g v-if="overlay.event?.type === 'site'" class="fortune-event site-event">
              <circle :cx="overlay.event.x" :cy="overlay.event.y" r="11" />
              <text :x="overlay.event.x + 14" :y="overlay.event.y + 4">SITE</text>
            </g>
            <g v-if="overlay.event?.type === 'circle' && overlay.event.center" class="fortune-event circle-event">
              <circle class="event-circle" :cx="overlay.event.center.x" :cy="overlay.event.center.y" :r="overlay.event.radius" />
              <circle class="event-vertex" :cx="overlay.event.center.x" :cy="overlay.event.center.y" r="5" />
              <text :x="overlay.event.center.x + 9" :y="overlay.event.center.y - 9">CIRCLE EVENT</text>
              <text v-if="overlay.event.arcTriple" class="circle-arc-label" :x="overlay.event.center.x + 9" :y="overlay.event.center.y + 8">
                {{ overlay.event.arcTriple[0] }} / {{ overlay.event.arcTriple[1] }}消失 / {{ overlay.event.arcTriple[2] }}
              </text>
            </g>
          </g>
          <g v-else-if="overlay.type === 'lune'" class="lune">
            <template v-if="pointById(overlay.p) && pointById(overlay.q)">
              <circle :cx="pointById(overlay.p)!.x" :cy="pointById(overlay.p)!.y" :r="overlay.radius" />
              <circle :cx="pointById(overlay.q)!.x" :cy="pointById(overlay.q)!.y" :r="overlay.radius" />
            </template>
          </g>
          <circle
            v-else-if="overlay.type === 'circle'"
            :class="['check-circle', overlay.status]"
            :cx="overlay.center.x"
            :cy="overlay.center.y"
            :r="overlay.radius"
          />
          <polygon v-else-if="overlay.type === 'triangle'" :class="['triangle', overlay.status]" :points="trianglePoints(overlay)" />
          <g v-else-if="overlay.type === 'partition'" class="partition-line">
            <line
              v-if="overlay.axis === 'x'"
              :x1="overlay.value"
              y1="0"
              :x2="overlay.value"
              :y2="height"
            />
            <line
              v-else
              x1="0"
              :y1="overlay.value"
              :x2="width"
              :y2="overlay.value"
            />
            <text
              :x="overlay.axis === 'x' ? overlay.value + 8 : 42"
              :y="overlay.axis === 'x' ? 26 : overlay.value - 8"
            >
              {{ overlay.label ?? 'split' }}
            </text>
          </g>
          <polyline v-else-if="overlay.type === 'searchPath'" class="search-path" :points="pathForSearch(overlay)" />
        </template>
      </g>

      <g class="edges">
        <template v-for="edge in visibleEdges" :key="edge.id">
          <line
            v-if="pointById(edge.source) && pointById(edge.target)"
            :class="edgeClass(edge)"
            :x1="pointById(edge.source)!.x"
            :y1="pointById(edge.source)!.y"
            :x2="pointById(edge.target)!.x"
            :y2="pointById(edge.target)!.y"
            :marker-end="edge.directed ? 'url(#arrow)' : undefined"
          />
        </template>
      </g>

      <g class="points">
        <g
          v-for="point in visiblePoints"
          :key="point.id"
          class="point-hit"
          @pointerdown="onPointPointerDown($event, point.id)"
          @pointermove="onPointPointerMove"
          @pointerup="onPointPointerUp"
          @pointercancel="onPointPointerUp"
        >
          <circle :class="pointClass(point)" :cx="point.x" :cy="point.y" r="7" />
          <circle class="point-ring" :cx="point.x" :cy="point.y" r="13" />
          <text class="point-label" :class="{ 'query-label': point.isQuery }" :x="pointLabelX(point)" :y="pointLabelY(point)" :text-anchor="pointLabelAnchor(point)">
            <tspan class="point-id">{{ point.isQuery ? 'query q' : point.id }}</tspan>
            <tspan class="point-coordinate" :x="pointLabelX(point)" dy="13">({{ Math.round(point.x) }}, {{ Math.round(point.y) }})</tspan>
          </text>
          <title>{{ point.id }}: ({{ Math.round(point.x) }}, {{ Math.round(point.y) }})</title>
        </g>
      </g>
    </svg>
  </main>
</template>
