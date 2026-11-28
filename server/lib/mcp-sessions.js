/* MCP SSE 会话注册表（hub 与 sse 的共享真相）
 *
 * 之前 sse.js 持有 sessions Map，再通过 hub.setMcpSessions(() => sessions.size)
 * 反向注入取值函数给 ws-hub，形成 sse ↔ hub 双向隐式耦合。
 * 现在会话统一登记在这里：sse 负责增删，hub 只读计数，
 * 双方都单向依赖本模块，hub 不再需要认识 sse。
 */
'use strict';

const sessions = new Map(); // sessionId -> { transport, server, openedAt }

function add(sessionId, value) { sessions.set(sessionId, value); return sessions.size; }
function remove(sessionId) { return (sessions.delete(sessionId), sessions.size); }
function get(sessionId) { return sessions.get(sessionId); }
function count() { return sessions.size; }
function list() { return [...sessions.values()]; }

module.exports = { add, remove, get, count, list };
