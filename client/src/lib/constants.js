/* 静态枚举与纯判定：不依赖 Vue / Pinia，供 stores、引擎和面板共用。
 * 从原 store.js 顶部搬出，保持导出名与取值一字不变。 */

/* 设备类型枚举与服务端共用同一份 JSON（shared/plugin-types.json），
 * 改 type 只需改一处，两端构建时自动带上。 */
import pluginTypes from '../../../shared/plugin-types.json' with { type: 'json' };

/* 设备类插件（kind:'device'）可选的 type：
 *   DEVICE_TYPES —— HA 实体域（灯/开关/空调…）
 *   WALL_TYPES   —— 贴墙设备：门 / 窗。它们**没有独立的 kind**，就是 type 不同的设备类，
 *                   只是数据放在 home 的 floors.doors/windows 里、默认不显示 3D 标签。
 *   FURN_TYPES   —— 动态家具：type:'furniture'，用 model3d 按参数现场建模（参考 home 的 wardrobe），
 *                   实例存 home 的 floors.devices，缺省无 3D 标签 / 不可点击 / 贴地。
 *                   家具分类由插件级 `ftype` 声明（取值 = home 的 assets/catalog.json types，
 *                   枚举运行时由 GET /api/catalog-types 下发，见 stores/assets.js）。 */
const DEVICE_TYPES = pluginTypes.device;
const WALL_TYPES = pluginTypes.wall;
const FURN_TYPES = pluginTypes.furn;
export const MODEL_TYPES = DEVICE_TYPES.concat(WALL_TYPES, FURN_TYPES);
export const isWallType = (t) => t === 'door' || t === 'window';
export const isFurnType = (t) => t === 'furniture';
export const OPTION_TYPES = [
  { value: 'range', label: 'range 滑条' },
  { value: 'number', label: 'number 数字' },
  { value: 'checkbox', label: 'checkbox 复选' },
  { value: 'select', label: 'select 下拉' },
  { value: 'text', label: 'text 文本（缺省）' },
];
/* 字段 domains 多选可用的实体域（HA 常用） */
export const ENTITY_DOMAINS = [
  'sensor', 'binary_sensor', 'switch', 'light', 'climate', 'cover', 'fan',
  'humidifier', 'water_heater', 'lock', 'media_player', 'number', 'select',
  'button', 'vacuum', 'camera',
];
