/* 3-服.2：设备类型枚举单一来源，服务端不再正则抠前端源码。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const shared = require('../shared/plugin-types.json');
const { MODEL_TYPES } = await import('../client/src/lib/constants.js');

test('3-服.2：前端 MODEL_TYPES 与 shared JSON 逐项一致', () => {
  assert.deepEqual(MODEL_TYPES, [...shared.device, ...shared.wall, ...shared.furn]);
  assert.ok(MODEL_TYPES.includes('door') && MODEL_TYPES.includes('window'));
  assert.ok(MODEL_TYPES.includes('furniture'));
});

test('3-服.2：tools-projects 启动时不再读 client 源码做正则校验', async () => {
  const src = await (await import('node:fs/promises')).readFile(
    new URL('../server/mcp/tools-projects.js', import.meta.url), 'utf8');
  assert.ok(!/assertPluginTypesSync/.test(src));
  assert.ok(!/client\/src\/lib\/constants\.js/.test(src));
  assert.match(src, /shared\/plugin-types\.json/);
});
