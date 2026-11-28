/* 3-服.1 / 4-服.12：ws-hub 状态收口 + tool_result 只认原连接。 */
import test from 'node:test';
import assert from 'node:assert/strict';

const hubModule = await import('../server/lib/ws-hub.js');
const mcpSessions = await import('../server/lib/mcp-sessions.js');

function fakeClient(hub, { clientId, pageId, projectId = 'proj' }) {
  const sent = [];
  const ws = {
    readyState: 1,
    send(s) { sent.push(JSON.parse(s)); return true; },
    close() { this.readyState = 3; },
  };
  const info = {
    clientId, pageId, ws, projectId, projectName: 'P',
    connectedAt: 1, lastSeen: 1, visible: true, focused: true,
  };
  hub._internals.clients.set(ws, info);
  return { ws, info, sent };
}

test('ws-hub：会话数来自共享注册表，不再有 setMcpSessions 反向注入', () => {
  assert.equal(typeof hubModule.setMcpSessions, 'undefined');
  let n = mcpSessions.add('s1', { openedAt: 1 });
  assert.equal(n, 1);
  assert.equal(mcpSessions.count(), 1);
  n = mcpSessions.remove('s1');
  assert.equal(n, 0);
  assert.equal(mcpSessions.get('s1'), undefined);
});

test('ws-hub：多个 createHub 实例状态隔离', () => {
  const a = hubModule.createHub();
  const b = hubModule.createHub();
  fakeClient(a, { clientId: 'fa', pageId: 'pa' });
  assert.equal(a.listFrontends().length, 1);
  assert.equal(b.listFrontends().length, 0);
});

test('ws-hub：tool_result 只认原连接，伪造 id 不能串台', async () => {
  const hub = hubModule.createHub();
  const owner = fakeClient(hub, { clientId: 'f1', pageId: 'p1' });
  const other = fakeClient(hub, { clientId: 'f2', pageId: 'p2' });

  const promise = hub.call('proj', 'test_tool', { a: 1 }, 1000);
  const cmd = owner.sent.find((m) => m.type === 'tool');
  assert.ok(cmd, '指令应发到挑中的前端');
  assert.equal(cmd.name, 'test_tool');

  /* 另一个页面拿到同一个 id 回传：必须被忽略，pending 不被清空 */
  hub._internals.onMessage(other.info, Buffer.from(JSON.stringify({
    type: 'tool_result', id: cmd.id, ok: true, result: '串台',
  })));
  assert.equal(hub._internals.pending.size, 1);

  hub._internals.onMessage(owner.info, Buffer.from(JSON.stringify({
    type: 'tool_result', id: cmd.id, ok: true, result: '正确',
  })));
  assert.equal(await promise, '正确');
  assert.equal(hub._internals.pending.size, 0);
});

test('ws-hub：前端断开时未完成请求统一 FRONTEND_GONE，pending 清空', async () => {
  const hub = hubModule.createHub();
  const owner = fakeClient(hub, { clientId: 'f1', pageId: 'p1' });
  const promise = hub.call('proj', 'slow_tool', {}, 1000);

  assert.equal(hub._internals.settle('not-exist', false, 'x', 'Y'), false); // 未知 id 静默
  hub._internals.drop(owner.info, 'test');

  await assert.rejects(promise, (e) => e.code === 'FRONTEND_GONE');
  assert.equal(hub._internals.pending.size, 0);
});

test('ws-hub：notify / broadcast 只发给 readyState=1 的连接', () => {
  const hub = hubModule.createHub();
  const a = fakeClient(hub, { clientId: 'f1', pageId: 'p1' });
  const b = fakeClient(hub, { clientId: 'f2', pageId: 'p2', projectId: 'other' });
  b.ws.readyState = 3;
  assert.equal(hub.notify('proj', { type: 'refresh' }), 1);
  assert.equal(hub.broadcast({ type: 'mcp', event: 'idle' }), 1);
  assert.equal(a.sent.length, 2);
  assert.equal(b.sent.length, 0);
});
