/* P0-9：配置锁拦截 —— 只碰 UI store 的三个字段，用模块 mock 注入假 store。 */
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';

const toasts = [];
const fakeUi = {
  isLocked: false,
  lockByText: 'AI',
  showToast: (msg, err) => toasts.push([msg, err]),
};
mock.module('../client/src/stores/ui.js', {
  namedExports: { useUiStore: () => fakeUi },
});

const { denyWhenLocked } = await import('../client/src/lib/guards.js');

test('未锁时直接放行，不弹提示', () => {
  fakeUi.isLocked = false;
  assert.equal(denyWhenLocked(), false);
  assert.equal(toasts.length, 0);
});

test('已锁时拦截且 2.5 秒内只提示一次', () => {
  fakeUi.isLocked = true;
  assert.equal(denyWhenLocked(), true);
  assert.equal(denyWhenLocked(), true);
  assert.equal(toasts.length, 1);
  assert.match(toasts[0][0], /配置已锁定（AI正在改）/);
  assert.equal(toasts[0][1], true);
});
