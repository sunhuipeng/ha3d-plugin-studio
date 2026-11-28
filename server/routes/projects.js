'use strict';
/* 域 3：项目 CRUD + 预览图。
 * 同 ha-3d-home 的拆域口径：本文件自带 Router，index.js 挂载。 */
const fs = require('fs');
const path = require('path');
const express = require('express');
const {
  safeRemove, projectIdGuard, PROJECTS_DIR,
  readProject, writeProject, listProjectSummaries,
} = require('../lib/config');
const { normalizeCatalog } = require('../lib/catalog-schema');
/* 新建 / 复制与 MCP 的 studio_create_project / studio_copy_project 共用同一份实现 */
const { createProject, copyProject } = require('../lib/project-ops');
/* zip 解析 / id 冲突 / zip-slip / 落盘全部在 lib/project-import.js，路由保持薄层 */
const { importProjectZip } = require('../lib/project-import');

module.exports = function projectRoutes() {
  const r = express.Router();

  /* :id 统一守卫（config.projectIdGuard）：底下 readProject / writeProject / safeRemove 都直接拼接 id，
   * 非法 id 会让 DELETE 的 safeRemove 落到 PROJECTS_DIR 本身（整库删除），必须拦在最前 */
  r.param('id', projectIdGuard);

  /* 项目列表：基础信息来自 config.listProjectSummaries（与 MCP studio_list_projects 同一份），
   * 这里补前端卡片要的字段（hasCustomJs 等） */
  r.get('/projects', (req, res) => {
    const items = listProjectSummaries().map((it) => {
      let hasCustomJs = false;
      try { hasCustomJs = String(readProject(it.id).customJs || '').trim() !== ''; } catch (e) { /* skip */ }
      return {
        id: it.id, name: it.name, updatedAt: it.updatedAt, models: it.models,
        pluginId: it.pluginId, hasCustomJs, kind: it.kind, type: it.type,
        /* 家具项目：卡片角标显示件数 */
        items: it.items || 0,
      };
    });
    res.json({ items });
  });

  /* 新建项目：kind 在创建时定死（device / background / catalog），之后不允许改
   * —— 两类项目的数据结构与编辑页完全不同，中途切换只会丢配置。
   * 实现见 lib/project-ops.js（MCP studio_create_project 走同一份）。 */
  r.post('/projects', (req, res) => {
    try {
      const proj = createProject({ name: req.body.name, kind: req.body.kind });
      res.json({ ok: true, project: proj });
    } catch (e) {
      res.status(400).json({ error: e.message });
    }
  });

  /* 导入项目：zip 解析 / 校验 / id 冲突 / zip-slip 防护 / 落盘见 lib/project-import.js */
  r.post('/projects/import', express.raw({ type: () => true, limit: '256mb' }), async (req, res) => {
    try {
      const out = await importProjectZip(req.body);
      res.json({ ok: true, id: out.id, name: out.name });
    } catch (e) {
      res.status(e.status || 500).json({ error: e.status ? e.message : '导入失败: ' + e.message });
    }
  });

  r.get('/projects/:id', (req, res) => {
    try { res.json(readProject(req.params.id)); }
    catch (e) { res.status(404).json({ error: 'project not found' }); }
  });

  /* 保存项目：kind 一律以磁盘为准（创建后不可改），变更请求直接 409。
   * 家具项目（catalog）落盘前归一 items（补默认值）。 */
  r.put('/projects/:id', (req, res) => {
    const proj = req.body.project || req.body;
    if (!proj || proj.id !== req.params.id) return res.status(400).json({ error: 'project id mismatch' });

    let prev = null;
    try { prev = readProject(req.params.id); } catch (e) { /* 不存在就当作首次写入 */ }
    if (prev && prev.plugin && proj.plugin) {
      const kPrev = String(prev.plugin.kind || '');
      const kNext = String(proj.plugin.kind || '') || kPrev;
      if (kPrev && kNext !== kPrev) {
        return res.status(409).json({
          error: `项目类型（kind）创建后不可更改：当前是 ${kPrev}，不能改成 ${kNext}`,
        });
      }
      if (kPrev) proj.plugin.kind = kPrev;
    }
    if (proj.plugin && proj.plugin.kind === 'catalog') normalizeCatalog(proj);

    writeProject(req.params.id, proj);
    res.json({ ok: true });
  });

  r.delete('/projects/:id', (req, res) => {
    /* :id 已过 param 守卫（safeId）；旧写法 safeId() || '' 会让非法 id 落到 PROJECTS_DIR 本身 */
    const ret = safeRemove(path.join(PROJECTS_DIR, req.params.id));
    if (!ret.ok) return res.status(500).json({ error: '删除失败: ' + ret.error });
    res.json({ ok: true });
  });

  /* 复制项目（含 models/ 文件）；实现见 lib/project-ops.js，与 MCP studio_copy_project 共用 */
  r.post('/projects/:id/copy', (req, res) => {
    try {
      const copy = copyProject({ sourceId: req.params.id, name: req.body.name });
      res.json({ ok: true, project: copy });
    } catch (e) {
      const missing = /ENOENT|no such file|not found/i.test(e.message);
      res.status(missing ? 404 : 400).json({ error: missing ? 'project not found' : e.message });
    }
  });

  /* ---- 项目预览图（启动页卡片用） ----
   * 编辑页每次渲染成功后把快照存到 data/projects/<id>/preview.png（代码为空/报错时存
   * 白底+网格的占位图），启动页直接 <img> 读，不做任何现场 3D 渲染。 */
  r.get('/projects/:id/preview.png', (req, res) => {
    const p = path.join(PROJECTS_DIR, req.params.id, 'preview.png');
    if (!fs.existsSync(p)) return res.status(404).json({ error: 'no preview' });
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'no-cache');   // 配合 ?t=updatedAt 协商
    res.sendFile(p);
  });

  r.put('/projects/:id/preview.png', express.raw({ type: () => true, limit: '16mb' }), (req, res) => {
    const dir = path.join(PROJECTS_DIR, req.params.id);
    if (!fs.existsSync(dir)) return res.status(404).json({ error: 'project not found' });
    if (!req.body || !req.body.length) return res.status(400).json({ error: '空文件' });
    fs.writeFileSync(path.join(dir, 'preview.png'), req.body);
    res.json({ ok: true });
  });

  return r;
};
