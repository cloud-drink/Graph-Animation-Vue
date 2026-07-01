<script setup lang="ts">
import {
  CirclePlus,
  Crosshair,
  Eraser,
  Gauge,
  ListStart,
  Move,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
} from 'lucide-vue-next';
import type { DelaunayStrategy, GraphType, InteractionMode } from '../types/graph';
import { graphOptions } from '../algorithms/definitions';

defineProps<{
  graphType: GraphType;
  mode: InteractionMode;
  count: number;
  k: number;
  maxDegree: number;
  delaunayStrategy: DelaunayStrategy;
  speed: number;
  isPlaying: boolean;
  canStep: boolean;
}>();

defineEmits<{
  'update:graphType': [value: GraphType];
  'update:mode': [value: InteractionMode];
  'update:count': [value: number];
  'update:k': [value: number];
  'update:maxDegree': [value: number];
  'update:delaunayStrategy': [value: DelaunayStrategy];
  'update:speed': [value: number];
  play: [];
  pause: [];
  prev: [];
  next: [];
  reset: [];
  generate: [];
  insertSequential: [];
  clear: [];
}>();
</script>

<template>
  <header class="toolbar">
    <label class="field">
      <span>图类型</span>
      <select :value="graphType" @change="$emit('update:graphType', ($event.target as HTMLSelectElement).value as GraphType)">
        <option v-for="option in graphOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
      </select>
    </label>

    <div class="segmented" aria-label="点操作模式">
      <button :class="{ active: mode === 'insert' }" title="插入点" aria-label="插入点" @click="$emit('update:mode', 'insert')"><CirclePlus :size="17" /></button>
      <button :class="{ active: mode === 'delete' }" title="删除点" aria-label="删除点" @click="$emit('update:mode', 'delete')"><Trash2 :size="17" /></button>
      <button :class="{ active: mode === 'drag' }" title="拖拽点" aria-label="拖拽点" @click="$emit('update:mode', 'drag')"><Move :size="17" /></button>
      <button :class="{ active: mode === 'search' }" title="图搜索：点击画布放置查询点" aria-label="图搜索" @click="$emit('update:mode', 'search')"><Crosshair :size="17" /></button>
    </div>

    <label class="field compact">
      <span>n</span>
      <input type="number" min="3" max="80" :value="count" @input="$emit('update:count', Number(($event.target as HTMLInputElement).value))" />
    </label>
    <label class="field compact">
      <span>k</span>
      <input type="number" min="1" max="12" :value="k" @input="$emit('update:k', Number(($event.target as HTMLInputElement).value))" />
    </label>
    <label class="field compact">
      <span>M</span>
      <input type="number" min="1" max="12" :value="maxDegree" @input="$emit('update:maxDegree', Number(($event.target as HTMLInputElement).value))" />
    </label>
    <label v-if="graphType === 'delaunay'" class="field">
      <span>构建</span>
      <select :value="delaunayStrategy" @change="$emit('update:delaunayStrategy', ($event.target as HTMLSelectElement).value as DelaunayStrategy)">
        <option value="library">库构建</option>
        <option value="divide">分治法</option>
      </select>
    </label>
    <div class="actions">
      <button title="自动生成点" @click="$emit('generate')"><Shuffle :size="16" />随机</button>
      <button title="逐个插入并播放" @click="$emit('insertSequential')"><ListStart :size="16" />逐个</button>
      <button title="清空画布" @click="$emit('clear')"><Eraser :size="16" />清空</button>
    </div>

    <div class="player">
      <button title="上一步" aria-label="上一步" :disabled="!canStep" @click="$emit('prev')"><SkipBack :size="17" /></button>
      <button v-if="!isPlaying" class="play-button" title="播放" aria-label="播放" @click="$emit('play')"><Play :size="17" fill="currentColor" /></button>
      <button v-else class="play-button" title="暂停" aria-label="暂停" @click="$emit('pause')"><Pause :size="17" fill="currentColor" /></button>
      <button title="下一步" aria-label="下一步" :disabled="!canStep" @click="$emit('next')"><SkipForward :size="17" /></button>
      <button title="重置动画" aria-label="重置动画" @click="$emit('reset')"><RotateCcw :size="17" /></button>
    </div>

    <label class="field speed">
      <span><Gauge :size="13" />速度 {{ speed.toFixed(1) }}×</span>
      <input type="range" min="0.4" max="3" step="0.1" :value="speed" @input="$emit('update:speed', Number(($event.target as HTMLInputElement).value))" />
    </label>
  </header>
</template>
