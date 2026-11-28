/* P0-8：打开项目时的归一化 —— 老数据升级、默认值、catalog 提前返回、幂等。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize } from '../client/src/lib/normalize.js';

test('plugin.id 恒等于项目 id，名称跟随项目名', () => {
  const p = normalize({ id: 'abc', name: '新名字', plugin: { id: 'old', name: '旧名字' } });
  assert.equal(p.plugin.id, 'abc');
  assert.equal(p.plugin.name, '新名字');
  assert.equal(p.plugin.kind, 'device');
});

test('老 kind:opening 迁移为 device；background 的 type 固定为 bg', () => {
  assert.equal(normalize({ id: 'a', plugin: { kind: 'opening' } }).plugin.kind, 'device');
  assert.equal(normalize({ id: 'b', plugin: { kind: 'background', type: 'light' } }).plugin.type, 'bg');
});

test('catalog 项目提前返回：只归一 catalog.items，不灌 styles/fields', () => {
  const p = normalize({
    id: 'c', name: '家具', plugin: { kind: 'catalog' },
    catalog: { items: [{ id: 'x', name: '椅', model: 'x.glb' }, null] },
    snapshot: { stale: true },
  });
  assert.equal(p.catalog.items.length, 1);
  assert.equal(p.plugin.version, '1.0.0');
  assert.equal(p.styles, undefined);
  assert.equal(p.fields, undefined);
  assert.equal(p.snapshot, undefined);
});

test('options：脏键按类型剔除，select 补 choices 数组', () => {
  const p = normalize({
    id: 'd', styles: [{ id: 's', options: [
      { key: 'a', type: 'text', min: 1, max: 2 },
      { key: 'b', type: 'select' },
      { key: 'c', type: 'bool' },
    ] }],
  });
  const [a, b, c] = p.styles[0].options;
  assert.equal(a.min, undefined);
  assert.equal(a.max, undefined);
  assert.deepEqual(b.choices, []);
  assert.equal(c.type, 'checkbox');
});

test('fields：domains 字符串拆数组，valueType/enumValues 补默认值', () => {
  const p = normalize({ id: 'e', fields: [{ key: 'f', domains: 'light, switch', enumValues: 'on,off,on' }] });
  assert.deepEqual(p.fields[0].domains, ['light', 'switch']);
  assert.equal(p.fields[0].valueType, 'text');
  assert.deepEqual(p.fields[0].enumValues, ['on', 'off']);
  assert.equal(p.fields[0].attributes, '');
});

test('snapshot 不跟随项目保存；重复 normalize 结果幂等', () => {
  const first = normalize({ id: 'f', snapshot: { x: 1 }, styles: [], fields: [] });
  assert.equal(first.snapshot, undefined);
  const second = normalize(JSON.parse(JSON.stringify(first)));
  assert.deepEqual(second, first);
});
