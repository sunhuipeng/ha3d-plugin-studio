/* 兼容门面（3-服.4）：原单文件混 8 类职责，现已按职责拆成
 *   paths.js        路径常量 / 环境解析 / id 守卫
 *   fs-utils.js     原子写 / 删除降级
 *   project-store.js 项目 CRUD / 目录列举 / 全局配置
 *   remote.js       远程发布目标校验
 * 本文件只做 re-export，保持所有既有 require('./lib/config') 调用方零改动。
 * 新代码请按职责直接引用对应模块。 */
'use strict';

const paths = require('./paths');
const fsUtils = require('./fs-utils');
const store = require('./project-store');
const remote = require('./remote');

module.exports = {
  ROOT: paths.ROOT,
  PORT: paths.PORT,
  CLIENT_DIST: paths.CLIENT_DIST,
  DATA_DIR: paths.DATA_DIR,
  PROJECTS_DIR: paths.PROJECTS_DIR,
  CONFIG_FILE: paths.CONFIG_FILE,
  safeId: paths.safeId,
  safeFile: paths.safeFile,
  projectIdGuard: paths.projectIdGuard,
  ensureDir: paths.ensureDir,
  projectDir: paths.projectDir,
  projectFile: paths.projectFile,
  modelsDir: paths.modelsDir,
  atomicWrite: fsUtils.atomicWrite,
  safeRemove: fsUtils.safeRemove,
  readProject: store.readProject,
  writeProject: store.writeProject,
  getConfig: store.getConfig,
  saveConfig: store.saveConfig,
  listModels: store.listModels,
  listProjectSummaries: store.listProjectSummaries,
  remoteTarget: remote.remoteTarget,
  assertPublishTarget: remote.assertPublishTarget,
};
