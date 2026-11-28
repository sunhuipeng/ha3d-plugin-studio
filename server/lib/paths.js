/* 路径常量 + id 守卫（3-服.4：从 config.js 拆出的第一职责）。
 * 所有磁盘路径只在这里算一次，其它模块不得自行拼 DATA_DIR。 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');   // server/lib/ → 仓库根（文件挪进 lib/ 后多退一级）
/* 端口与数据目录支持环境变量覆盖（Docker 部署用，对齐 ha-3d-home 的约定）：
 *   PORT                  监听端口，默认 8098
 *   HA3D_STUDIO_DATA_DIR  数据目录（projects/ + config.json），默认 <项目根>/data；容器里指向挂载卷 /data */
const PORT = Number(process.env.PORT) || 8098;
const CLIENT_DIST = path.join(ROOT, 'client', 'dist');
const DATA_DIR = process.env.HA3D_STUDIO_DATA_DIR
  ? path.resolve(process.env.HA3D_STUDIO_DATA_DIR)
  : path.join(ROOT, 'data');
const PROJECTS_DIR = path.join(DATA_DIR, 'projects');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');

const safeId = (s) => (/^[a-z][a-z0-9_]{1,39}$/.test(String(s || '')) ? s : null);
/* Express r.param('id', ...) 守卫：projects/models/publish 三条 Router 同款（2-服.5）。
 * 下游 readProject / writeProject / modelsDir 都直接拼接 id，不过 safeId 会目录穿越。 */
function projectIdGuard(req, res, next, id) {
  const sid = safeId(id);
  if (!sid) return res.status(400).json({ error: 'project id invalid' });
  req.params.id = sid;
  next();
}
const safeFile = (s) => {
  const base = path.basename(String(s || ''));
  return /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(base) ? base : null;
};
const ensureDir = (dir) => fs.mkdirSync(dir, { recursive: true });

const projectDir = (id) => path.join(PROJECTS_DIR, id);
const projectFile = (id) => path.join(projectDir(id), 'project.json');
const modelsDir = (id) => path.join(projectDir(id), 'models');

module.exports = {
  ROOT, PORT, CLIENT_DIST, DATA_DIR, PROJECTS_DIR, CONFIG_FILE,
  safeId, safeFile, projectIdGuard, ensureDir,
  projectDir, projectFile, modelsDir,
};
