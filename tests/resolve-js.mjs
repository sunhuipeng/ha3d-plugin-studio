/* client/src 用 Vite 风格无后缀相对 import（`./math`），Node 原生 ESM 解析会报
 * ERR_MODULE_NOT_FOUND。本文件经 `--import` 注册一个 resolve hook：只给「相对路径且
 * 看起来没有扩展名」的 specifier 补 `.js`，其余（裸包名、已有后缀、目录）交回默认解析。
 *
 * `--import` 会被 `node --test` 的工作进程继承，所以 `npm test` 一条命令即可同时
 * 加载 CJS 服务端模块（经 createRequire）与 ESM 客户端模块。 */
import { register } from 'node:module';

const hook = `
export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('.') && !/\\.[cm]?js(?:\\?|$)/.test(specifier)) {
    try {
      return await nextResolve(specifier + '.js', context);
    } catch {
      // 目录 import / 其它扩展名：交回默认解析，不吞原始报错
    }
  }
  return nextResolve(specifier, context);
}
`;

register('data:text/javascript,' + encodeURIComponent(hook));
