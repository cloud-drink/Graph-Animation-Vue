<script setup lang="ts">
import type { AnimationStep } from '../types/graph';

defineProps<{
  steps: AnimationStep[];
  currentIndex: number;
}>();

defineEmits<{
  select: [index: number];
}>();
</script>

<template>
  <footer class="timeline">
    <div class="timeline-head">
      <strong>步骤时间轴</strong>
      <span>{{ steps.length ? currentIndex + 1 : 0 }} / {{ steps.length }}</span>
    </div>
    <div class="step-list">
      <button
        v-for="(step, index) in steps"
        :key="step.id"
        :class="{ active: index === currentIndex, past: index < currentIndex }"
        @click="$emit('select', index)"
      >
        <span>{{ String(index + 1).padStart(2, '0') }}</span>
        {{ step.title }}
      </button>
    </div>
  </footer>
</template>
