<script setup>
/* 渲染区底部状态：失败详情 / 首次渲染提示 / 操作说明。 */
defineProps({
  err: { type: String, default: '' },
  busy: Boolean,
  status: { default: null },
});
</script>

<template>
  <div v-if="err" class="pv-error">
    <b>渲染失败</b>
    <pre>{{ err }}</pre>
    <span class="pv-error-tip">修好代码或部件后点「重新渲染」</span>
  </div>
  <div v-else-if="busy && !status" class="pv-empty">正在渲染插件…</div>
  <div class="pv-hint">左键拖拽 = 旋转视角 · 右键拖拽 = 平移 · 滚轮 = 缩放</div>
</template>
