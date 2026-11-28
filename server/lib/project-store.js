/* 项目数据读写与目录列举（3-服.4：从 config.js 拆出的项目 CRUD 职责）。 */
'use strict';

const fs = require('fs');
const { normalizeCatalog } = require('./catalog-schema');
const { atomicWrite } = require('./fs-utils');
const {
  DATA_DIR, CONFIG_FILE, PROJECTS_DIR,
  ensureDir, projectDir, projectFile, modelsDir,
} = require('./paths');

/* 老项目兼容：门/窗原先的 kind:'opening' 已废除 → 统一成 kind:'device' + type 'door'/'window'
 * （home 侧同一口径：kind 有 device / background / catalog 三类，门窗靠 type 区分）。
 * 读盘时归一，REST / MCP / 导出 / 预览拿到的都是新口径；下次保存自然写回新值。
 * kind 在项目创建时确定、之后不可改（PUT 时由 projects.js 比对磁盘值拒绝变更）。 */
function normalizeProject(proj) {
  const p = proj && proj.plugin;
  if (p) {
    if (p.kind === 'opening' || !p.kind) p.kind = 'device';
  }
  /* 家具项目（catalog）：条目数组补齐默认值，缺失的 catalog 结构就地建出来 */
  if (p && p.kind === 'catalog') normalizeCatalog(proj);
  return proj;
}

const readProject = (id) => normalizeProject(JSON.parse(fs.readFileSync(projectFile(id), 'utf8')));
const writeProject = (id, proj) => {
  ensureDir(projectDir(id));
  proj.updatedAt = new Date().toISOString();
  atomicWrite(projectFile(id), JSON.stringify(proj, null, 2));
};

function getConfig() {
  try { return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')); }
  catch (e) { return {}; }
}
const saveConfig = (cfg) => { ensureDir(DATA_DIR); atomicWrite(CONFIG_FILE, JSON.stringify(cfg, null, 2)); };

function listModels(id) {
  /* safeRemove 的降级路径会把删不掉的文件改名成 .deleted-<ts>-<原名>，仍以 .glb 结尾；
   * 不过滤的话这些残留会被当成正常模型出现在清单/发布校验里。 */
  try {
    return fs.readdirSync(modelsDir(id))
      .filter((f) => f.toLowerCase().endsWith('.glb') && !f.startsWith('.deleted-'));
  } catch (e) { return []; }
}

/* 项目列表基础信息（REST GET /projects 与 MCP studio_list_projects 共用，按最近更新排序）。
 * 返回磁盘目录 id + 项目元信息；调用方在基础上补各自需要的字段（如 hasCustomJs / kind） */
function listProjectSummaries() {
  const items = [];
  for (const d of fs.readdirSync(PROJECTS_DIR)) {
    if (d.startsWith('.')) continue;
    try {
      const pr = readProject(d);
      items.push({
        id: pr.id,
        dirId: d,
        name: pr.name,
        updatedAt: pr.updatedAt || '',
        pluginId: (pr.plugin && pr.plugin.id) || '',
        kind: (pr.plugin && pr.plugin.kind) || '',
        type: (pr.plugin && pr.plugin.type) || '',
        /* 家具项目：卡片角标显示件数 */
        items: (pr.catalog && Array.isArray(pr.catalog.items)) ? pr.catalog.items.length : 0,
        models: listModels(d).length,
      });
    } catch (e) { /* 跳过损坏的项目目录 */ }
  }
  return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

module.exports = {
  readProject, writeProject, getConfig, saveConfig,
  listModels, listProjectSummaries,
};
