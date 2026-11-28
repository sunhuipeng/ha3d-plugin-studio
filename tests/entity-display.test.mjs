/* 3-组.1：从 PluginStage 抽出的实体纯逻辑，行为必须与拆分前一致。 */
import test from 'node:test';
import assert from 'node:assert/strict';

const m = await import('../client/src/lib/entity-display.js');

test('entKind：天气 / 主实体 / 比例 / 数值 / 二态，比例优先于数值域', () => {
  assert.equal(m.entKind({ domain: 'weather' }), 'weather');
  assert.equal(m.entKind({ role: 'main', domain: 'light' }), 'main');
  assert.equal(m.entKind({ domain: 'sensor', fieldKey: 'door_ratio' }), 'ratio');
  assert.equal(m.entKind({ domain: 'sensor', fieldKey: 'power' }), 'numeric');
  assert.equal(m.entKind({ domain: 'binary_sensor', fieldKey: 'contact' }), 'binary');
});

test('entText：天气 / 百分比 / 读数+单位 / 开关文案', () => {
  assert.equal(m.entText({ domain: 'weather', state: 'rainy' }), '雨');
  assert.equal(m.entText({ domain: 'sensor', fieldKey: 'ratio', state: '42' }), '42%');
  assert.equal(m.entText({ domain: 'sensor', state: '850', unit: 'W' }), '850 W');
  assert.equal(m.entText({ domain: 'switch', state: 'on' }), '开');
  assert.equal(m.entText({ domain: 'switch', state: 'off' }), '关');
});

test('nextEntityState：ratio 循环 / 天气循环 / 二态取反 / 数值档位', () => {
  assert.equal(m.nextEntityState({ domain: 'sensor', fieldKey: 'ratio', state: '0' }), '50');
  assert.equal(m.nextEntityState({ domain: 'sensor', fieldKey: 'ratio', state: '50' }), '100');
  assert.equal(m.nextEntityState({ domain: 'sensor', fieldKey: 'ratio', state: '100' }), '0');
  assert.equal(m.nextEntityState({ domain: 'weather', state: 'sunny' }), 'partlycloudy');
  assert.equal(m.nextEntityState({ domain: 'switch', state: 'on' }), 'off');
  assert.equal(m.nextEntityState({ domain: 'sensor', state: '0' }), '50');
  assert.equal(m.nextEntityState({ domain: 'sensor', state: '12' }), '0');
});

test('entDotOn / entStep / nextState 保持原判定', () => {
  assert.equal(m.entDotOn({ domain: 'sensor', state: '0' }), false);
  assert.equal(m.entDotOn({ domain: 'sensor', state: '3' }), true);
  assert.equal(m.entDotOn({ domain: 'light', state: 'on' }), true);
  assert.equal(m.entStep({ attributes: { step: 2 } }), 2);
  assert.equal(m.entStep({ attributes: {} }), 'any');
  assert.equal(m.nextState({ domain: 'cover', state: 'open' }), 'closed');
  assert.equal(m.nextState({ domain: 'climate', state: 'off' }), 'cool');
});
