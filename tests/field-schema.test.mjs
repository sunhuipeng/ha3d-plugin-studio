/* P0-2：字段类型 schema —— 服务端/客户端双实现同口径。 */
import { createRequire } from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
import { splitList as cSplit, normalizeFieldType as cType, normalizeEnumValues as cEnums } from '../client/src/field-schema.js';

const require = createRequire(import.meta.url);
const S = require('../server/lib/field-schema');

test('splitList：数组原样、字符串按空白/中英文逗号拆、去空', () => {
  for (const split of [S.splitList, cSplit]) {
    assert.deepEqual(split(['a', ' b ', '']), ['a', 'b']);
    assert.deepEqual(split('on, off， heat  auto'), ['on', 'off', 'heat', 'auto']);
    assert.deepEqual(split(null), []);
  }
});

test('normalizeFieldType：三种合法值保留，未知/空值回落 text', () => {
  for (const norm of [S.normalizeFieldType, cType]) {
    assert.equal(norm('NUMBER'), 'number');
    assert.equal(norm('enum'), 'enum');
    assert.equal(norm('BOOL'), 'text');
    assert.equal(norm(null), 'text');
  }
});

test('normalizeEnumValues：去重且保持首次出现顺序', () => {
  for (const norm of [S.normalizeEnumValues, cEnums]) {
    assert.deepEqual(norm('on,off,on, auto'), ['on', 'off', 'auto']);
    assert.deepEqual(norm([1, '1', null, '  ']), ['1']);
  }
});

test('双实现同口径：同一批输入在 server/client 得到完全一致的结果', () => {
  const samples = [null, '', 'a,b，c', ['x', 'y', 'x'], 42, 'on, on'];
  for (const v of samples) {
    assert.deepEqual(S.splitList(v), cSplit(v), `splitList ${JSON.stringify(v)}`);
    assert.deepEqual(S.normalizeEnumValues(v), cEnums(v), `enums ${JSON.stringify(v)}`);
  }
  for (const t of [undefined, 'number', 'TEXT', 'enum', 'bool', 'xyz']) {
    assert.equal(S.normalizeFieldType(t), cType(t), `type ${t}`);
  }
});
