/* P0-6：GLB 拆分纯函数 —— GLB 解析边界、四 componentType、烘焙与产物可再读。 */
import { createRequire } from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
import { sceneGlb, unpackGlb } from './helpers/glb.mjs';

const require = createRequire(import.meta.url);
const { splitGlb, splitGlbOne } = require('../server/lib/split-glb');

test('parseGlb 边界：非 GLB / 版本非 2 / 缺 JSON chunk 都抛错', () => {
  assert.throws(() => splitGlb(Buffer.alloc(32), 'x'), /不是 GLB/);
  const badVersion = sceneGlb();
  badVersion.writeUInt32LE(1, 4);
  assert.throws(() => splitGlb(badVersion, 'x'), /仅支持 glTF 2.0/);
  const noJson = sceneGlb();
  noJson.writeUInt32LE(0x004e4942, 16);
  assert.throws(() => splitGlb(noJson, 'x'), /缺少 JSON chunk/);
});

test('splitGlb 全拆：两个顶层节点各出一个文件，空节点跳过', () => {
  const out = splitGlb(sceneGlb({ withEmpty: true }), 'part');
  assert.deepEqual(out.map((r) => r.file), ['part__door_left.glb', 'part__door_right.glb']);
  assert.ok(out.every((r) => r.data.length > 20));
});

test('splitGlb 文件名去重：同名节点第二个加 __2 后缀', () => {
  const out = splitGlb(sceneGlb({ names: ['same name', 'same name'] }), 'p');
  assert.deepEqual(out.map((r) => r.file), ['p__same_name.glb', 'p__same_name_2.glb']);
});

test('splitGlbOne：按名单拆；找不到节点 / 节点无网格抛错', () => {
  const buf = sceneGlb({ withEmpty: true });
  const one = splitGlbOne(buf, 'one', 'door_left');
  assert.equal(one.length, 1);
  assert.equal(one[0].node, 'door_left');
  assert.throws(() => splitGlbOne(buf, 'one', 'nope'), /找不到节点/);
  assert.throws(() => splitGlbOne(buf, 'one', 'empty_group'), /没有网格/);
});

test('世界矩阵烘焙：节点 translation 写进顶点，输出节点回到原点', () => {
  const out = splitGlb(sceneGlb(), 'w');
  const left = unpackGlb(out[0].data).json;
  const right = unpackGlb(out[1].data).json;
  const posMin = (g) => g.accessors[g.meshes[0].primitives[0].attributes.POSITION].min[0];
  assert.ok(Math.abs(posMin(left) - 1) < 1e-5, `left min.x=${posMin(left)}`);
  assert.ok(Math.abs(posMin(right) + 1) < 1e-5, `right min.x=${posMin(right)}`);
  assert.deepEqual(left.nodes[0].translation, undefined);
  assert.deepEqual(left.nodes[0].rotation, undefined);
});

test('材质重映射：产物保留材质名，索引与网格数正确', () => {
  const out = splitGlb(sceneGlb(), 'm');
  for (const r of out) {
    const g = unpackGlb(r.data).json;
    assert.equal(g.materials.length, 1);
    assert.equal(g.materials[0].name, 'mat_a');
    assert.equal(g.meshes.length, 1);
    assert.equal(g.nodes.length, 1);
  }
});

test('readAccessor 四种 componentType：uint8 / uint16 / uint32 / float 索引都能拆', () => {
  for (const t of [5121, 5123, 5125, 5126]) {
    const out = splitGlb(sceneGlb({ indexType: t }), 'i');
    assert.equal(out.length, 2, `componentType=${t}`);
    const g = unpackGlb(out[0].data).json;
    const idx = g.accessors[g.meshes[0].primitives[0].indices];
    assert.equal(idx.count, 3);
  }
});

test('产物可再 parse / 再拆：输出是合法 GLB', () => {
  const out = splitGlb(sceneGlb(), 'r');
  const again = splitGlb(out[0].data, 'sub');
  assert.equal(again.length, 1);
  assert.ok(again[0].data.readUInt32LE(0) === 0x46546c67);
});
