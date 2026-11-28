'use strict';
/* P0-1：家具包 schema 纯函数 —— id 规则 / 默认值 / 校验分级 / 清单构建。 */
import { createRequire } from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const S = require('../server/lib/catalog-schema');

const item = (over = {}) => ({
  id: 'chair_1', name: '椅子', type: 'sofa', w: 0.6, d: 0.6, h: 0.9, model: 'chair.glb', ...over,
});
const proj = (items) => ({ id: 'p', name: '测试家具', plugin: { id: 'p', version: '1.0.0' }, catalog: { items } });

test('ITEM_ID_RE：字母数字开头，_ . - 合法，下划线开头与超长拒绝', () => {
  assert.ok(S.ITEM_ID_RE.test('chair_1'));
  assert.ok(S.ITEM_ID_RE.test('a.b-c.2'));
  assert.ok(!S.ITEM_ID_RE.test('_chair'));
  assert.ok(!S.ITEM_ID_RE.test('-chair'));
  assert.ok(!S.ITEM_ID_RE.test('x'.repeat(65)));
  assert.ok(S.ITEM_ID_RE.test('x'.repeat(64)));
});

test('slugOf：去后缀 + 小写 + 非法字符转下划线', () => {
  assert.equal(S.slugOf('My Chair.glb'), 'my_chair');
  assert.equal(S.slugOf('red/chair 02.GLB'), 'red_chair_02');
  assert.equal(S.slugOf(''), 'item');
});

test('uniqueId：碰撞递增 _2 / _3，非法 base 先 slug 化', () => {
  const taken = new Set(['chair', 'chair_2']);
  assert.equal(S.uniqueId('chair', taken), 'chair_3');
  assert.equal(S.uniqueId('My Chair.glb', new Set()), 'my_chair');
});

test('itemDef：缺省尺寸/颜色，type 大小写归一，非法尺寸回退', () => {
  const d = S.itemDef({ id: 'a', name: 'A', type: 'SOFA', w: -1, h: 'abc' });
  assert.equal(d.type, 'sofa');
  assert.equal(d.w, 0.8);
  assert.equal(d.d, 0.8);
  assert.equal(d.h, 0.6);
  assert.equal(d.color, '#9aa7b8');
  assert.equal(d.scale, undefined);
});

test('validateCatalog：空清单 / 空名 / 分类越界 / 模型缺失按 error 分级，unused 为 warn', () => {
  const empty = S.validateCatalog(proj([]), []);
  assert.ok(empty.some((w) => w.level === 'error' && w.msg.includes('还没有家具')));

  const bad = S.validateCatalog(proj([item({ type: 'space', model: 'missing.glb' })]), ['other.glb']);
  const errs = bad.filter((w) => w.level === 'error').map((w) => w.msg);
  assert.ok(errs.some((m) => m.includes('分类')));
  assert.ok(errs.some((m) => m.includes('模型文件不存在')));
  assert.ok(bad.some((w) => w.level === 'warn' && w.msg.includes('没被任何家具引用')));

  assert.ok(!S.validateCatalog(proj([item()]), ['chair.glb']).length);
});

test('checkItems：strict=false 时分类越界与模型缺失降级为 warning', () => {
  const bad = item({ type: 'unknown', model: 'nope.glb' });
  const strict = S.checkItems([bad], ['chair.glb'], S.FALLBACK_TYPES, true);
  const loose = S.checkItems([bad], ['chair.glb'], S.FALLBACK_TYPES, false);
  assert.ok(strict.errors.length >= 2);
  assert.equal(strict.warnings.length, 0);
  assert.equal(loose.errors.length, 0);
  assert.equal(loose.warnings.length, 2);
});

test('buildCatalogManifest：结构固定、顺序随 items，bump 只在末位 +1', () => {
  const p = proj([item(), item({ id: 'table_1', model: 'table.glb' })]);
  const mf = S.buildCatalogManifest(p, false);
  assert.equal(mf.kind, 'catalog');
  assert.equal(mf.id, 'p');
  assert.equal(mf.version, '1.0.0');
  assert.deepEqual(mf.items.map((it) => it.id), ['chair_1', 'table_1']);
  assert.equal(S.buildCatalogManifest(p, true).version, '1.0.1');
  assert.equal(S.buildCatalogManifest({ id: 'x', plugin: { version: 'bad' } }, true).version, '1.0.1');
});
