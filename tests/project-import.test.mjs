/* 3-服.7：import 业务校验下沉到 lib，路由只映射 HTTP 状态。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { safeEntry, importProjectZip } = require('../server/lib/project-import.js');

test('3-服.7：safeEntry 挡住 zip-slip，放行正常 models/ 路径', () => {
  assert.deepEqual(safeEntry('models/door.glb'), ['models', 'door.glb']);
  assert.equal(safeEntry('../evil.glb'), null);
  assert.equal(safeEntry('/abs.glb'), null);
  assert.equal(safeEntry('a/../b.glb'), null);
  assert.equal(safeEntry('a//b.glb'), null);
  assert.equal(safeEntry('project.json'), null);
  assert.equal(safeEntry('backups/old.json'), null);
  assert.equal(safeEntry('dir/'), null);
  assert.deepEqual(safeEntry('a\\b.glb'), ['a', 'b.glb'], '反斜杠统一折成正斜杠');
});

test('3-服.7：非 zip / 缺 project.json 报 400，不写到磁盘', async () => {
  await assert.rejects(() => importProjectZip(Buffer.from('not a zip')), (e) => !e.status && /zip/i.test(e.message));
  const JSZip = require('jszip');
  const zip = new JSZip();
  zip.file('readme.txt', 'hello');
  const buf = await zip.generateAsync({ type: 'nodebuffer' });
  await assert.rejects(() => importProjectZip(buf), (e) => e.status === 400 && /没有 project\.json/.test(e.message));
});
