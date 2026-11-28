/* GLB 容器最小解析（零依赖）——split-glb 与 fixglb 共用一份，避免两份 parseGlb 分叉。
 * 布局: magic(0-3) version(4-7) total(8-11) | chunk[len,type,data] ...
 * 返回 { json, bin, jsonLen, jsonOff }：
 *   json     = JSON chunk 解析结果
 *   bin      = BIN chunk（无则空 Buffer）
 *   jsonLen  = JSON chunk 原始字节长度（fixglb 回写时算 BIN 起点）
 *   jsonOff  = JSON chunk 的 data 起始偏移（fixglb 回写时定位原 BIN）
 */
'use strict';

function parseGlb(buf) {
  if (buf.length < 20 || buf.readUInt32LE(0) !== 0x46546c67) throw new Error('不是 GLB 文件');
  if (buf.readUInt32LE(4) !== 2) throw new Error('仅支持 glTF 2.0');
  let off = 12, json = null, bin = null, jsonLen = 0, jsonOff = 0;
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32LE(off);
    const type = buf.readUInt32LE(off + 4);
    const dataOff = off + 8;
    if (type === 0x4e4f534a) { json = JSON.parse(buf.slice(dataOff, dataOff + len).toString('utf8')); jsonLen = len; jsonOff = dataOff; }
    else if (type === 0x004e4942) bin = buf.slice(dataOff, dataOff + len);
    off += 8 + len;
  }
  if (!json) throw new Error('GLB 缺少 JSON chunk');
  return { json, bin: bin || Buffer.alloc(0), jsonLen, jsonOff };
}

module.exports = { parseGlb };
