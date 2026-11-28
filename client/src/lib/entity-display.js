/* 左下角实体卡的纯展示逻辑：语义分类 / 文案 / 下一个状态。
 * 从 PluginStage 抽出，无 Vue / 引擎依赖，可独立测试。
 * 判定只认 domain / role / fieldKey，不猜中文 label。 */

export const WEATHER_SEQ = ['sunny', 'partlycloudy', 'cloudy', 'rainy', 'pouring', 'snowy', 'fog'];
export const WEATHER_TEXT = {
  sunny: '晴', 'clear-night': '晴夜', partlycloudy: '少云', cloudy: '多云',
  rainy: '雨', pouring: '暴雨', lightning: '雷雨', snowy: '雪',
  fog: '雾', windy: '风', hail: '冰雹',
};

/* 数值域白名单：state 是数字（功率 / 电压 / 电量 / 倒计时…） */
export const NUM_DOMAINS = new Set(['sensor', 'number', 'input_number', 'counter']);

/* ratio 必须排在 numeric 前：开门比例常绑在 sensor 上，但按 fieldKey 才认得出百分比语义 */
export const RATIO_KEY = /ratio|position|percent|pct|progress|angle/i;

/* 实体开关：按域给一个「另一半」状态 */
export function nextState(e) {
  const s = String(e.state || '');
  const dom = e.domain;
  if (dom === 'cover') return s === 'open' ? 'closed' : 'open';
  if (dom === 'lock') return s === 'unlocked' ? 'locked' : 'unlocked';
  if (dom === 'vacuum') return s === 'cleaning' ? 'docked' : 'cleaning';
  if (dom === 'climate') return s === 'off' ? 'cool' : 'off';
  if (dom === 'media_player') return s === 'playing' ? 'off' : 'playing';
  return (s === 'on' || s === 'open') ? 'off' : 'on';
}

/* 实体语义（决定左下角用什么控件）：
 *   weather → 天气循环 / main → 主实体开关 / ratio → 百分比 0-50-100 循环
 *   numeric → 数值域，直接输入任意读数 / binary → 其余二态（门磁 / 开关量） */
export function entKind(e) {
  if (e.domain === 'weather') return 'weather';
  if (e.role === 'main') return 'main';
  const k = String(e.fieldKey || '');
  if (RATIO_KEY.test(k)) return 'ratio';
  if (NUM_DOMAINS.has(String(e.domain || ''))) return 'numeric';
  return 'binary';
}

export function isOnText(s) {
  return s === 'on' || s === 'open' || s === '1' || s === 'true' || s === 'opening';
}

/* 数值控件：步长取实体属性，没写就 'any'（不设 min/max —— 功率 850W 不能被 0~120 卡住） */
export function entStep(e) {
  const n = Number(e && e.attributes ? e.attributes.step : NaN);
  return Number.isFinite(n) && n > 0 ? n : 'any';
}

/* 圆点高亮：数值 / 百分比看读数是否 > 0，其余仍按开关文案 */
export function entDotOn(e) {
  const kind = entKind(e);
  if (kind === 'ratio' || kind === 'numeric') return parseFloat(e.state) > 0;
  return isOnText(String(e.state || ''));
}

/* 给人看的显示值：数值域 → 读数 + 单位，比例 → 百分比，门磁 → 开/关 */
export function entText(e) {
  const s = String(e.state == null ? '' : e.state);
  if (e.domain === 'weather') return WEATHER_TEXT[s] || s || '—';
  const kind = entKind(e);
  if (kind === 'ratio') {
    const n = parseFloat(s);
    return isNaN(n) ? (s || '—') : Math.round(n) + '%';
  }
  if (kind === 'numeric') return s ? s + (e.unit ? ' ' + e.unit : '') : '—';
  if (isOnText(s)) return '开';
  if (s === 'off' || s === 'closed' || s === 'closing' || s === '0' || s === 'false') return '关';
  return s || '—';
}

/* 点击实体后应写入的下一个状态（ratio 0→50→100、weather 顺序循环、binary 取反） */
export function nextEntityState(e) {
  const kind = entKind(e);
  if (kind === 'ratio') {
    const n = parseFloat(e.state);
    const cur = isNaN(n) ? 0 : n;
    return cur < 50 ? '50' : cur < 100 ? '100' : '0';
  }
  if (kind === 'weather') {
    const i = WEATHER_SEQ.indexOf(String(e.state || ''));
    return WEATHER_SEQ[(i + 1 + WEATHER_SEQ.length) % WEATHER_SEQ.length];
  }
  if (kind === 'binary') return isOnText(String(e.state || '')) ? 'off' : 'on';
  if (kind === 'numeric') {
    const n = parseFloat(e.state);
    return (isNaN(n) || n <= 0) ? '50' : '0';
  }
  return nextState(e);
}
