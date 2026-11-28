/* 远程发布目标校验（3-服.4：从 config.js 拆出的环境/远程职责）。 */
'use strict';

const { getConfig } = require('./project-store');

/* 远程发布目标: ha-3d-home 的主机地址 + 安装密钥（存 config.json 的 remote 字段）。
 * 发布时服务端把插件打包成 zip，POST 到 {host}/api/plugins/install 远程安装（home 侧已实现）。 */
const DEFAULT_REMOTE_HOST = 'http://localhost:8077';
const remoteTarget = () => {
  const cfg = getConfig();
  return {
    host: (cfg.remote && cfg.remote.host) || DEFAULT_REMOTE_HOST,
    key: (cfg.remote && cfg.remote.key) || '',
  };
};
/* 发布前确认目标：主机地址 + 安装密钥都必须齐备。
 * home 的 /api/plugins/install 已对登录门禁放行，X-Install-Key 是它唯一的鉴权手段；
 * 空密钥发过去只会拿到 401，所以在打包之前就拦下来，把问题直接指向 studio 设置页。 */
function assertPublishTarget() {
  const remote = remoteTarget();
  if (!/^https?:\/\/.+/.test(remote.host)) {
    throw new Error('未配置 ha-3d-home 主机地址，请在启动页右下角「发布目标」里填写');
  }
  if (!/^[A-Za-z0-9_.:@-]{6,128}$/.test(remote.key)) {
    throw new Error('未配置有效的安装密钥（6–128 位字母/数字/_ . : @ -），请在 studio 设置页确认与 home 一致的密钥');
  }
  return remote;
}

module.exports = { DEFAULT_REMOTE_HOST, remoteTarget, assertPublishTarget };
