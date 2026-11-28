/* 3-服.4：config.js 只做兼容门面，职责文件各自可用且导出面不缺。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const config = require('../server/lib/config.js');
const paths = require('../server/lib/paths.js');
const fsUtils = require('../server/lib/fs-utils.js');
const store = require('../server/lib/project-store.js');
const remote = require('../server/lib/remote.js');

test('3-服.4：门面导出与拆分模块逐项一致', () => {
  assert.equal(config.PORT, paths.PORT);
  assert.equal(config.CLIENT_DIST, paths.CLIENT_DIST);
  assert.equal(config.PROJECTS_DIR, paths.PROJECTS_DIR);
  assert.equal(config.safeId, paths.safeId);
  assert.equal(config.projectIdGuard, paths.projectIdGuard);
  assert.equal(config.modelsDir, paths.modelsDir);
  assert.equal(config.atomicWrite, fsUtils.atomicWrite);
  assert.equal(config.safeRemove, fsUtils.safeRemove);
  assert.equal(config.readProject, store.readProject);
  assert.equal(config.writeProject, store.writeProject);
  assert.equal(config.listProjectSummaries, store.listProjectSummaries);
  assert.equal(config.remoteTarget, remote.remoteTarget);
  assert.equal(config.assertPublishTarget, remote.assertPublishTarget);
});

test('3-服.4：路径守卫口径不变', () => {
  assert.equal(paths.safeId('abc_12'), 'abc_12');
  assert.equal(paths.safeId('../bad'), null);
  assert.equal(paths.safeFile('a.glb'), 'a.glb');
  assert.equal(paths.safeFile('../a.glb'), 'a.glb', 'safeFile 先 basename，目录部分被丢弃');
});
