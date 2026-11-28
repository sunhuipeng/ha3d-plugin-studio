/* 打包前置的共用段（2-服.3）：plugin-pkg 与 catalog-pkg 都是
 *   「读项目 → 注入 models → kind 守卫」→ 各自校验 → 各自打包 → 远程发布。
 * 前面这段逐字同构，抽到这里统一；校验与打包保持各自实现（入参签名不同）。 */
'use strict';

const { readProject, listModels } = require('./config');

/* 读项目 + 注入 models + kind 守卫。expectedKind='catalog' 表示只接家具项目，
 * null 表示只接插件项目（catalog 走家具包）。失败抛带 code 的 Error，调用方转各自错误形态。 */
function loadProjectForPack(projectId, expectedKind) {
  let proj;
  try { proj = readProject(projectId); }
  catch (e) { throw Object.assign(new Error('project not found'), { code: 'NOT_FOUND' }); }
  /* 运行时注入 models：校验的模型检查与打包都要用，不写回文件 */
  proj.models = listModels(projectId);
  const kind = proj.plugin && proj.plugin.kind;
  if (expectedKind === 'catalog' && kind !== 'catalog') {
    throw Object.assign(new Error('这个项目不是家具项目（kind 不是 catalog）'), { code: 'INVALID' });
  }
  if (expectedKind == null && kind === 'catalog') {
    throw Object.assign(new Error('这是家具项目（catalog），不能导出/发布成插件包；请用「导出家具包」'),
      { code: 'INVALID', warnings: [] });
  }
  return proj;
}

module.exports = { loadProjectForPack };
