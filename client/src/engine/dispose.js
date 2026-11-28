/* 3D 资源释放统一口径（studio 预览 / 缩略图 / 模型大图共用）
 *
 * 背景：three-host._disposeObject 早期只清 map/emissiveMap/alphaMap/normalMap 四种贴图，
 * GLB 常见的 roughnessMap / metalnessMap / aoMap / bumpMap / envMap 以及材质 userData 里挂的
 * 纹理会随 respawn / 切样式反复泄漏。这里把「收集」与「释放」做成同一份清单，
 * 三处清理都走它，并统一支持 shared 集合（缓存原型 / 跨实例共享资源跳过释放）。
 *
 * 用 duck typing（isTexture / isMaterial / isBufferGeometry）而不是 instanceof：
 * 本模块要能在 Node 测试里直接跑，不依赖 three 的模块解析。
 */

/** 材质上需要显式释放的贴图槽位（含 GLB/PBR 常见项） */
export const TEXTURE_KEYS = [
  'map', 'emissiveMap', 'alphaMap', 'normalMap',
  'roughnessMap', 'metalnessMap', 'aoMap', 'bumpMap',
  'displacementMap', 'lightMap', 'envMap',
  'specularMap', 'specularIntensityMap', 'specularColorMap',
  'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap',
  'iridescenceMap', 'iridescenceThicknessMap',
  'sheenColorMap', 'sheenRoughnessMap',
  'transmissionMap', 'thicknessMap', 'anisotropyMap',
];

function materialsOf(material) {
  if (!material) return [];
  return Array.isArray(material) ? material.filter(Boolean) : [material];
}

/** 材质 userData 里挂的资源（一层层找，跳过 Object3D / 循环引用 / 过深结构） */
function userDataResources(userData) {
  const out = [];
  const seen = new Set();
  const walk = (v, depth) => {
    if (!v || typeof v !== 'object' || seen.has(v) || depth > 6) return;
    seen.add(v);
    if (v.isTexture || v.isMaterial || v.isBufferGeometry) { out.push(v); return; }
    if (v.isObject3D) return;              // 场景树由 traverse 覆盖，不从 userData 反向深挖
    if (Array.isArray(v)) { v.forEach((x) => walk(x, depth + 1)); return; }
    for (const k of Object.keys(v)) {
      if (k === 'parent' || k === 'children' || k === 'object') continue;
      walk(v[k], depth + 1);
    }
  };
  walk(userData, 0);
  return out;
}

/** 收集子树持有的全部资源；用于「摘出节点另存」时给剩余场景设 skip 集合 */
export function collectResources(root, out = new Set()) {
  if (!root || typeof root.traverse !== 'function') return out;
  root.traverse((o) => {
    if (o.geometry) out.add(o.geometry);
    materialsOf(o.material).forEach((m) => {
      out.add(m);
      TEXTURE_KEYS.forEach((k) => { if (m[k]) out.add(m[k]); });
      userDataResources(m.userData).forEach((r) => out.add(r));
    });
  });
  return out;
}

/** 释放子树资源；shared 里的对象跳过（缓存原型 / 跨实例共享贴图） */
export function disposeObject3D(root, shared) {
  if (!root || typeof root.traverse !== 'function') return;
  const skip = shared || new Set();
  const done = new Set();
  const release = (r) => {
    if (!r || skip.has(r) || done.has(r)) return;
    done.add(r);
    if (typeof r.dispose === 'function') { try { r.dispose(); } catch (e) { /* ignore */ } }
  };
  root.traverse((o) => {
    release(o.geometry);
    materialsOf(o.material).forEach((m) => {
      if (skip.has(m)) return;             // 共享材质的贴图也应随原型保留
      TEXTURE_KEYS.forEach((k) => release(m[k]));
      userDataResources(m.userData).forEach(release);
      release(m);
    });
  });
}
