/* P0-5：字段属性 YAML 归一化与解析（含缓存）。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeAttrsYaml, parseAttrsYaml } from '../client/src/attrs-yaml.js';

test('normalizeAttrsYaml：CRLF 归一、行尾空格与首尾空行清掉', () => {
  assert.equal(normalizeAttrsYaml('\r\n  a: 1   \r\n  b: 2\t\r\n\r\n'), '  a: 1\n  b: 2');
  assert.equal(normalizeAttrsYaml(null), '');
  assert.equal(normalizeAttrsYaml(''), '');
});

test('normalizeAttrsYaml：对象按格式化 JSON 收', () => {
  assert.equal(normalizeAttrsYaml({ a: 1 }), '{\n  "a": 1\n}');
});

test('parseAttrsYaml：空文本返回 empty，正常映射给出 keys', () => {
  assert.deepEqual(parseAttrsYaml(''), { ok: true, value: {}, keys: [], empty: true, error: '' });
  const r = parseAttrsYaml('friendly_name: 客厅温度\nunit: °C');
  assert.equal(r.ok, true);
  assert.deepEqual(r.keys, ['friendly_name', 'unit']);
  assert.equal(r.value.unit, '°C');
});

test('parseAttrsYaml：顶层数组 / 标量报错并给出人话提示', () => {
  assert.match(parseAttrsYaml('- a\n- b').error, /不能是数组或单个值/);
  assert.match(parseAttrsYaml('just a string').error, /不能是数组或单个值/);
});

test('parseAttrsYaml：语法错误带行列号', () => {
  const r = parseAttrsYaml('a: 1\nb: [1,\n');
  assert.equal(r.ok, false);
  assert.match(r.error, /第 \d+ 行第 \d+ 列/);
  assert.deepEqual(r.value, {});
});

test('parseAttrsYaml：同样文本命中缓存，返回同一引用', () => {
  const text = 'cache_key: value';
  assert.equal(parseAttrsYaml(text), parseAttrsYaml(text));
});
