/* P0-7：GLB 材质修复 —— gamma 提亮 / 纯黑保护 / metallic-roughness / 扩展清理 / 幂等。 */
import { createRequire } from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
import { packGlb, unpackGlb } from './helpers/glb.mjs';

const require = createRequire(import.meta.url);
const { fixGlbMaterials } = require('../server/lib/fixglb');

const glbWithMaterial = (mat) => packGlb({
  asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [] }], nodes: [],
  materials: [mat], buffers: [{ byteLength: 0 }],
});
const pbr = (over = {}) => ({ baseColorFactor: [0.8, 0.8, 0.8, 1], ...over });
const materialOf = (buf) => unpackGlb(buf).json.materials[0];

test('gamma 提亮：过暗颜色按 pow(c,1/2.2) 调整，alpha 保留', () => {
  const g = glbWithMaterial({ name: 'dark', pbrMetallicRoughness: pbr({ baseColorFactor: [0.2, 0.2, 0.2, 0.5] }) });
  const r = fixGlbMaterials(g);
  const f = materialOf(r.data).pbrMetallicRoughness.baseColorFactor;
  assert.ok(Math.abs(f[0] - Math.pow(0.2, 1 / 2.2)) < 1e-6);
  assert.equal(f[3], 0.5);
  assert.ok(r.problems.some((p) => p.includes('gamma')));
});

test('纯黑视为有意不动颜色；有贴图也不动颜色', () => {
  const black = fixGlbMaterials(glbWithMaterial({
    name: 'black', pbrMetallicRoughness: pbr({ baseColorFactor: [0, 0, 0, 1] }),
  }));
  assert.deepEqual(materialOf(black.data).pbrMetallicRoughness.baseColorFactor, [0, 0, 0, 1]);
  assert.ok(black.notes.some((n) => n.includes('纯黑')));

  const tex = fixGlbMaterials(glbWithMaterial({
    name: 'tex', pbrMetallicRoughness: pbr({ baseColorFactor: [0.1, 0.1, 0.1, 1], baseColorTexture: { index: 0 } }),
  }));
  assert.deepEqual(materialOf(tex.data).pbrMetallicRoughness.baseColorFactor, [0.1, 0.1, 0.1, 1]);
});

test('metallic>0.05 归零、roughness<0.7 抬到 0.7', () => {
  const r = fixGlbMaterials(glbWithMaterial({
    name: 'metal', pbrMetallicRoughness: pbr({ metallicFactor: 0.9, roughnessFactor: 0.2 }),
  }));
  const fixed = materialOf(r.data).pbrMetallicRoughness;
  assert.equal(fixed.metallicFactor, 0);
  assert.equal(fixed.roughnessFactor, 0.7);
  assert.ok(r.problems.length >= 2);
});

test('压暗扩展被清掉，空 extensions 对象一并删除', () => {
  const r = fixGlbMaterials(glbWithMaterial({
    name: 'ext', extensions: { KHR_materials_specular: {}, KHR_materials_emissive_strength: {} },
    pbrMetallicRoughness: pbr(),
  }));
  const mat = materialOf(r.data);
  assert.equal(mat.extensions, undefined);
  assert.ok(r.problems.some((p) => p.includes('KHR_materials_specular')));
});

test('幂等：修过一次后再跑 changed=0，产物 JSON 一致', () => {
  const src = glbWithMaterial({
    name: 'again',
    pbrMetallicRoughness: pbr({ baseColorFactor: [0.15, 0.15, 0.15, 1], metallicFactor: 0.8, roughnessFactor: 0.1 }),
    extensions: { KHR_materials_specular: {} },
  });
  const a = fixGlbMaterials(src);
  assert.ok(a.changed > 0);
  const b = fixGlbMaterials(a.data);
  assert.equal(b.changed, 0);
  assert.equal(b.problems.length, 0);
  assert.deepEqual(unpackGlb(b.data).json, unpackGlb(a.data).json);
});

test('writeGlb：JSON chunk 保持 4 字节对齐，产物可再 parse', () => {
  const src = glbWithMaterial({ name: 'x', pbrMetallicRoughness: pbr({ metallicFactor: 0.7 }) });
  const r = fixGlbMaterials(src);
  const info = unpackGlb(r.data);
  assert.equal(info.jsonLen % 4, 0);
  assert.equal(info.json.asset.version, '2.0');
  assert.equal(r.data.readUInt32LE(8), r.data.length);
});
