/* P0-4：配置漂移对比 —— 集合语义、类型脏键归零、数值/文本等价、brief 截断、pluginKind 分叉。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { diffConfig } from '../client/src/config-diff.js';

const style = (over = {}) => ({ id: 's', name: 'S', z: 0, labelOffset: '', options: [], ...over });
const field = (over = {}) => ({ key: 'f', label: 'F', domains: [], enumValues: [], valueType: 'text', attributes: '', ...over });

test('styles 按 id 匹配、options 按 key 匹配，顺序无关', () => {
  const mk = (keys) => style({ options: keys.map((k) => ({ key: k, label: k, type: 'text', def: '1' })) });
  const d = diffConfig([mk(['x', 'y'])], [], [mk(['y', 'x'])], [], 'device');
  assert.equal(d.changeCount, 0);
  assert.deepEqual(d.scopes, { styles: 0, fields: 0 });
});

test('类型特有键按 optionOwns 归零：切类型残留的 min/max 不报差异', () => {
  const a = [style({ options: [{ key: 'o', type: 'text', def: '1', min: 0, max: 10 }] })];
  const b = [style({ options: [{ key: 'o', type: 'text', def: '1' }] })];
  assert.equal(diffConfig(a, [], b, [], 'device').changeCount, 0);
  /* type 本身改了照常报 */
  const c = [style({ options: [{ key: 'o', type: 'range', def: '1' }] })];
  assert.ok(diffConfig(a, [], c, [], 'device').changeCount > 0);
});

test('fields：domains / enumValues 排序后比，attributes 换行归一后比', () => {
  const a = [field({ domains: ['light', 'switch'], valueType: 'enum', enumValues: ['on', 'off'], attributes: 'a: 1\r\n' })];
  const b = [field({ domains: ['switch', 'light'], valueType: 'enum', enumValues: ['off', 'on'], attributes: 'a: 1' })];
  assert.equal(diffConfig([], a, [], b, 'device').changeCount, 0);
});

test('数值 "0.3" 与 0.3 等价；def 也按字符串比', () => {
  const a = [style({ options: [{ key: 'o', type: 'range', min: '0.3', def: '0.3' }] })];
  const b = [style({ options: [{ key: 'o', type: 'range', min: 0.3, def: 0.3 }] })];
  assert.equal(diffConfig(a, [], b, [], 'device').changeCount, 0);
});

test('pluginKind：background 忽略 z / labelOffset，device 仍比较', () => {
  const a = [style({ z: 0, labelOffset: 'top' })];
  const b = [style({ z: 0.5, labelOffset: 'bottom' })];
  assert.equal(diffConfig(a, [], b, [], 'background').changeCount, 0);
  assert.ok(diffConfig(a, [], b, [], 'device').changeCount >= 2);
});

test('summary 用中文人话，长值截断带省略号', () => {
  const long = 'x'.repeat(200);
  const opt = (def) => [style({ options: [{ key: 'o', label: '开关', type: 'text', def }] })];
  const d = diffConfig(opt('旧'), [], opt(long), [], 'device');
  assert.equal(d.changeCount, 1);
  assert.match(d.summary[0], /参数 开关\(o\)\.def/);
  assert.ok(d.summary[0].includes('…'));
  assert.ok(!d.summary[0].includes(long));
});

test('新增/删除样式与字段给出 kind 标记', () => {
  const d = diffConfig([style()], [field({ key: 'gone' })], [], [], 'device');
  assert.ok(d.changes.some((c) => c.kind === 'removed' && c.scope === 'styles'));
  assert.ok(d.changes.some((c) => c.kind === 'removed' && c.scope === 'fields'));
});
