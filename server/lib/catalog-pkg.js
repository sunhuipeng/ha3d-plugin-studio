/* 家具包（kind: "catalog"）打包 + 远程发布。
 *
 * 与插件包（plugin-pkg.js）并列但产物不同 —— 家具包交给 ha-3d-home 的家具包导入：
 *   item.json     清单：kind:"catalog" + id(项目 id) + items 数组（每个 glb 一条）
 *   <模型>.glb    各条目引用的模型，与 item.json 平铺（home 侧包内不分子目录）
 *
 * 发布走 home 的同一个远程安装接口 POST /api/plugins/install?id=<项目id>&version=<v>，
 * home 侧按包内清单 kind 分流：catalog → custom/models/<项目id>/。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const JSZip = require('jszip');
const { modelsDir, assertPublishTarget } = require('./config');
const { buildCatalogManifest, validateCatalog } = require('./catalog-schema');
const { loadProjectForPack } = require('./pkg-common');
const { resolveCatalogTypes } = require('./catalog-types');
const { postInstallZip, savePublishedVersion } = require('./remote-install');

/* 项目 → { manifest, buf, copied, warnings }
 * 模型只打被条目引用的那些（没引用的留在项目里，不进包）。 */
async function buildCatalogPackage(proj, opts) {
  const o = opts || {};
  const models = Array.isArray(proj.models) ? proj.models : listModels(proj.id);
  const warnings = validateCatalog(proj, models, o.types);
  const errs = warnings.filter((w) => w.level === 'error');
  if (errs.length) {
    throw Object.assign(new Error('配置有问题，无法导出: ' + errs.map((w) => w.msg).join('；')),
      { code: 'INVALID', warnings });
  }

  const manifest = buildCatalogManifest(proj, !!o.bump);
  const zip = new JSZip();
  zip.file('item.json', JSON.stringify(manifest, null, 2) + '\n');

  const copied = [];
  const seen = new Set();
  for (const it of manifest.items) {
    const file = String(it.model || '');
    if (!file || seen.has(file)) continue;
    const src = path.join(modelsDir(proj.id), file);
    if (!fs.existsSync(src)) continue;      // 校验已拦，这里只做兜底
    zip.file(file, fs.readFileSync(src));
    copied.push(file);
    seen.add(file);
  }
  const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  return { manifest, buf, copied, warnings };
}

/* 导出/发布共用前置：读项目 → 注入模型清单 → 打包 */
async function prepareCatalogExport(projectId, opts) {
  const o = opts || {};
  const proj = loadProjectForPack(projectId, 'catalog');
  /* 发布 / REST 导出此前不传 types → validateCatalog 回落 FALLBACK_TYPES，home 新增分类的
   * 家具包「能导出、不能发布」。这里统一兜底到 home 的真实枚举，与 studio_export_catalog 同口径。 */
  let types = o.types;
  if (!Array.isArray(types) || !types.length) {
    const r = await resolveCatalogTypes(1500);
    types = r.types.map((t) => t.type);
  }
  const { manifest, buf, copied, warnings } = await buildCatalogPackage(proj, { ...o, types });
  return { proj, manifest, buf, copied, warnings };
}

/* 发布到 ha-3d-home：POST {host}/api/plugins/install?id&version（带安装密钥）。
 * 上传 / 应答校验 / 版本落盘的共用段见 remote-install.js（与插件包发布一致）。 */
async function publishCatalog(projectId, bump) {
  const { proj, manifest, buf, copied } = await prepareCatalogExport(projectId, { bump: !!bump });
  const remote = assertPublishTarget();
  await postInstallZip(remote, manifest, buf);
  savePublishedVersion(projectId, proj, manifest);
  return { manifest, copied, remote };
}

module.exports = { prepareCatalogExport, publishCatalog };
