/* 配置锁域工具：lock_config / unlock_config / get_lock
 *
 * 锁是**纯前端状态**（只在编辑页内存里，见 client/src/stores/index.js → ui.js 的 applyLock）：
 *   锁定后 → 编辑页左侧所有浮层（属性 / 字段 / 样式 / 部件 / 提示词 / 代码）
 *   里的输入控件变只读，用户只能看不能改；预览区、拖拽、渲染都照常可用。
 *   刷新 / 重开页面 = 自动解锁，不存在锁死解不开的情况。
 * 服务端只做中继，不存状态、不做写入拦截 —— 所以这三个工具必须编辑页开着才能用。
 *
 * ⚠ hub.call 按「焦点 / 可见 / 最新」只选**一个**页面发指令，但 MCP 的 activity/idle
 * 横条是 hub.broadcast 给**所有**页面的。多标签页时会出现「横条说已解锁，用户眼前
 * 这页却仍只读」。所以 lock/unlock 在单播拿到结果后，再给同项目所有页面补一条幂等
 * 指令；前端 ws-client.js 另有 idle 兜底，覆盖未重启的旧服务端进程。
 */
'use strict';

const { z } = require('zod');
const hub = require('../lib/ws-hub');
const H = require('./helpers');

const lockOut = (pid, st) => ({
  ok: true,
  projectId: pid,
  locked: !!st.locked,
  by: st.by || '',
  at: st.at || 0,
  note: st.note || '',
  readOnlyForUser: !!st.locked,
});

/* 给同项目所有页面补发一次幂等的 lock 指令（tool 消息所有版本前端都认识）。
 * id 用 'lock-sync-' 前缀：服务端 pending 里没有对应项，多余的 tool_result 会被忽略，
 * 不会和 hub.call 正在等待的那个请求串味。返回送达的连接数。 */
function syncAll(pid, args) {
  return hub.notify(pid, {
    type: 'tool',
    id: 'lock-sync-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8),
    name: 'lock',
    args,
  });
}

function register(server) {
  server.tool(
    'studio_lock_config',
    '锁定用户编辑页的左侧配置面板（纯前端只读）：锁定后属性 / 字段 / 样式 / 部件 / 代码面板里的'
    + '输入控件变只读，用户只能看不能改，避免你批量改配置时和用户手改互相覆盖。'
    + '不影响你自己的写入工具，也不影响预览区操作；用户刷新页面即自动解锁。'
    + '需要编辑页当前处于打开状态。',
    {
      projectId: z.string().optional().describe('项目 id；省略时自动使用唯一已打开的项目'),
      note: z.string().optional().describe('锁备注（显示在编辑页只读提示条里，如「正在批量重构样式参数」）'),
    },
    async ({ projectId, note } = {}) => {
      try {
        const pid = H.requirePid(projectId);
        const args = { locked: true, note: note || '' };
        const st = await hub.call(pid, 'lock', args, 20000);
        const syncedFrontends = syncAll(pid, args);
        return H.text({
          ...lockOut(pid, st),
          syncedFrontends,
          message: '已锁定：左侧面板转为只读（刷新页面会自动解锁），并已同步到同项目所有打开的页面；你现在可以放心改配置 / 代码。',
        });
      } catch (e) { return H.fail(e.message); }
    },
  );

  server.tool(
    'studio_unlock_config',
    '解除用户编辑页左侧配置面板的只读状态（锁是纯前端状态，只有页面开着才能解）。'
    + '你批量改完配置 / 代码后调它，把编辑权交还用户。',
    {
      projectId: z.string().optional().describe('项目 id；省略时自动使用唯一已打开的项目'),
      note: z.string().optional().describe('解锁备注'),
    },
    async ({ projectId, note } = {}) => {
      try {
        const pid = H.requirePid(projectId);
        const args = { locked: false, note: note || '' };
        const st = await hub.call(pid, 'lock', args, 20000);
        const syncedFrontends = syncAll(pid, args);
        return H.text({
          ...lockOut(pid, st),
          syncedFrontends,
          message: '已解锁：左侧面板恢复可编辑，并已同步到同项目所有打开的页面。',
        });
      } catch (e) { return H.fail(e.message); }
    },
  );

  server.tool(
    'studio_get_lock',
    '查用户编辑页当前的配置锁状态：locked（是否只读）、by（谁锁的：mcp = AI / user = 用户）、note（备注）。'
    + '锁只是前端只读开关，不拦 AI 写入；不确定用户是不是正在手改时可以先看一眼',
    {
      projectId: z.string().optional().describe('项目 id；省略时自动使用唯一已打开的项目'),
    },
    async ({ projectId } = {}) => {
      try {
        const pid = H.requirePid(projectId);
        const st = await hub.call(pid, 'lock', {}, 20000);
        const frontends = hub.listFrontends().filter((f) => f.alive && f.projectId === pid).length;
        return H.text({
          ...lockOut(pid, st),
          frontends,
          hint: (st.locked
            ? '用户面板当前只读（' + (st.by === 'mcp' ? 'AI 锁的' : '用户自己锁的') + '），刷新页面会自动解锁'
            : '未锁定：用户可以直接手改左侧面板')
            + (frontends > 1
              ? `；当前有 ${frontends} 个页面打开该项目，lock/unlock 会同步到全部页面，本结果取自被选中的那一页`
              : ''),
        });
      } catch (e) { return H.fail(e.message); }
    },
  );
}

module.exports = { register };
