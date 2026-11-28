/* 项目 zip 导入的业务实现（3-服.7：从 routes/projects.js 下沉）。
 * 路由只负责取请求体 / 映射 HTTP 状态；这里的错误带 status 供路由使用。 */
'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const JSZip = require('jszip');
const { safeId, PROJECTS_DIR } = require('./paths');
const { writeProject } = require('./project-store');

const badRequest = (message) => Object.assign(new Error(message), { status: 400 });

/* 新 id：与现有项目不冲突。备份里的 id 只在通过 safeId 校验时沿用（防穿越 / 非法目录名），
 * 否则重新生成 —— 旧写法把 null 直接喂给 path.join 会抛错 500 */
function pickTargetId(proposed) {
  let id = (typeof proposed === 'string' && safeId(proposed)) || '';
  if (!id || fs.existsSync(path.join(PROJECTS_DIR, id))) {
    id = 'p' + crypto.randomBytes(4).toString('hex');
    while (fs.existsSync(path.join(PROJECTS_DIR, id))) id = 'p' + crypto.randomBytes(4).toString('hex');
  }
  return id;
}

/* zip-slip 防护：统一折斜杠后按段校验，绝对路径与 .. / . 段（含空段）一律跳过不落盘 */
function safeEntry(name) {
  if (name === 'project.json' || name === 'backups' || name.startsWith('backups/') || name.endsWith('/')) return null;
  const norm = String(name).replace(/\\/g, '/');
  const parts = norm.split('/');
  if (norm.startsWith('/') || parts.some((s) => !s || s === '.' || s === '..')) return null;
  return parts;
}

async function importProjectZip(buf) {
  const zip = await JSZip.loadAsync(buf);
  const projFile = zip.file('project.json');
  if (!projFile) throw badRequest('zip 里没有 project.json（只认「导出项目」生成的备份包）');
  const proj = JSON.parse(await projFile.async('string'));
  if (!proj || typeof proj !== 'object' || Array.isArray(proj)) {
    throw badRequest('project.json 内容不是有效的项目对象');
  }

  const id = pickTargetId(proj.id);
  proj.id = id;
  if (proj.plugin && typeof proj.plugin === 'object') proj.plugin.id = id;
  proj.updatedAt = new Date().toISOString();
  writeProject(id, proj);

  /* 其余文件（preview.png / models/*）原样落盘 */
  for (const name of Object.keys(zip.files)) {
    const parts = safeEntry(name);
    if (!parts) continue;
    const dest = path.join(PROJECTS_DIR, id, ...parts);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, await zip.file(name).async('nodebuffer'));
  }
  return { id, name: proj.name, project: proj };
}

module.exports = { importProjectZip, pickTargetId, safeEntry };
