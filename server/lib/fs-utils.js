/* 原子写 + 删除降级（3-服.4：从 config.js 拆出的文件操作职责）。 */
'use strict';

const fs = require('fs');
const path = require('path');

/* 原子落盘：先写临时文件再 rename。直接 writeFileSync 的话，并发读方（REST GET / MCP / 导出）
 * 可能读到写了一半的 JSON（readProject 直接 JSON.parse 抛错），rename 保证读方要么看到旧全量、
 * 要么看到新全量。多写方（REST PUT / MCP studio_sync_config / 导入）之间的覆盖顺序仍靠
 * 上层语义保证，这里只消灭「半截文件」这一类。 */
const atomicWrite = (file, data) => {
  const tmp = file + '.tmp-' + process.pid + '-' + Date.now();
  try {
    fs.writeFileSync(tmp, data);
    fs.renameSync(tmp, file);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch (e2) { /* ignore */ }
    throw e;
  }
};

/* 删除: 优先 rmSync；部分环境（如 WorkBuddy 沙箱）拦截 rm，降级 rename 到 .deleted-* 隐藏目录。
 * 项目删除与模型文件删除共用（projects.js / models.js 与 MCP 工具口径保持一致） */
function safeRemove(targetPath) {
  try {
    fs.rmSync(targetPath, { recursive: true, force: true });
    return { ok: true };
  } catch (e) {
    try {
      const parent = path.dirname(targetPath);
      const hidden = path.join(parent, '.deleted-' + Date.now() + '-' + path.basename(targetPath));
      fs.renameSync(targetPath, hidden);
      return { ok: true, degraded: true };
    } catch (e2) {
      return { ok: false, error: e2.message };
    }
  }
}

module.exports = { atomicWrite, safeRemove };
