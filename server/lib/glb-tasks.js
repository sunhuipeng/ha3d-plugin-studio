/* GLB 重处理调度：懒启动一个长驻 worker，任务串行排队，主线程只做异步文件 I/O。
 * 之前 routes/models.js 与 tools-models.js 同步 readFileSync + 逐顶点循环，
 * 十万顶点级会把整个服务（含 ws 心跳 / MCP 应答）卡住秒级。 */
'use strict';

const path = require('path');
const { Worker } = require('worker_threads');

let worker = null;
let seq = 0;
const pending = new Map();

function failAll(err) {
  for (const [id, p] of pending) {
    pending.delete(id);
    clearTimeout(p.timer);
    p.reject(err);
  }
}

function ensureWorker() {
  if (worker) return worker;
  worker = new Worker(path.join(__dirname, 'glb-worker.js'));
  worker.on('message', (msg) => {
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    clearTimeout(p.timer);
    if (msg.ok) p.resolve(msg.result);
    else p.reject(Object.assign(new Error(msg.error), { code: msg.code }));
  });
  worker.on('error', (e) => {
    failAll(e);
    worker = null;
  });
  worker.on('exit', (code) => {
    if (code !== 0) failAll(Object.assign(new Error('GLB worker 异常退出（' + code + '）'), { code: 'WORKER_EXIT' }));
    worker = null;
  });
  /* 必须在 message 监听挂好之后 unref：挂监听会重新 ref MessagePort，
   * 否则长驻 worker 会把跑完测试的 Node 进程吊住。服务端有 HTTP server 保活，不受影响。 */
  worker.unref();
  return worker;
}

/* op: 'split' | 'splitOne' | 'fix'；buf 会被结构化克隆给 worker，主线程原 buffer 不受影响 */
function runGlbTask(op, buf, params = {}, timeoutMs = 120000) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(Object.assign(new Error(`GLB 处理超时（${timeoutMs}ms）`), { code: 'GLB_TIMEOUT' }));
      if (worker) { try { worker.terminate(); } catch (e) { /* ignore */ } worker = null; }
    }, timeoutMs);
    pending.set(id, { resolve, reject, timer });
    try {
      ensureWorker().postMessage({ id, op, buf, params });
    } catch (e) {
      pending.delete(id);
      clearTimeout(timer);
      reject(e);
    }
  });
}

module.exports = { runGlbTask };
