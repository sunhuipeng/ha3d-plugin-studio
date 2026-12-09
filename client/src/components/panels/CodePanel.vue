<script setup>
/* 面板：代码编辑（可写）
 * 用 CodeMirror 6 渲染「当前项目的 plugin.js」（即项目里的 customJs，AI 生成 / 手写同一份）：
 * 行号槽、折叠、语法高亮。编辑内容立即写进 S.proj.customJs 并走全局自动保存（900ms 防抖），
 * 点「运行」或 Cmd/Ctrl+Enter 让插件渲染区按最新代码重建。
 */
import { ref, watch, onMounted, onBeforeUnmount, nextTick } from 'vue';
import { EditorView, basicSetup } from 'codemirror';
import { keymap } from '@codemirror/view';
import { EditorState, Compartment } from '@codemirror/state';
import { javascript } from '@codemirror/lang-javascript';
import { useStudio } from '../../stores';
const { S, api, saveNow, scheduleSave, viewportApi, toast, ui } = useStudio();

const host = ref(null);
const code = ref('');
const manifest = ref(null);
const loading = ref(false);
const running = ref(false);
const err = ref('');
const lineCount = ref(0);
const stale = ref(false);   // 改过但还没运行（跑出来的画面还是旧代码）

let view = null;
let synced = '';            // 最近一次与服务端对齐的内容
let applying = false;       // 程序化写入文档期间，别把内容当用户编辑
let loadSeq = 0;            // 取码竞态令牌：旧请求回来时不得覆盖新编辑/新项目

/* 配置锁：锁定期间代码只读（仍可选中 / 复制，只是不能改） */
const editable = new Compartment();
const lockExt = () => [
  EditorView.editable.of(!ui.isLocked),
  EditorState.readOnly.of(ui.isLocked),
];

/* VSCode 浅色观感（只覆盖外观，不改行为） */
const lightTheme = EditorView.theme({
  '&': { height: '100%', fontSize: '12px', backgroundColor: '#fcfdff', color: '#2a3038' },
  '.cm-scroller': { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', lineHeight: '1.62' },
  '.cm-gutters': { backgroundColor: '#f7f9fc', color: '#b6bfcc', border: 'none', borderRight: '1px solid #eef1f6' },
  '.cm-activeLineGutter': { backgroundColor: 'transparent', color: '#8b97a8' },
  '.cm-activeLine': { backgroundColor: 'rgba(47,127,224,.05)' },
  '.cm-content': { padding: '6px 0', caretColor: '#1d232b' },
  '.cm-line': { padding: '0 14px 0 6px' },
  '&.cm-focused': { outline: 'none' },
  '.cm-foldGutter span': { color: '#c2cad6' },
  '.cm-selectionBackground, ::selection': { backgroundColor: 'rgba(47,127,224,.16)' },
}, { dark: false });

/* Tab 缩进 2 空格（CodeMirror 默认 Tab 是切焦点，写代码时很别扭） */
const tabKey = {
  key: 'Tab',
  run(v) {
    v.dispatch(v.state.replaceSelection('  '));
    return true;
  },
};

/* Cmd/Ctrl+Enter 直接运行 */
const runKey = {
  key: 'Mod-Enter',
  run() { run(); return true; },
};

async function load() {
  const seq = ++loadSeq;
  if (!S.proj) { code.value = ''; applyDoc(); return; }
  const pid = S.proj.id;
  loading.value = true;
  err.value = '';
  try {
    await saveNow();
    if (seq !== loadSeq) return;   // 期间又触发取码/切项目：本次结果作废
    const d = await api('GET', `/api/projects/${pid}/build`);
    if (seq !== loadSeq) return;   // 旧响应不得覆盖新编辑内容
    code.value = d.js || '';
    manifest.value = d.manifest || null;
    synced = code.value;
    stale.value = false;
    applyDoc();
  } catch (e) {
    if (seq !== loadSeq) return;
    err.value = e.message || String(e);
    code.value = '';
    manifest.value = null;
    applyDoc();
  } finally {
    if (seq === loadSeq) loading.value = false;
  }
}

function applyDoc() {
  if (!view) return;
  const doc = code.value || '';
  applying = true;
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: doc } });
  applying = false;
  lineCount.value = doc ? doc.split('\n').length : 0;
}

/* 用户在编辑器里打字 → 同步到项目数据 + 自动保存 */
function onDocChange() {
  if (!view || applying) return;
  if (ui.isLocked) return;   // 锁定期间不改数据（编辑器本身已 readOnly，这里兜底）
  const txt = view.state.doc.toString();
  code.value = txt;
  lineCount.value = txt ? txt.split('\n').length : 0;
  if (S.proj) S.proj.customJs = txt;
  stale.value = txt !== synced;
  if (stale.value) scheduleSave();
}

/* 保存 + 按最新代码重建插件渲染。
   运行会收起浮层（腾出画面看效果），所以先把要用的东西取到局部变量：
   组件随即卸载，之后只能靠全局状态和 toast 反馈结果。 */
async function run() {
  if (!S.proj || running.value) return;
  if (ui.isLocked) { toast('配置已锁定：解锁后才能运行', true); return; }
  const pv = viewportApi.pluginPreview;
  if (!pv) { toast('渲染区还没就绪，稍等一下再试', true); return; }
  running.value = true;
  err.value = '';

  const edited = code.value;
  ui.setPanel(null);

  try {
    await saveNow();
    const st = await pv.refresh();
    const bad = (st && st.ok === false && st.error)
      || (!st && ui.previewStatus && ui.previewStatus.ok === false && ui.previewStatus.error)
      || '';
    if (bad) {
      toast('运行失败：' + bad, true);
      /* 失败时把面板叫回来，方便接着改（用户已经切到别的 tab 就不抢） */
      if (!ui.panel) ui.setPanel('code');
      return;
    }
    synced = edited;
    stale.value = false;
    toast('已按最新代码重新渲染');
  } catch (e) {
    const msg = e.message || String(e);
    err.value = msg;
    toast('运行失败：' + msg, true);
    if (!ui.panel) ui.setPanel('code');
  } finally {
    running.value = false;
  }
}

onMounted(async () => {
  await nextTick();
  view = new EditorView({
    state: EditorState.create({
      doc: '',
      extensions: [
        basicSetup,
        javascript(),
        EditorView.lineWrapping,   // 长行自动折行，不必横向滚动（CSS 里同步去掉 white-space:pre）
        keymap.of([runKey, tabKey]),
        EditorView.updateListener.of((u) => { if (u.docChanged) onDocChange(); }),
        editable.of(lockExt()),
        lightTheme,
      ],
    }),
    parent: host.value,
  });
  lineCount.value = 0;
  load();
});

onBeforeUnmount(() => { loadSeq++; if (view) { view.destroy(); view = null; } });

watch(() => S.proj && S.proj.id, load);
/* 切样式不重拉：plugin.js 不随样式变化（styles 由 project-config 在运行时注入），重拉只会打断编辑 */
/* 外部改了代码（MCP 写回 / 别的 tab 改配置）→ 重取；内容与编辑器一致就别动，避免打断输入 */
/* 配置锁变化 → 编辑器可编辑性跟着切（内容不动，选中 / 滚动 / 复制不受影响） */
watch(() => ui.isLocked, (v) => {
  if (!view) return;
  view.dispatch({ effects: editable.reconfigure([EditorView.editable.of(!v), EditorState.readOnly.of(v)]) });
});
watch(() => S.proj && S.proj.customJs, (v) => {
  if (!view) return;
  if (String(v == null ? '' : v) === view.state.doc.toString()) return;
  load();
});
</script>

<template>
  <section class="tabpage code-page">
    <div class="code-head">
      <span class="code-file">plugin.js</span>
      <span class="code-meta">{{ lineCount }} 行<span v-if="manifest"> · v{{ manifest.version }} · {{ manifest.kind }}<template v-if="manifest.type">/{{ manifest.type }}</template></span></span>
      <span v-if="stale" class="code-badge stale">未运行</span>
      <span class="spacer"></span>
      <button class="code-btn run" :disabled="ui.isLocked || running || loading" title="保存并按最新代码重建渲染（⌘/Ctrl + Enter）" @click="run">{{ running ? '运行中…' : '运行 ▶' }}</button>
    </div>

    <div v-if="err" class="code-err">{{ err }}</div>
    <div v-if="!loading && !code" class="code-note">
      代码是空的 —— 用 MCP（studio_write_code）让 AI 生成，或直接在编辑器里写。
    </div>

    <div ref="host" class="code-cm"></div>

    <div class="code-foot">
      <template v-if="ui.isLocked">配置已锁定：只读查看（可选中复制），解锁后才能编辑。</template>
      <template v-else>可直接编辑，改动自动保存；⌘/Ctrl + Enter 或点「运行 ▶」重建渲染。</template>
    </div>
  </section>
</template>
