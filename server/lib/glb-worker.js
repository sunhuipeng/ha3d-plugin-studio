/* GLB 重处理专用 worker：逐顶点循环 / 材质改写都在这里跑，不占主进程事件循环。
 * 协议：主线程 postMessage({ id, op, buf, params })，回 { id, ok, result|error|code }。
 * 纯计算，不碰文件读写（文件由主线程异步读入 / 写出）。 */
'use strict';

const { parentPort } = require('worker_threads');
const { splitGlb, splitGlbOne } = require('./split-glb');
const { fixGlbMaterials } = require('./fixglb');

/* 结构化克隆跨 realm 后 Buffer 可能退化成 Uint8Array，统一还原成 Buffer（零拷贝视图） */
const asBuffer = (v) => Buffer.isBuffer(v) ? v
  : Buffer.from(v && v.buffer ? v.buffer : v, v && v.byteOffset || 0, v && v.byteLength || undefined);

if (parentPort) {
  parentPort.on('message', ({ id, op, buf, params = {} }) => {
    try {
      const data = asBuffer(buf);
      let result;
      if (op === 'split') result = splitGlb(data, params.base);
      else if (op === 'splitOne') result = splitGlbOne(data, params.base, params.node);
      else if (op === 'fix') result = fixGlbMaterials(data);
      else throw Object.assign(new Error('未知 GLB 操作: ' + op), { code: 'INVALID_OP' });
      parentPort.postMessage({ id, ok: true, result });
    } catch (e) {
      parentPort.postMessage({ id, ok: false, error: e.message, code: e.code });
    }
  });
}
