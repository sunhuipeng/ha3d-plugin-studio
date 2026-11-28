<script setup>
/* 渲染区左下角卡片栈：样式元信息 / 样式参数 / 实体 / 背景安全范围。
 * 纯展示 + 事件上抛，状态与保存逻辑仍在 PluginStage。 */
import { entKind, entText, entDotOn, entStep } from '../../lib/entity-display';

defineProps({
  isDevice: Boolean, isBg: Boolean, isDoor: Boolean, isFurn: Boolean,
  curStyleName: { type: String, default: '' },
  metaZ: { type: Number, default: 0 },
  metaLabel: { default: '' },
  metaRefresh: { default: null },
  styleParams: { type: Array, default: () => [] },
  draftOptCount: { type: Number, default: 0 },
  shownEntities: { type: Array, default: () => [] },
  effectText: { type: String, default: '' },
  safeSize: { type: Object, default: () => ({ w: 8, d: 8, h: 8 }) },
});
const emit = defineEmits([
  'set-meta', 'wheel-meta', 'style-opt', 'toggle-entity', 'entity-value',
  'safe-size', 'wheel-safe', 'commit-safe',
]);
</script>

<template>
  <div class="pv-bottomleft">
    <!-- 样式元信息：设备（离地/标签高度）+ 背景（刷新率），存 styles 上 -->
    <div v-if="isDevice || isBg" class="pv-entities">
      <div class="pv-ent-head">样式<span class="pv-ent-cur">{{ curStyleName }}</span></div>
      <template v-if="isDevice">
        <div v-if="isDoor" class="pv-ent pv-ent-safe" title="门的离地高度固定 0（贴地），不可调；窗才按样式 z 抬起">
          <span class="pv-ent-name">离地高度</span>
          <span class="pv-safe-inputs">固定 0（门贴地）</span>
        </div>
        <div v-else class="pv-ent pv-ent-safe" title="离地高度（米）：设备/窗的接地面相对地面的高度，0 = 落地">
          <span class="pv-ent-name">离地高度</span>
          <span class="pv-safe-inputs">
            <label class="pv-safe-item"><input class="pv-safe-num" type="number" min="0" max="10" step="0.05"
              :value="metaZ" @input="emit('set-meta', 'z', $event.target.value)"
              @wheel.prevent="emit('wheel-meta', 'z', $event)">m</label>
          </span>
        </div>
        <div v-if="!isFurn" class="pv-ent pv-ent-safe" title="标签高度（米）：状态标签相对设备接地点的距地高度；清空 = 贴在模型顶面">
          <span class="pv-ent-name">标签高度</span>
          <span class="pv-safe-inputs">
            <label class="pv-safe-item"><input class="pv-safe-num" type="number" min="0" max="10" step="0.05"
              :value="metaLabel" placeholder="模型顶" @input="emit('set-meta', 'labelOffset', $event.target.value)"
              @wheel.prevent="emit('wheel-meta', 'labelOffset', $event)">m</label>
          </span>
        </div>
        <div class="pv-ent-tip">输入或滚轮调整；改的是 styles 里存的样式元信息，随项目自动保存</div>
      </template>
      <template v-else>
        <div class="pv-ent pv-ent-safe" title="刷新率（Hz）：背景引擎按此频率回调 update(t, api)；0 / 清空 = 静态只画一次，引擎上限 30">
          <span class="pv-ent-name">刷新率</span>
          <span class="pv-safe-inputs">
            <label class="pv-safe-item"><input class="pv-safe-num" type="number" min="0" max="30" step="1"
              :value="metaRefresh" placeholder="静态" @input="emit('set-meta', 'refresh', $event.target.value)"
              @wheel.prevent="emit('wheel-meta', 'refresh', $event)">Hz</label>
          </span>
        </div>
        <div class="pv-ent-tip">输入或滚轮调整；0 / 清空 = 静态，改后自动重渲预览</div>
      </template>
    </div>

    <!-- 样式参数：key 空着的半成品条目也展示，标「未命名」 -->
    <div v-if="styleParams.length" class="pv-entities">
      <div class="pv-ent-head">样式参数<span class="pv-ent-cur">{{ curStyleName }}</span></div>
      <div v-for="o in styleParams" :key="'opt-' + o._idx" class="pv-ent pv-bg-opt"
        :class="{ 'pv-opt-draft': !o.named }"
        :title="o.tip || (o.named
          ? '样式参数 · ' + o.key
          : '这条参数还没填 key，插件读不到它；到左侧「样式」面板补上 key 后才会生效（值已经能存下来）')">
        <span class="pv-ent-name">{{ o.label || o.key || ('参数 ' + (o._idx + 1)) }}</span>
        <span class="pv-bg-ctrl">
          <template v-if="o.type === 'range' || o.type === 'number'">
            <input v-if="o.type === 'range'" class="pv-bg-range" type="range"
              :min="o.min" :max="o.max" :step="o.step || 0.1" :value="o.value"
              @input="emit('style-opt', o, $event.target.value)">
            <input class="pv-safe-num" type="number" :min="o.min" :max="o.max" :step="o.step || 0.1"
              :value="o.value" @input="emit('style-opt', o, $event.target.value)">
          </template>
          <select v-else-if="o.type === 'select'" class="pv-safe-num pv-bg-select"
            :value="String(o.value)" @change="emit('style-opt', o, $event.target.value)">
            <option v-for="c in (o.choices || [])" :key="String(c.value)" :value="String(c.value)">{{ c.label || c.value }}</option>
          </select>
          <label v-else-if="o.type === 'checkbox'" class="pv-bg-bool">
            <input type="checkbox" :checked="o.value === true || o.value === 'true'"
              @change="emit('style-opt', o, $event.target.checked)">{{ (o.value === true || o.value === 'true') ? '开' : '关' }}
          </label>
          <input v-else class="pv-safe-num" type="text" :value="o.value"
            @change="emit('style-opt', o, $event.target.value)">
        </span>
      </div>
      <div class="pv-ent-tip">
        改值即改样式 options 的默认值，随项目保存；画面实时响应<template v-if="draftOptCount">。{{ draftOptCount }} 条未填 key，补 key 后才生效</template>
      </div>
    </div>

    <!-- 实体卡片：设备（主实体 + 字段）/ 门窗（门磁 + 比例）/ 背景（字段联动） -->
    <div v-if="shownEntities.length || effectText" class="pv-entities">
      <div class="pv-ent-head">
        实体<span class="pv-ent-cur">{{ isBg ? '字段联动' : '默认实体 + 字段' }}</span>
      </div>

      <div v-for="e in shownEntities" :key="e.entityId" class="pv-ent"
        :title="e.entityId + (e.fieldTip ? '｜' + e.fieldTip : '') + '｜当前 ' + entText(e) + (entKind(e) === 'numeric' ? '（可直接输入数值）' : '（点击切换）')">
        <span class="pv-ent-dot" :class="{ on: entDotOn(e) }"></span>
        <span class="pv-ent-name">{{ e.role === 'main' ? '默认实体' : (e.label || e.name) }}</span>
        <template v-if="entKind(e) === 'numeric'">
          <input class="pv-ent-val pv-ent-num" type="number" :step="entStep(e)"
            :value="e.state" :aria-label="(e.label || e.name) + ' 数值'"
            @change="emit('entity-value', e, $event.target.value)">
          <span v-if="e.unit" class="pv-ent-unit">{{ e.unit }}</span>
        </template>
        <button v-else class="pv-ent-val" @click="emit('toggle-entity', e)">{{ entText(e) }}</button>
      </div>

      <template v-if="effectText">
        <div v-if="shownEntities.length" class="pv-ent-sep"></div>
        <div class="pv-ent pv-ent-effect">
          <span class="pv-ent-name">效果</span>
          <span class="pv-ent-effect-val">{{ effectText }}</span>
        </div>
      </template>

      <div class="pv-ent-tip">开关点击切换 · 数值直接输入；设备走 update()，背景走顶层 onData(fields, api)</div>
    </div>

    <!-- 背景参数：安全范围占位长方体 -->
    <div v-if="isBg" class="pv-entities">
      <div class="pv-ent-head">背景参数<span class="pv-ent-cur">{{ curStyleName }}</span></div>
      <div class="pv-ent pv-ent-safe" title="安全范围（米）——引擎按此尺寸绘制半透明房屋占位长方体，范围内 safe 判定为不允许；高度用于预览房屋下面可绘制的空间">
        <span class="pv-ent-name">范围</span>
        <span class="pv-safe-inputs">
          <label class="pv-safe-item">长<input class="pv-safe-num" type="number" min="2" max="100" step="1"
            :value="safeSize.w" @input="emit('safe-size', 'w', $event.target.value)"
            @wheel.prevent="emit('wheel-safe', 'w', $event)" @blur="emit('commit-safe')">m</label>
          <label class="pv-safe-item">宽<input class="pv-safe-num" type="number" min="2" max="100" step="1"
            :value="safeSize.d" @input="emit('safe-size', 'd', $event.target.value)"
            @wheel.prevent="emit('wheel-safe', 'd', $event)" @blur="emit('commit-safe')">m</label>
          <label class="pv-safe-item">高<input class="pv-safe-num" type="number" min="1" max="100" step="1"
            :value="safeSize.h" @input="emit('safe-size', 'h', $event.target.value)"
            @wheel.prevent="emit('wheel-safe', 'h', $event)" @blur="emit('commit-safe')">m</label>
        </span>
      </div>
      <div class="pv-ent-tip">长×宽×高实时预览占位盒；离地高度在「样式参数」里调，可为负（低洼）</div>
    </div>
  </div>
</template>
