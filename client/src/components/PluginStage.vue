<script setup>
/* PluginStage — 插件引擎渲染区（中心画布）
 *
 * 用移植过来的插件引擎把「当前项目生成的 plugin.js」真正跑起来：
 *   · 清空上一轮渲染 → 执行最新代码 → 重新渲染
 *   · 视角预设 / 鼠标旋转平移缩放 / 模型整体旋转移动
 *   · 模拟实体状态（开关点击切换 / 数值域直接填读数 → 插件 update() → 画面变化）
 *   · 右上角矩形 2D 平面预览
 *   · 任意视角离屏截图（供 MCP 观察）
 */
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue';
import { useStudio } from '../stores';
const { S, act, api, saveNow, scheduleSave, viewportApi, toast,
        project, ui } = useStudio();
import { ThreeHost, VIEW_PRESETS } from '../engine/three-host';
import { PluginPreview } from '../engine/plugin-preview';
import { normalizeOptions } from '../option-schema';
import { isWallType } from '../lib/constants';
import PlanInset from './PlanInset.vue';
import StageToolbar from './stage/StageToolbar.vue';
import StageControls from './stage/StageControls.vue';
import StageStatus from './stage/StageStatus.vue';
import CardView from './common/cards/CardView.vue';
import { useCards } from '../composables/useCards';
import { useStageViewportApi } from '../composables/useStageViewportApi';
import { nextEntityState } from '../lib/entity-display';

/* 预览视角固定四分之三（iso）；MCP 的 view/screenshot 参数仍可临时指定其他视角 */
const mount = ref(null);
const devLabel = ref(null);
const cardsEl = ref(null);   // 卡片只读预览区（MCP card_screenshot 截这个 DOM）
const busy = ref(false);
const err = ref('');
const view = ref('iso');
const grid = ref(true);
const axes = ref(false);

/* 配置锁：锁定后左侧所有浮层面板只读，避免人和 AI 同时改配置互相覆盖。
 * 纯前端状态（S.lock），不写服务端 —— 刷新页面即自动解锁，不会锁死。 */
const lockOn = computed(() => ui.isLocked);
const lockTitle = computed(() => (lockOn.value
  ? '配置已锁定（' + (S.lock.by === 'mcp' ? 'AI 锁定' : '你锁定') + '）：左侧面板只读，点击解锁'
  : '锁定配置：左侧面板转为只读（刷新页面即解锁）'));
function toggleLock() {
  ui.setLock(!ui.isLocked).catch((e) => toast(e.message, true));
}
const status = computed(() => ui.previewStatus);   // 单一数据源：ui.previewStatus（PlanInset/CodePanel 也读它）
const entities = ref([]);
/* 样式参数只有一个来源：项目 styles[].options[].def（AI 代码里写死的不作依据，
 * 引擎注册时会用项目配置覆盖）。这里不再维护第二份 styleOpts */

let host = null;
let preview = null;
let disposed = false;
let unHa = null;   // mock-ha 状态广播的取消订阅

/* 卡片只读预览：结构树只在渲染/重生后重建，值树随 mock 状态广播刷新。
   getPreview 传 getter —— PluginPreview 是引擎侧对象，不能进 reactive state。 */
const { view: cardView, power: cardPower, cardKey, rebuild: rebuildCard } = useCards(() => preview);

/* MCP / 同页面板调用的门面：协议实现从本组件抽出，这里只接线 */
const stageApi = useStageViewportApi({
  viewportApi, getHost: () => host, getPreview: () => preview, cardsEl,
  busy, view, project, ui,
  refresh, refreshOpts, setView, syncStatus, syncGridAxesState, rebuildCard,
});

/* 样式列表与当前样式：读引擎运行后的内存镜像（AI 代码声明什么就显示什么），
 * 没渲染过 / 渲染失败时由 engineList 回落项目配置 */
const styles = computed(() => project.engineList);
const curStyle = computed(() => styles.value.find((x) => x.id === project.styleId) || null);
const curStyleName = computed(() => (curStyle.value ? (curStyle.value.name || curStyle.value.id) : ''));

/* 插件大类：渲染区运行状态上报的 kind 优先（反映实际注册结果），项目配置兜底 */
const pluginKind = computed(() =>
  (status.value && status.value.kind)
  || (S.proj && S.proj.plugin && S.proj.plugin.kind) || '');
/* 类型键：门/窗是 device 类里的贴墙类型（kind 同为 'device'），靠 type 区分 */
const pluginType = computed(() =>
  (status.value && status.value.type)
  || (S.proj && S.proj.plugin && S.proj.plugin.type) || '');
/* 门/窗没有「主实体」：状态全部来自字段（门磁 / 开门比例），
   引擎把 entityId 指向门磁字段只为了让插件能跑，面板上不显示成主实体 */
const isWall = computed(() => isWallType(pluginType.value));
/* 动态家具（type:'furniture'）：没有主实体、缺省无 3D 标签、贴地 */
const isFurn = computed(() => pluginType.value === 'furniture');
/* 门的离地高度固定 0（贴地不可调），窗可以调 */
const isDoor = computed(() => pluginType.value === 'door');
/* 背景插件：左下角卡片换成「安全范围」参数 —— 长×宽（米），可输入 / 滚轮快速调整 */
const isBg = computed(() => pluginKind.value === 'background');
/* 设备类（含门/窗）：左下角多一张「样式」卡片（离地高度 / 标签高度，存 styles 里） */
const isDevice = computed(() => pluginKind.value === 'device');

/* ---------------- 左下角「样式」卡片（设备类 + 背景类） ----------------
 * 卡片里改的是 styles 上存的元信息（定义层，和左侧「样式」面板同一份数据）：
 *   z            离地高度（米，设备类）
 *   labelOffset  标签高度（米，设备类）——状态标签相对「设备接地点」的距地高度，清空 = 贴模型顶面
 *   refresh      刷新率（Hz，背景类）——0 / 留空 = 静态只画一次，引擎上限 30
 * 只写数据（项目 JSON 自动保存），不做任何引擎侧改造：预览标签本身每帧按当前样式的
 * labelOffset 定位，所以把同一个值镜像到 preview.style 上就能即时看到。
 * z 在 respawn 时由 _makeObj 读 style.z 算进 obj.z，再由 plugin-preview 的
 * _applyGroundLift 抬实例 group（300ms 防抖快速重生，设备立刻升降）。 */
const metaZ = ref(0);
const metaLabel = ref('');
const metaRefresh = ref(null);
function syncStyleMeta() {
  const st = curStyle.value;
  metaZ.value = Number(st && st.z) || 0;
  const lo = st && st.labelOffset;
  metaLabel.value = (lo === undefined || lo === null || lo === '') ? '' : Number(lo);
  const rf = st && st.refresh;
  metaRefresh.value = (rf === undefined || rf === null || rf === '') ? null : Number(rf);
}
let metaTimer = null;
const clampMeta = (n) => Math.round(Math.max(0, Math.min(10, n)) * 100) / 100;
const clampRefresh = (n) => Math.round(Math.max(0, Math.min(30, n)));
/* 预览锁着的样式对象（plugin-preview.style）与项目里的样式是两份数据：
   写项目那份负责存盘，同步一份给预览负责即时生效（只在组件侧赋值，不动引擎） */
function applyStyleMetaToPreview() {
  const ps = preview && preview.style;
  if (!ps) return;
  ps.z = metaZ.value;
  if (metaLabel.value === '') delete ps.labelOffset; else ps.labelOffset = metaLabel.value;
}
function setMeta(key, raw) {
  const st = curStyle.value;
  if (!st) return;
  if (key === 'z') {
    /* 门恒贴地：离地高度不可调（与 home 的属性面板一致），避免写进 style.z 造成数据歧义 */
    if (isDoor.value) return;
    const n = Number(raw);
    if (!isFinite(n)) return;
    metaZ.value = clampMeta(n);
    st.z = metaZ.value;
    /* 离地高度影响实例摆放（obj.z 在 spawn 时读 style.z）：防抖快速重生让设备立刻升降。
     * 存盘不能靠 respawn 带上（它只重建实例不落盘），必须自己挂 scheduleSave */
    scheduleSave();
    clearTimeout(metaTimer);
    metaTimer = setTimeout(() => { if (!disposed) refreshOpts(); }, 300);
    return;
  } else if (key === 'refresh') {
    /* 背景刷新率：整数 0..30；清空 = 静态（删除键，回引擎缺省）。改频率影响引擎调度，
       快速重生一次让新频率立即生效（不重新执行代码）；同样要自己挂存盘 */
    const empty = raw === '' || raw === null || raw === undefined;
    const n = Number(raw);
    if (!empty && !isFinite(n)) return;
    metaRefresh.value = empty ? null : clampRefresh(n);
    if (empty) delete st.refresh; else st.refresh = metaRefresh.value;
    scheduleSave();
    clearTimeout(metaTimer);
    metaTimer = setTimeout(() => { if (!disposed) refreshOpts(); }, 600);
    return;
  } else {
    const empty = raw === '' || raw === null || raw === undefined;
    const n = Number(raw);
    const v = (empty || !isFinite(n)) ? null : clampMeta(n);
    metaLabel.value = v == null ? '' : v;
    if (v == null) delete st.labelOffset; else st.labelOffset = v;
  }
  applyStyleMetaToPreview();
  /* 连续输入时 scheduleSave 自带 900ms 防抖，直接挂即可（之前用 metaTimer 300ms
   * 转一手，和 z / refresh 的重渲定时器共用一个句柄，会互相取消导致改动丢失） */
  scheduleSave();
}
function wheelMeta(key, e) {
  if (key === 'refresh') {
    const base = Number.isFinite(Number(metaRefresh.value)) ? Number(metaRefresh.value) : 0;
    setMeta('refresh', base + (e.deltaY < 0 ? 1 : -1));
    return;
  }
  const cur = key === 'z' ? metaZ.value : (metaLabel.value === '' ? '' : Number(metaLabel.value));
  const base = Number.isFinite(Number(cur)) ? Number(cur) : 0;
  setMeta(key, base + (e.deltaY < 0 ? 0.05 : -0.05));
}

/* 当前样式声明的参数 + 实际生效值。背景项目：def 就是动态存储值（卡片改值=改 def，面板改 def=卡片跟着变）
 * ⚠ 不过滤「还没填 key」的半成品条目：面板里加一条参数、key 空着时，
 *   左下卡片也要能看见并试调（只是插件读不到，卡片上标「未命名」）。
 *   所以每条都带上原始下标 _idx，写回时按下标定位，不依赖 key 唯一。 */
const styleParams = computed(() => {
  /* type 归一化：bool → checkbox、缺省/未知 → text（口径见 option-schema.js） */
  const list = normalizeOptions((curStyle.value && curStyle.value.options) || []);
  return list
    .map((o, i) => (o && typeof o === 'object' ? { o, i } : null))
    .filter(Boolean)
    .map(({ o, i }) => {
      const key = o.key || '';
      return Object.assign({}, o, { _idx: i, named: !!key, value: o.def });
    });
});
/* 还没填 key 的参数条数（卡片底部提示用） */
const draftOptCount = computed(() => styleParams.value.filter((o) => !o.named).length);

/* 背景插件的安全范围（长×宽×高 米）：占位长方体实时缩放，值持久化在项目 safeW/safeD/safeH */
const safeSize = ref({ w: 8, d: 8, h: 8 });
let safeTimer = null;
/* 从项目 JSON 回读（safeW/safeD/safeH 持久化在项目里，刷新后不丢） */
function loadSafeSize() {
  safeSize.value = {
    w: Number(S.proj && S.proj.safeW) || 8,
    d: Number(S.proj && S.proj.safeD) || 8,
    h: Number(S.proj && S.proj.safeH) || 8,
  };
}
/* 实时预览：只改占位长方体（长/宽/高 + 房屋基准高度），不重跑 apply */
function applySafeOverlay() {
  if (preview && preview.safeBox) {
    const s = safeSize.value;
    preview.setSafeSize(s.w, s.d, s.h);
    const hy = optValue('houseY');       // 没声明该参数时不要覆盖 apply() 返回值兜底的高度
    if (hy != null) preview.setHouseY(hy);
  }
}
function setSafeSize(dim, v) {
  const n = Number(v);
  if (!isFinite(n)) return;
  const lo = dim === 'h' ? 1 : 2;
  const c = Math.max(lo, Math.min(100, n));   // 即时钳制：滚轮/输入不会把占位盒打成 0 或负数
  safeSize.value = Object.assign({}, safeSize.value, { [dim]: c });
  /* 写进项目数据，完整重绘时的 saveNow() 会存进项目 JSON */
  if (S.proj) { S.proj['safe' + dim.toUpperCase()] = c; }
  applySafeOverlay();
}
function wheelSafeSize(dim, e) {
  setSafeSize(dim, (Number(safeSize.value[dim]) || 8) + (e.deltaY < 0 ? 1 : -1));
  /* 滚轮不产生 blur —— 停手后 800ms 自动完整重绘一次兜底 */
  clearTimeout(safeTimer);
  safeTimer = setTimeout(() => refresh(view.value), 800);
}
/* 焦点离开输入框：归一化数值 + 完整重绘一遍背景 */
function commitSafe() {
  clearTimeout(safeTimer);
  const w = Math.min(100, Math.max(2, Math.round(Number(safeSize.value.w) || 8)));
  const d = Math.min(100, Math.max(2, Math.round(Number(safeSize.value.d) || 8)));
  const h = Math.min(100, Math.max(1, Math.round(Number(safeSize.value.h) || 8)));
  safeSize.value = { w, d, h };
  if (S.proj) { S.proj.safeW = w; S.proj.safeD = d; S.proj.safeH = h; }
  applySafeOverlay();
  refresh(view.value);
}

/* 打开背景项目时：经服务端代理读 ha-3d-home 当前户型的长×宽，
 * 返回有效值就更新安全范围（长/宽卡片 + 项目 JSON），并完整重绘一次（房屋尺寸影响构图）。
 * home 未配置 / 不可达 / 无有效值 → 静默跳过，保留本地 safeW/safeD */
async function syncHouseSize() {
  if (!isBg.value || !S.proj || disposed) return;
  try {
    const res = await api('GET', '/api/home/house');
    const w = Math.round(Number(res && res.houseW) * 10) / 10;
    const d = Math.round(Number(res && res.houseD) * 10) / 10;   // home 的「房屋深度」= 这里的安全范围宽
    if (!res || !res.ok || !(w > 0) || !(d > 0)) return;
    if (Number(S.proj.safeW) === w && Number(S.proj.safeD) === d) { applySafeOverlay(); return; }
    safeSize.value = { w, d, h: safeSize.value.h };   // 高度是本地预览参数，别被户型同步覆盖
    S.proj.safeW = w;
    S.proj.safeD = d;
    applySafeOverlay();
    refresh(view.value);
  } catch (e) { /* 静默：home 不可达不影响编辑 */ }
}

/* ---------------- 样式参数 options（左下角卡片，各家插件通用） ----------------
 * 取值来源：当前样式 options 的 def（引擎内存，AI 声明 + 存档恢复）。
 *   · 卡片里改值 → 写内存 def，respawn 快速生效，随自动保存全量落盘（原流程保留）；
 *   · 左侧「样式 / 字段」面板里的改动只存数据、不触发重渲 —— 改完点「重新渲染」看效果。
 * 背景的 offsetX/offsetZ/houseY 走「先平移背景 group / 抬降占位盒再软重渲」的快路径，其它参数统一 respawn。 */
let bgOptTimer = null;
let optsRetry = null;   // 预览忙时的补渲定时器：拖滑条会把多次重渲挤掉，最后一次不能丢

/* 读某个参数在当前样式里的最新值（刚写回 def，用这份而不是本地快照） */
function optValue(key) {
  const opt = ((curStyle.value && curStyle.value.options) || []).find((o) => o && o.key === key);
  return opt ? opt.def : undefined;
}

/* 改一个参数值：o 是卡片当前绑定的那条（带 _idx），按下标写回 def，key 空着也能存。
 * 未命名的参数（key 还是空）只存 def、不重渲 —— 插件 ctx.options 里读不到它，渲了也不会变 */
function setStyleOpt(o, v) {
  const list = (curStyle.value && curStyle.value.options) || [];
  const opt = list[o._idx] || (o.key ? list.find((x) => x && x.key === o.key) : null);
  if (opt) { opt.def = v; scheduleSave(); }
  if (!o.key) return;
  clearTimeout(bgOptTimer);
  if (isBg.value && (o.key === 'offsetX' || o.key === 'offsetZ' || o.key === 'houseY')) {
    /* 背景位置滑条：先直接平移背景 group / 抬降房屋占位盒拿即时反馈，
     * 再用缓存代码软重渲 —— 构图里的 house / safe 都带这些值，只有重画一次，
     * 撒点 / 平台 / 坑壁才会跟着房屋一起挪。 */
    preview.setBgOffset(optValue('offsetX'), optValue('offsetZ'));
    const hy = optValue('houseY');
    if (hy != null) preview.setHouseY(hy);
    bgOptTimer = setTimeout(() => { if (!disposed) refreshOpts(); }, 200);
  } else {
    /* 其它参数：用缓存的代码软重渲（不打服务端 /build），120ms 防抖 ≈ 实时 */
    bgOptTimer = setTimeout(refreshOpts, 120);
  }
}
/* options / 元信息实时预览：快速重生（respawn）—— 不重新执行 AI 代码，只重建实例：
 * 内存 def 上的新参数值直接生效，实体状态保留、相机不动（画面不跳）。
 * respawn 不可用（还没成功渲染过）或失败时回退全量渲染。 */
async function refreshOpts() {
  if (!S.proj || !preview || busy.value || preview.loading || disposed) {
    /* 上一次渲染还没结束（拖滑条时很常见）：稍后补渲一次，别把最后一次改动丢掉 */
    if (!disposed) { clearTimeout(optsRetry); optsRetry = setTimeout(refreshOpts, 250); }
    return;
  }
  if (!preview.def) return refresh(view.value);
  err.value = '';
  try {
    const st = await preview.respawn({
      styleId: project.styleId,
      safeW: isBg.value ? safeSize.value.w : undefined,
      safeD: isBg.value ? safeSize.value.d : undefined,
      safeH: isBg.value ? safeSize.value.h : undefined,
    });
    entities.value = preview.listEntities();
    ui.previewStatus = st;
    syncGridAxesState();
    applyStyleMetaToPreview();
    rebuildCard();   // 快速重生换了 def/obj/style，卡片结构重建
  } catch (e) {
    /* respawn 失败（def 已失效等）→ 全量渲染兜底 */
    return refresh(view.value);
  }
}
/* select 的 option value 在 DOM 里会变成字符串：按 schema 里的原始类型还回去 */
function castChoice(o, v) {
  const hit = (o.choices || []).find((c) => String(c.value) === String(v));
  return hit ? hit.value : v;
}
const shownEntities = computed(() => {
  const list = entities.value || [];
  /* 门窗的 entityId 只是门磁别名、家具没有主实体；背景也没有「主实体」概念，只显示 fields 绑定的实体 */
  return (isWall.value || isFurn.value || isBg.value) ? list.filter((e) => e.role !== 'main') : list;
});

/* 插件自己算出来的状态文案（门插件：已关闭 / 开 50% / 已打开） */
const effectText = computed(() => (status.value && status.value.label) || '');

/* ---------------- 主链路 ---------------- */
async function loadCode(opts) {
  /* 重渲前的保存是为了把面板里刚改的配置写盘再取代码。
   * 但 sync_config 是自己先把「最终版配置」写进内存再要求重渲的，那时引擎镜像还是旧的，
   * 这一步保存会用旧镜像把新配置覆盖掉 —— 所以它传 skipSave 跳过（渲染成功后自己保存） */
  if (!opts || !opts.skipSave) await saveNow();
  const d = await api('GET', `/api/projects/${S.proj.id}/build`);
  return d.js;
}

async function refresh(viewName, opts) {
  if (!S.proj || !preview || busy.value) return null;
  busy.value = true;
  err.value = '';
  try {
    const code = await loadCode(opts);
    const st = await preview.load({
      project: S.proj,
      code,
      styleId: project.styleId,
      view: viewName || view.value,
      safeW: isBg.value ? safeSize.value.w : undefined,
      safeD: isBg.value ? safeSize.value.d : undefined,
      safeH: isBg.value ? safeSize.value.h : undefined,
    });
    entities.value = preview.listEntities();
    ui.previewStatus = st;
    syncGridAxesState();   // 背景↔设备切换时引擎会动网格/轴，按钮状态跟着真实值走
    project.syncEngineMirror(preview);   // 内存镜像换到新 def：UI（胶囊/面板/卡片）从现在起读引擎数据
    syncStyleMeta();
    applyStyleMetaToPreview();   // 重建后把卡片上的 z / 标签高度再贴回预览样式，重新渲染不回弹
    rebuildCard();               // 代码/def 换了，卡片结构重建（值仍靠 entityVersion 刷新）
    return st;
  } catch (e) {
    err.value = e.message || String(e);
    entities.value = [];
    ui.previewStatus = { ok: false, error: err.value };
    return null;
  } finally {
    busy.value = false;
  }
}

/* ---------------- 启动页预览图（手动截图落盘） ----------------
 * 工具条「截图」按钮：按当前视角拍一张 640×480 快照存进项目目录
 * preview.png，启动页卡片直接 <img> 引用，不做任何现场 3D 渲染。 */
async function savePreviewShot() {
  if (!host || !S.proj) return;
  const cs = host.cameraState();                         // 当前机位（方位/仰角/距离/目标点）
  const bgOk = !!(preview && preview.def && preview.def.kind === 'background');
  const url = host.snapshot({
    width: 640, height: 480,
    azimuth: cs.azimuth, elevation: cs.elevation,
    distance: cs.distance, target: cs.target,            // 复刻当前角度
    background: '#ffffff',                               // 白底
    withGrid: bgOk ? false : undefined,                  // 背景插件自带整片地面，藏网格；其余跟随当前网格开关
  });
  if (!url) { toast('截图失败', true); return; }
  try {
    await act.savePreview(url);
    toast('已保存为启动页预览图');
  } catch (e) { toast('保存预览图失败: ' + e.message, true); }
}

function setView(name) {
  if (!VIEW_PRESETS[name]) return;
  view.value = name;
  host.applyView(name);
  syncStatus();
}

/* 把宿主真实的网格/轴开关读回本地按钮状态：背景插件预览时引擎会藏网格/轴，
   不同步的话按钮亮着、网格却是隐的（toggleGrid 本地状态失真） */
function syncGridAxesState() {
  if (!host) return;
  grid.value = !!(host.grid && host.grid.visible);
  axes.value = !!(host.axes && host.axes.visible);
}

function toggleGrid() {
  grid.value = !grid.value;
  host.setGrid(grid.value);
}
function toggleAxes() {
  axes.value = !axes.value;
  host.setAxes(axes.value);
}

function syncStatus() {
  if (!preview) return;
  ui.previewStatus = preview.describe();
}

function toggleEntity(e) {
  if (!preview) return;
  try {
    preview.setEntity(e.entityId, nextEntityState(e));
    entities.value = preview.listEntities();
    syncStatus();
  } catch (ex) { toast('改状态失败: ' + ex.message, true); }
}

/* 数值域直接改读数：与点击切换同一条链路（setEntity → updateAll → 插件 update() / 卡片值树刷新）。
   输入中途的 '' / '-' / '.' 不推状态，等成一个合法数再落。 */
function setEntityValue(e, v) {
  if (!preview) return;
  const s = String(v == null ? '' : v).trim();
  if (!s || !Number.isFinite(Number(s))) return;
  try {
    preview.setEntity(e.entityId, s);
    entities.value = preview.listEntities();
    syncStatus();
  } catch (ex) { toast('改状态失败: ' + ex.message, true); }
}

/* ---------------- 生命周期 ---------------- */
function initHost() {
  host = new ThreeHost(mount.value);
  host.init();
  host.setGrid(grid.value);
  host.setAxes(axes.value);
  preview = new PluginPreview(host);
  /* mock 实体状态广播：左下实体面板 + 卡片值树的统一刷新入口。
     MCP studio_set_entity / 点模型 / 点实体值三条路径都会触发，不再靠散落的手动赋值。 */
  unHa = preview.ha.on(() => {
    if (disposed || !preview) return;
    entities.value = preview.listEntities();
    ui.bumpEntityVersion();
  });

  /* 设备标签：每帧把锚点投影到屏幕，移动 DOM（文案变了才改 innerText） */
  host.addTick(() => updateLabelDom());

  /* 点击设备主体 → 按 click 配置切实体状态；拖拽视角后的松手不算点击 */
  const dom = host.renderer.domElement;
  let downX = 0, downY = 0;
  dom.addEventListener('pointerdown', (e) => { downX = e.clientX; downY = e.clientY; });
  dom.addEventListener('click', (e) => {
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 5) return;   // 拖拽视角，不算
    if (preview && preview.pickDevice(e)) clickDevice();
  });
  dom.addEventListener('mousemove', (e) => {
    dom.style.cursor = (preview && preview.pickDevice(e)) ? 'pointer' : '';
  });
}

/* 点击设备（主体或标签共用）：切状态 → 刷新左下角实体卡 */
function clickDevice() {
  if (!preview) return;
  try {
    preview.toggleDevice();
    entities.value = preview.listEntities();
    syncStatus();
  } catch (ex) { toast('切换失败: ' + ex.message, true); }
}

/* 更新标签文案与位置：锚点由 labelInfo() 投影到屏幕（设备中心正上方，距地 labelOffset 米），
   每帧写 left/top；文案/状态没变就不碰 DOM */
function updateLabelDom() {
  const el = devLabel.value;
  if (!el || !preview || !host) return;
  const info = preview.labelInfo();
  if (!info) { el.style.display = 'none'; el._sig = ''; return; }
  el.style.display = '';
  /* 位置有变化才写 style（每帧都在跑，亚像素抖动直接忽略） */
  const nx = Math.round(info.x * 10) / 10;
  const ny = Math.round(info.y * 10) / 10;
  if (el._px !== nx) { el.style.left = nx + 'px'; el._px = nx; }
  if (el._py !== ny) { el.style.top = ny + 'px'; el._py = ny; }
  if (el._sig !== info.sig) {
    el._sig = info.sig;
    el.querySelector('.ln').textContent = info.name;
    el.querySelector('.lv').textContent = info.text;
    el.classList.toggle('on', info.on);
    el.classList.toggle('clickable', info.clickable);
  }
}

/* 模型文件被改（上传覆盖 / 修复材质）：引擎的 GLB 缓存立即失效并重渲一次，
 * 否则预览一直显示旧模型（原型缓存按 URL 永不失效）。
 * bumpModel → 'model-fixed' 是所有模型变更路径的统一广播（assets store 上传、ws bump、修复按钮）。 */
function onModelFixed(e) {
  const d = e.detail || {};
  if (disposed || !S.proj || d.projId !== S.proj.id) return;
  if (preview && preview.engine && preview.engine.invalidateModels) preview.engine.invalidateModels();
  if (!busy.value) refresh(view.value);
}

onMounted(async () => {
  initHost();
  window.addEventListener('model-fixed', onModelFixed);

  stageApi.register();
  stageApi.setEntityRefresher(() => { entities.value = preview.listEntities(); });

  await nextTick();
  loadSafeSize();
  await refresh(view.value);
  syncHouseSize();   // 背景项目：拉 home 户型长宽，有效则覆盖并重绘
  syncStyleMeta();   // 渲染后才确定 def.kind，卡片的「设备专属」判定此时才可靠（渲染前那次省掉）
});

onBeforeUnmount(() => {
  disposed = true;
  window.removeEventListener('model-fixed', onModelFixed);
  if (unHa) { try { unHa(); } catch (e) { /* ignore */ } unHa = null; }
  stageApi.unregister();
  try { if (preview) preview.destroy(); } catch (e) { /* ignore */ }
  try { if (host) host.dispose(); } catch (e) { /* ignore */ }
  preview = null;
  host = null;
});

/* 切项目 / 切样式 → 重新渲染 */
watch(() => S.proj && S.proj.id, (id) => {
  if (id && !disposed) { loadSafeSize(); syncStyleMeta(); refresh(view.value).then(syncHouseSize); }
});
/* 切样式 → 快速重生（内存 def 换个 style 条目重建实例，不重新执行代码）；
 * 还没成功渲染过（无 def）时全量渲染 */
watch(() => project.styleId, () => {
  syncStyleMeta();
  if (disposed) return;
  if (preview && preview.def) refreshOpts();
  else refresh(view.value);
});
/* 左侧「样式」面板改 z / labelOffset / refresh → 卡片同步（同一份数据，反方向）。
   只同步显示，不重渲 —— 面板改动统一靠「重新渲染」按钮生效 */
watch(() => [(curStyle.value && curStyle.value.z), (curStyle.value && curStyle.value.labelOffset),
  (curStyle.value && curStyle.value.refresh)],
  () => { syncStyleMeta(); applyStyleMetaToPreview(); });
</script>

<template>
  <main id="center" class="pv-stage">
    <div ref="mount" class="pv-mount"></div>

    <!-- 设备状态标签：跟随 3D 设备，贴在「设备模型中心正上方、labelOffset 指定的距地高度」处，
         每帧由 updateLabelDom() 写 left/top（translate(-50%,-100%) 让标签底边落在锚点上） -->
    <div ref="devLabel" class="dev3d-label" style="display: none"
      title="点击切换设备状态" @click="clickDevice">
      <span class="ln"></span><span class="lv"></span>
    </div>

    <StageToolbar
      :grid="grid" :axes="axes" :busy="busy" :styles="styles" :style-id="project.styleId"
      :lock-on="lockOn" :lock-title="lockTitle"
      @toggle-grid="toggleGrid" @toggle-axes="toggleAxes" @refresh="refresh()"
      @shot="savePreviewShot" @toggle-lock="toggleLock"
      @select-style="(id) => project.styleId = id" />

    <StageControls
      :is-device="isDevice" :is-bg="isBg" :is-door="isDoor" :is-furn="isFurn"
      :cur-style-name="curStyleName" :meta-z="metaZ" :meta-label="metaLabel" :meta-refresh="metaRefresh"
      :style-params="styleParams" :draft-opt-count="draftOptCount"
      :shown-entities="shownEntities" :effect-text="effectText" :safe-size="safeSize"
      @set-meta="setMeta" @wheel-meta="wheelMeta"
      @style-opt="(o, v) => setStyleOpt(o, o.type === 'select' ? castChoice(o, v) : v)"
      @toggle-entity="toggleEntity" @entity-value="setEntityValue"
      @safe-size="setSafeSize" @wheel-safe="wheelSafeSize" @commit-safe="commitSafe" />

    <!-- 右上角 2D 平面预览（背景插件没有 plan2d，隐藏） -->
    <PlanInset v-if="!isBg" class="pv-plan" />

    <!-- 卡片只读预览：紧贴平面预览下方，宽度与 home 编辑页一致（320px）。
         仅设备类显示；纯造型家具 / 背景 / 家具包没有实体契约，不出卡。
         ⚠ 控件 act 事件刻意不接：这里只展示 cards() 在不同 mock 状态下的样子，
         不会真的控制设备（左下「实体」面板才是改状态的地方）。 -->
    <div v-if="isDevice && !isFurn" ref="cardsEl" class="pv-cards">
      <div class="pv-cards-head">
        <span>卡片预览</span>
        <span class="pv-cards-tag" title="只展示外观，控件点击不会改变实体状态">只读 · 点左下实体改状态</span>
      </div>
      <CardView v-if="cardView" :key="cardKey" :node="cardView" :power="cardPower" />
      <div v-else class="pv-cards-empty">当前插件没有可显示的卡片</div>
    </div>

    <StageStatus :err="err" :busy="busy" :status="status" />
  </main>
</template>
