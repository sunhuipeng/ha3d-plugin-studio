'use strict';
/* 一键启动：后端(8098) + 前端 Vite(5175, HMR)，无需额外依赖。
 * 后端直接跑 server/index.js；前端 cwd 固定在 client/。
 */
const { spawn } = require('node:child_process');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const children = [];

function start(name, cmd, args, cwd) {
  const child = spawn(cmd, args, {
    cwd: cwd || root,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  children.push(child);
  child.on('exit', (code) => {
    if (code && code !== 0) shutdown(code);
  });
}

function shutdown(code = 0) {
  children.forEach((c) => { if (!c.killed) c.kill(); });
  process.exit(code);
}

process.on('SIGINT', () => shutdown());
process.on('SIGTERM', () => shutdown());

// 后端：studio 服务
start('api', process.execPath, [path.join(root, 'server', 'index.js')]);
// 前端：Vite HMR，代理 /api 到 8098
// 显式 --host 127.0.0.1：Vite 默认只绑 ::1，会导致 127.0.0.1 访问不到
start('web', path.join(root, 'client', 'node_modules', '.bin', 'vite'), ['--host', '127.0.0.1'], path.join(root, 'client'));
