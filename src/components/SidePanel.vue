<script setup lang="ts">
import { computed } from 'vue';
import type { AnimationStep, GraphDefinition, Overlay, Point2D } from '../types/graph';

const props = defineProps<{
  definition: GraphDefinition;
  currentStep?: AnimationStep;
  pointCount: number;
  edgeCount: number;
  currentIndex: number;
  totalSteps: number;
}>();

function pointById(id: string) {
  return props.currentStep?.points.find((point) => point.id === id);
}

function coordinate(point?: Point2D) {
  return point ? `${point.id} = (${Math.round(point.x)}, ${Math.round(point.y)})` : '-';
}

const progress = computed(() => (props.totalSteps ? ((props.currentIndex + 1) / props.totalSteps) * 100 : 0));
const fortuneOverlay = computed(() => props.currentStep?.overlays?.find((overlay): overlay is Extract<Overlay, { type: 'fortune' }> => overlay.type === 'fortune'));

const calculation = computed(() => {
  const step = props.currentStep;
  if (!step) return [];
  const focusedEdge = step.edges.find((edge) => step.focusEdgeIds?.includes(edge.id))
    ?? step.edges.find((edge) => ['candidate', 'deleted', 'blocked', 'added', 'removed', 'highlight'].includes(edge.status));
  const source = focusedEdge ? pointById(focusedEdge.source) : undefined;
  const target = focusedEdge ? pointById(focusedEdge.target) : undefined;
  const dx = source && target ? target.x - source.x : 0;
  const dy = source && target ? target.y - source.y : 0;
  const distance = source && target ? Math.hypot(dx, dy) : undefined;
  const rows: { label: string; expression: string; value?: string; tone?: string }[] = [];

  if (source && target) {
    rows.push({ label: '输入点', expression: `${coordinate(source)}  ·  ${coordinate(target)}` });
    rows.push({
      label: '欧氏距离',
      expression: `d = √[(${Math.round(target.x)}−${Math.round(source.x)})² + (${Math.round(target.y)}−${Math.round(source.y)})²]`,
      value: distance?.toFixed(2),
    });
  } else if (step.focusPointIds?.length) {
    rows.push({ label: '当前点', expression: step.focusPointIds.map((id) => coordinate(pointById(id))).join('  ·  ') });
  }

  for (const overlay of step.overlays ?? []) {
    if (overlay.type === 'lune') {
      rows.push({ label: 'Lune 半径', expression: `r = d(${overlay.p}, ${overlay.q})`, value: overlay.radius.toFixed(2) });
      rows.push({
        label: '区域检验',
        expression: overlay.blockers.length ? `发现阻挡点：${overlay.blockers.join(', ')}` : '交叠区域内没有第三个点',
        value: overlay.blockers.length ? 'BLOCKED' : 'EMPTY',
        tone: overlay.blockers.length ? 'danger' : 'success',
      });
    }
    if (overlay.type === 'circle') {
      rows.push({
        label: '直径圆',
        expression: `center = (${overlay.center.x.toFixed(1)}, ${overlay.center.y.toFixed(1)})`,
        value: `r = ${overlay.radius.toFixed(2)}`,
      });
    }
    if (overlay.type === 'triangle') {
      rows.push({ label: '三角形', expression: overlay.points.join(' → '), value: overlay.status.toUpperCase() });
    }
    if (overlay.type === 'partition') {
      rows.push({
        label: overlay.label?.startsWith('merge') ? '分治合并' : '分治划分',
        expression: `${overlay.axis} = ${overlay.value.toFixed(1)}`,
        value: overlay.label,
        tone: 'accent',
      });
    }
    if (overlay.type === 'searchPath') {
      rows.push({ label: '搜索路径', expression: overlay.pointIds.join(' → '), value: `${overlay.pointIds.length} nodes` });
    }
    if (overlay.type === 'voronoi') {
      rows.push({ label: 'Voronoi Cell', expression: '按最近 site 划分平面区域', value: `${overlay.cells.length} cells` });
    }
    if (overlay.type === 'fortune') {
      rows.push({ label: '扫描线', expression: `x = ${overlay.sweepX.toFixed(1)}`, value: `${overlay.processedSiteIds.length} sites` });
      rows.push({
        label: 'Beach line',
        expression: overlay.beachLineQueue.length ? overlay.beachLineQueue.map((id) => `arc(${id})`).join(' → ') : '等待第一个 site event',
        value: `${overlay.beachLineQueue.length} arcs`,
        tone: 'accent',
      });
      rows.push({
        label: 'Breakpoints',
        expression: overlay.breakpoints.length
          ? overlay.breakpoints.map((bp) => `${bp.leftSiteId}|${bp.rightSiteId}@(${bp.x.toFixed(0)},${bp.y.toFixed(0)})`).join('  ·  ')
          : '当前没有相邻弧交点',
        value: `${overlay.breakpoints.length}`,
      });
      if (overlay.event?.type === 'site') {
        rows.push({ label: 'Site event', expression: `${overlay.event.siteIds[0]} 插入 beach line`, value: `x=${overlay.event.x.toFixed(1)}`, tone: 'accent' });
      }
      if (overlay.event?.type === 'circle' && overlay.event.center) {
        rows.push({
          label: 'Circle event',
          expression: overlay.event.arcTriple
            ? `相邻弧：arc(${overlay.event.arcTriple[0]}) → arc(${overlay.event.arcTriple[1]}) → arc(${overlay.event.arcTriple[2]})`
            : `${overlay.event.siteIds.join(', ')} 共圆`,
          value: `v=(${overlay.event.center.x.toFixed(1)}, ${overlay.event.center.y.toFixed(1)})`,
          tone: 'danger',
        });
        rows.push({
          label: '消失弧',
          expression: overlay.event.disappearingArcId ? `arc(${overlay.event.disappearingArcId}) 从 Beach Line 队列中删除` : '中间弧消失',
          value: 'DELETE',
          tone: 'danger',
        });
      }
    }
  }

  if (focusedEdge) {
    const statusText: Record<string, string> = {
      candidate: '等待判断', kept: '保留', deleted: '删除', blocked: '被遮挡', added: '新增', removed: '移除', highlight: '重点检查',
    };
    rows.push({
      label: '本步结论',
      expression: focusedEdge.reason ?? `${focusedEdge.source}${focusedEdge.directed ? ' → ' : ' — '}${focusedEdge.target}`,
      value: statusText[focusedEdge.status],
      tone: ['deleted', 'blocked', 'removed'].includes(focusedEdge.status) ? 'danger' : ['kept', 'added'].includes(focusedEdge.status) ? 'success' : 'accent',
    });
  }

  return rows;
});
</script>

<template>
  <aside class="side-panel">
    <section>
      <p class="eyebrow">当前结构</p>
      <h1>{{ definition.label }}</h1>
      <p>{{ definition.definition }}</p>
      <p v-if="definition.note" class="note">{{ definition.note }}</p>
    </section>

    <section class="step-card">
      <div class="step-heading">
        <p class="eyebrow">当前步骤</p>
        <span class="step-counter">{{ totalSteps ? currentIndex + 1 : 0 }} / {{ totalSteps }}</span>
      </div>
      <div class="progress-track"><i :style="{ width: `${progress}%` }"></i></div>
      <h2>{{ currentStep?.title ?? '等待生成步骤' }}</h2>
      <p>{{ currentStep?.description ?? '点击画布插入点，或使用顶部按钮生成随机点。' }}</p>
    </section>

    <section class="calculation-panel">
      <div class="calculation-title">
        <div>
          <p class="eyebrow">计算轨迹</p>
          <h3>公式与代入值</h3>
        </div>
        <span class="live-badge">STEP</span>
      </div>
      <div v-if="calculation.length" class="calculation-list">
        <article v-for="(row, index) in calculation" :key="`${row.label}-${index}`" class="calculation-row">
          <span class="calculation-index">{{ String(index + 1).padStart(2, '0') }}</span>
          <div>
            <small>{{ row.label }}</small>
            <code>{{ row.expression }}</code>
          </div>
          <strong v-if="row.value" :class="row.tone">{{ row.value }}</strong>
        </article>
      </div>
      <p v-else class="empty-calculation">当前步骤没有额外数值计算。</p>
    </section>

    <section v-if="fortuneOverlay" class="beach-queue-panel">
      <p class="eyebrow">Fortune 状态</p>
      <h3>Beach Line 队列</h3>
      <div v-if="fortuneOverlay.beachLineQueue.length" class="beach-queue">
        <template v-for="(arc, index) in fortuneOverlay.beachLineQueue" :key="`${arc}-${index}`">
          <span
            class="arc-chip"
            :class="{ disappearing: fortuneOverlay.event?.type === 'circle' && fortuneOverlay.event.disappearingArcId === arc }"
          >
            arc({{ arc }})
          </span>
          <i v-if="index < fortuneOverlay.beachLineQueue.length - 1">→</i>
        </template>
      </div>
      <p v-else class="empty-calculation">队列为空，等待第一个 Site Event。</p>
      <div v-if="fortuneOverlay.event?.type === 'circle' && fortuneOverlay.event.arcTriple" class="circle-summary">
        <span>相交三弧：{{ fortuneOverlay.event.arcTriple.map((arc) => `arc(${arc})`).join(' → ') }}</span>
        <strong>消失：arc({{ fortuneOverlay.event.disappearingArcId }})</strong>
      </div>
    </section>

    <section class="metrics">
      <div>
        <span>{{ pointCount }}</span>
        <small>点</small>
      </div>
      <div>
        <span>{{ edgeCount }}</span>
        <small>当前边</small>
      </div>
      <div>
        <span>{{ currentStep?.overlays?.length ?? 0 }}</span>
        <small>辅助区域</small>
      </div>
    </section>

    <section class="legend">
      <p class="eyebrow">颜色</p>
      <div><i class="candidate"></i>候选边</div>
      <div><i class="kept"></i>保留边</div>
      <div><i class="deleted"></i>删除/裁剪</div>
      <div><i class="blocked"></i>遮挡边</div>
      <div><i class="added"></i>新增边</div>
    </section>
  </aside>
</template>
