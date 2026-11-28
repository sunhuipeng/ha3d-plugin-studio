/* GLB 测试夹具：手工拼最小 glTF 2.0 二进制，零依赖。
 * split-glb / fixglb 都只读写标准 GLB 容器，不需要 three 或真实模型文件。 */
import { Buffer } from 'node:buffer';

export function packGlb(json, bin = Buffer.alloc(0)) {
  let jsonBuf = Buffer.from(JSON.stringify(json), 'utf8');
  while (jsonBuf.length % 4) jsonBuf = Buffer.concat([jsonBuf, Buffer.from(' ')]);
  let binBuf = Buffer.from(bin);
  while (binBuf.length % 4) binBuf = Buffer.concat([binBuf, Buffer.alloc(1)]);
  const total = 12 + 8 + jsonBuf.length + 8 + binBuf.length;
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0);   // 'glTF'
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(total, 8);
  const jh = Buffer.alloc(8);
  jh.writeUInt32LE(jsonBuf.length, 0);
  jh.writeUInt32LE(0x4e4f534a, 4);     // 'JSON'
  const bh = Buffer.alloc(8);
  bh.writeUInt32LE(binBuf.length, 0);
  bh.writeUInt32LE(0x004e4942, 4);     // 'BIN\0'
  return Buffer.concat([head, jh, jsonBuf, bh, binBuf]);
}

export function unpackGlb(buf) {
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('不是 GLB');
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8').trim());
  const bin = buf.slice(20 + jsonLen);
  return { json, bin, jsonLen };
}

const POSITIONS = [0, 0, 0, 1, 0, 0, 0, 1, 0];
const NORMALS = [0, 0, 1, 0, 0, 1, 0, 0, 1];

/** 两个顶层网格节点（可加一个空节点），共用一个三角面 primitive。
 *  indexType: 5121=uint8 / 5123=uint16 / 5125=uint32 / 5126=float。 */
export function sceneGlb({ withEmpty = false, indexType = 5123, names = ['door_left', 'door_right'] } = {}) {
  const pos = Buffer.from(Float32Array.from(POSITIONS).buffer);
  const nrm = Buffer.from(Float32Array.from(NORMALS).buffer);
  let idx;
  if (indexType === 5125) idx = Buffer.from(Uint32Array.from([0, 1, 2]).buffer);
  else if (indexType === 5126) idx = Buffer.from(Float32Array.from([0, 1, 2]).buffer);
  else if (indexType === 5121) idx = Buffer.from(Uint8Array.from([0, 1, 2]));
  else idx = Buffer.from(Uint16Array.from([0, 1, 2]).buffer);
  const bin = Buffer.concat([pos, nrm, idx]);

  const json = {
    asset: { version: '2.0', generator: 'tests' },
    scene: 0,
    scenes: [{ nodes: [0, 1, ...(withEmpty ? [2] : [])] }],
    nodes: [
      { name: names[0], mesh: 0, translation: [1, 0, 0] },
      { name: names[1], mesh: 0, translation: [-1, 0, 0] },
      ...(withEmpty ? [{ name: 'empty_group' }] : []),
    ],
    meshes: [{
      primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, indices: 2, material: 0, mode: 4 }],
    }],
    materials: [{
      name: 'mat_a',
      pbrMetallicRoughness: { baseColorFactor: [0.8, 0.8, 0.8, 1], metallicFactor: 0.9, roughnessFactor: 0.2 },
    }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [1, 1, 0] },
      { bufferView: 1, componentType: 5126, count: 3, type: 'VEC3' },
      { bufferView: 2, componentType: indexType, count: 3, type: 'SCALAR' },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: pos.length, target: 34962 },
      { buffer: 0, byteOffset: pos.length, byteLength: nrm.length, target: 34962 },
      { buffer: 0, byteOffset: pos.length + nrm.length, byteLength: idx.length, target: 34963 },
    ],
    buffers: [{ byteLength: bin.length }],
  };
  return packGlb(json, bin);
}
