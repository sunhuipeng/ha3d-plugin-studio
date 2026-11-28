<script setup>
/* 渲染区顶部工具条：视角辅助 / 重渲 / 预览图 / 配置锁 / 快速切样式。 */
import { Lock, Unlock } from '@element-plus/icons-vue';

defineProps({
  grid: Boolean,
  axes: Boolean,
  busy: Boolean,
  styles: { type: Array, default: () => [] },
  styleId: { type: String, default: '' },
  lockOn: Boolean,
  lockTitle: { type: String, default: '' },
});
const emit = defineEmits(['toggle-grid', 'toggle-axes', 'refresh', 'shot', 'toggle-lock', 'select-style']);
</script>

<template>
  <div class="pv-topbar">
    <div class="pv-toolbar">
      <button class="pv-btn sm" :class="{ on: grid }" title="显示/隐藏地面网格" @click="emit('toggle-grid')">网格</button>
      <button class="pv-btn sm" :class="{ on: axes }" title="显示/隐藏世界坐标轴" @click="emit('toggle-axes')">轴</button>

      <span class="pv-sep"></span>
      <button class="pv-btn primary" :disabled="busy" title="保存项目 → 重新生成 plugin.js → 清空旧渲染并重新渲染" @click="emit('refresh')">
        {{ busy ? '渲染中…' : '重新渲染' }}
      </button>
    </div>

    <div class="pv-shot-bar">
      <button class="pv-btn" title="按当前视角截图，保存为启动页预览图" @click="emit('shot')">📷</button>
    </div>

    <div class="pv-lock-bar" :class="{ on: lockOn }">
      <button class="pv-btn pv-lock-btn" :title="lockTitle" @click="emit('toggle-lock')">
        <el-icon :size="13"><Lock v-if="lockOn" /><Unlock v-else /></el-icon>
      </button>
    </div>

    <div v-if="styles.length > 1" class="pv-styles-bar">
      <span class="pv-qs-label">样式</span>
      <button v-for="s in styles" :key="s.id" class="pv-style" :class="{ on: s.id === styleId }"
        :title="'切到「' + (s.name || s.id) + '」并重新渲染'" @click="emit('select-style', s.id)">{{ s.name || s.id }}</button>
    </div>
  </div>
</template>
