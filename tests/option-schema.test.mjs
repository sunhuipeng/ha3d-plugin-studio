/* P0-3：option 控件类型 schema —— bool 历史写法、类型特有键清理、双实现同口径。 */
import { createRequire } from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeOptionType as cType, optionOwns as cOwns, stripExtraOptionKeys as cStrip,
} from '../client/src/option-schema.js';

const require = createRequire(import.meta.url);
const S = require('../server/lib/option-schema');

test('normalizeOptionType：bool→checkbox、未知→text、合法值保留', () => {
  for (const norm of [S.normalizeOptionType, cType]) {
    assert.equal(norm('bool'), 'checkbox');
    assert.equal(norm('BOOL'), 'checkbox');
    assert.equal(norm('range'), 'range');
    assert.equal(norm('something'), 'text');
    assert.equal(norm(undefined), 'text');
  }
});

test('optionOwns：类型特有字段表（range 三项 / number step / select choices）', () => {
  assert.equal(cOwns('range', 'min'), true);
  assert.equal(cOwns('range', 'choices'), false);
  assert.equal(cOwns('number', 'step'), true);
  assert.equal(cOwns('select', 'choices'), true);
  assert.equal(cOwns('text', 'min'), false);
  assert.equal(cOwns('checkbox', 'step'), false);
});

test('stripExtraOptionKeys：按类型删脏键，共有键保留，就地返回原对象', () => {
  const a = { key: 'x', type: 'text', min: 1, max: 2, step: 0.1, choices: [] };
  assert.equal(S.stripExtraOptionKeys(a, 'text'), a);
  assert.deepEqual(a, { key: 'x', type: 'text' });

  const b = { key: 'y', type: 'range', min: 0, max: 1, step: 0.1, choices: ['脏'] };
  cStrip(b, 'range');
  assert.deepEqual(b, { key: 'y', type: 'range', min: 0, max: 1, step: 0.1 });
});

test('双实现同口径：逐类型跑同一份脏 option，server/client 结果一致', () => {
  for (const type of ['range', 'number', 'select', 'checkbox', 'text', 'bool', 'unknown']) {
    const a = { key: 'k', min: 1, max: 2, step: 0.5, choices: [1] };
    const b = { ...a };
    S.stripExtraOptionKeys(a, type);
    cStrip(b, type);
    assert.deepEqual(a, b, `type=${type}`);
    assert.equal(S.normalizeOptionType(type), cType(type), `type=${type}`);
  }
});
