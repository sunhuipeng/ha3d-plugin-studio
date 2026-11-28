/* P0-10：hash 路由纯函数 —— 写入幂等、合法 id 提取。 */
import test from 'node:test';
import assert from 'node:assert/strict';

let writes = 0;
globalThis.location = {
  _hash: '#/',
  get hash() { return this._hash; },
  set hash(v) { this._hash = v; writes += 1; },
};

const { syncHash, routeFromHash } = await import('../client/src/lib/route-core.js');

test('syncHash：有 id 写 #/project/<id>，无 id 写 #/，相同值不重写', () => {
  writes = 0;
  syncHash('abc');
  assert.equal(location.hash, '#/project/abc');
  assert.equal(writes, 1);
  syncHash('abc');
  assert.equal(writes, 1);
  syncHash(null);
  assert.equal(location.hash, '#/');
  assert.equal(writes, 2);
});

test('routeFromHash：合法 id 取出，启动页与非法字符返回 null', () => {
  location.hash = '#/project/abc_12';
  assert.equal(routeFromHash(), 'abc_12');
  location.hash = '#/';
  assert.equal(routeFromHash(), null);
  location.hash = '#/project/!bad';
  assert.equal(routeFromHash(), null);
  /* 当前正则无结尾锚点：合法前缀仍会被取出，记录该宽容行为防回归 */
  location.hash = '#/project/bad!id';
  assert.equal(routeFromHash(), 'bad');
  location.hash = '#/project/';
  assert.equal(routeFromHash(), null);
});
