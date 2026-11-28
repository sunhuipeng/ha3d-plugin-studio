/* 4-服.10：GLB 重处理走 worker，主线程只做异步 I/O。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { sceneGlb } from './helpers/glb.mjs';

const require = createRequire(import.meta.url);
const { runGlbTask } = require('../server/lib/glb-tasks.js');

test('4-服.10：split 在 worker 里跑，结果与同步实现一致', async () => {
  const buf = sceneGlb();
  const parts = await runGlbTask('split', buf, { base: 'door' });
  assert.equal(parts.length, 2);
  assert.deepEqual(parts.map((p) => p.node), ['door_left', 'door_right']);
  for (const p of parts) assert.ok(p.data instanceof Uint8Array, '结构化克隆后仍是字节数组');
});

test('4-服.10：splitOne / fix 走同一个 worker', async () => {
  const buf = sceneGlb();
  const one = await runGlbTask('splitOne', buf, { base: 'door', node: 'door_left' });
  assert.equal(one.length, 1);
  assert.equal(one[0].node, 'door_left');

  const fixed = await runGlbTask('fix', buf);
  assert.ok(fixed.changed >= 1, '金属度过高应被worker修复');
  assert.ok(fixed.data instanceof Uint8Array);
});

test('4-服.10：非法 op 在 worker 内变成 reject，不崩服务', async () => {
  await assert.rejects(
    () => runGlbTask('bogus', sceneGlb()),
    (e) => e.code === 'INVALID_OP' && /未知 GLB 操作/.test(e.message),
  );
});
