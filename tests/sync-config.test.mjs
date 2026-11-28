/* 3-服.3：studio_sync_config 落盘归服务端，前端离线也能写入。 */
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';

const writes = [];
const notifies = [];
let callImpl = async () => ({});

mock.module('../server/lib/config.js', {
  namedExports: {
    readProject: () => ({
      id: 'proj', name: 'P', customJs: 'code',
      plugin: { kind: 'device', id: 'p' },
      styles: [{ id: 'old', options: [] }], fields: [{ key: 'old' }],
    }),
    writeProject: (id, proj) => { writes.push({ id, proj: structuredClone(proj) }); proj.updatedAt = '2026-11-28T00:00:00.000Z'; },
    modelsDir: () => '/tmp', safeId: (x) => x, listModels: () => [],
    assertPublishTarget: () => ({ host: '', key: '' }),
  },
});
mock.module('../server/lib/ws-hub.js', {
  namedExports: {
    call: (...args) => callImpl(...args),
    notify: (...args) => notifies.push(args),
    broadcast: () => 0,
    listFrontends: () => [],
  },
});

const { register } = await import('../server/mcp/tools-config.js');
const handlers = {};
register({ tool: (name, desc, schema, handler) => { handlers[name] = handler; } });

async function sync(overrides = {}) {
  const r = await handlers.studio_sync_config({ projectId: 'proj', ...overrides });
  const text = r.content[0].text;
  let body;
  try { body = JSON.parse(text); } catch (e) { body = { text }; }
  return Object.assign(body, { isError: !!r.isError });
}

function reset() {
  writes.length = 0; notifies.length = 0;
  callImpl = async () => ({ render: { ok: true }, runtime: { styles: [], fields: [] } });
}

test('3-服.3：服务端先 writeProject + notify，前端只回渲染信息', async () => {
  reset();
  const out = await sync({ styles: [{ id: 's1', name: 'S1', options: [{ key: 'o1', type: 'range' }] }] });
  assert.equal(writes.length, 1);
  assert.equal(writes[0].id, 'proj');
  assert.deepEqual(writes[0].proj.styles.map((s) => s.id), ['s1']);
  assert.equal(writes[0].proj.customJs, 'code', 'merge 不能丢掉磁盘上的其它字段');
  assert.equal(notifies.length, 1);
  assert.equal(notifies[0][1].what, 'config');
  assert.equal(out.ok, true);
  assert.deepEqual(out.diff.addedStyles, ['s1']);
  assert.ok(out.diff.removedStyles.includes('old'));
});

test('3-服.3：前端离线 hub.call 失败仍算写入成功，hint 明确指出', async () => {
  reset();
  callImpl = async () => { throw Object.assign(new Error('没有前端'), { code: 'NO_FRONTEND' }); };
  const out = await sync({ fields: [{ key: 'f1', valueType: 'text' }] });
  assert.equal(writes.length, 1, '前端不在线也必须落盘');
  assert.equal(out.ok, true);
  assert.match(out.hint, /前端未参与本轮渲染（配置已落盘）/);
  assert.equal(out.render.ok, false);
  assert.deepEqual(out.fields.map((f) => f.key), ['f1']);
});

test('3-服.3：重复 id / 空清单在服务端就挡住，不产生写入', async () => {
  reset();
  const out = await sync({ styles: [{ id: 'dup' }, { id: 'dup' }] });
  assert.equal(out.isError, true);
  assert.match(out.text, /样式 id 重复/);
  assert.equal(writes.length, 0);
  const r = await handlers.studio_sync_config({ projectId: 'proj', styles: [] });
  assert.equal(r.isError, true);
});
