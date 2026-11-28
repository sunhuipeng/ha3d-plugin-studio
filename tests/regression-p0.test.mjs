/* 前两批 P0 修复的回归围栏：
 *   4-模.1 插件 update 双执行
 *   4-模.2 样式 shortId 撞键串味
 *   4-服.1 导出校验错误字段错位
 * 每条都直接驱动修复点，防止后续重构把修复回退掉。 */
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';

/* ---- 4-模.1：setEntity 必须只经 mock-ha.emit 触发一次 updateAll ---- */
let updateAllCalls = 0;
mock.module('../client/src/engine/plugin-engine.js', {
  namedExports: {
    createPluginEngine: () => ({ updateAll: () => { updateAllCalls += 1; } }),
  },
});
const { PluginPreview } = await import('../client/src/engine/plugin-preview.js');

test('4-模.1：setEntity 只触发一次 updateAll（构造订阅已覆盖，不再显式调用）', () => {
  const host = { setProtoProvider() {}, addTick() { return () => {}; } };
  const preview = new PluginPreview(host);
  updateAllCalls = 0;
  preview.setEntity('light.regression', 'on');
  assert.equal(updateAllCalls, 1);
});

/* ---- 4-模.2：完整 id 精确匹配，短 id 撞键不再串味 ---- */
const { applyProjectConfig } = await import('../client/src/engine/project-config.js');

test('4-模.2：a:single / b:single 各自拿到自己的 apply 与 options', () => {
  const def = {
    styles: [
      { id: 'a:single', name: 'A', apply: 'FUNC_A', options: [{ key: 'oa' }] },
      { id: 'b:single', name: 'B', apply: 'FUNC_B', options: [{ key: 'ob' }] },
    ],
    fields: [],
  };
  applyProjectConfig(def, {
    styles: [{ id: 'a:single', name: 'A' }, { id: 'b:single', name: 'B' }],
  });
  assert.deepEqual(def.styles.map((s) => s.apply), ['FUNC_A', 'FUNC_B']);
  assert.deepEqual(def.styles.map((s) => s.options.map((o) => o.key)), [['oa'], ['ob']]);
  assert.equal(def.styles[0].apply, def.styles[0].apply);   // 不因 restoreStyle 就地改写而互换
});

/* ---- 4-服.1：validate 产出 {level,msg}，错误文案不能退化成 JSON 块 ---- */
mock.module('../server/lib/config.js', {
  namedExports: {
    PROJECTS_DIR: '/tmp', safeId: (x) => x, modelsDir: () => '/tmp',
    readProject: () => ({ id: 'p', name: 'x', plugin: { kind: 'device' } }),
    listModels: () => [], assertPublishTarget: () => ({ host: '', key: '' }),
  },
});
mock.module('../server/lib/generator.js', {
  namedExports: {
    validate: () => [{ level: 'error', msg: '分类越界：sofa' }],
    buildAll: () => ({}),
  },
});
const { prepareExportZip } = await import('../server/lib/plugin-pkg.js');

test('4-服.1：导出闸门把 w.msg 拼进文案，而不是吐 {"level":"error","msg":...}', async () => {
  await assert.rejects(
    () => prepareExportZip('p'),
    (e) => {
      assert.equal(e.code, 'INVALID');
      assert.match(e.message, /分类越界：sofa/);
      assert.ok(!e.message.includes('"level"'));
      return true;
    },
  );
});
