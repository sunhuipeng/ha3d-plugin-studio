/* PluginStage 的 MCP 门面：把 3D 宿主 / 引擎 / 卡片截图能力挂到 viewportApi，
 * 供 ws-client 的 handlers 与同页其它面板调用。
 * 从 PluginStage 抽出，避免 930 行上帝组件里再混一类「对外 RPC 协议」职责。
 * 依赖全部显式注入，组件只负责接线。 */
import { toPng, toSvg } from 'html-to-image';

export function useStageViewportApi({
  viewportApi, getHost, getPreview, cardsEl,
  busy, view, project, ui,
  refresh, refreshOpts, setView, syncStatus, syncGridAxesState, rebuildCard,
}) {
  function register() {
    viewportApi.pluginPreview = {
      refresh: async (o) => {
        /* 渲染区忙时明确报错：CodePanel「运行」要真实结果，静默返回 null 会被当成渲染成功 */
        if (busy.value) throw new Error('渲染区正忙（上一次渲染还没结束），请稍后重试');
        return refresh((o && o.view) || view.value, o || {});
      },
      /* 快速重生（MCP set_option 等用）：不重新执行代码，内存参数直接生效 */
      respawn: async (o) => {
        const preview = getPreview();
        const st = await preview.respawn(Object.assign({ styleId: project.styleId }, o || {}));
        refreshEntities();
        ui.previewStatus = st;
        syncGridAxesState();
        rebuildCard();
        return st;
      },
      screenshot: (o) => getHost().snapshot(o || {}),
      /* 暗色模式：切 3D 视口底色（ui store 的 applyTheme 会调到这里） */
      setDark: (on) => { const h = getHost(); if (h) h.setDark(on); },
      /* 卡片预览截图（MCP studio_card_screenshot 用）：把「卡片预览」DOM 画成 PNG。 */
      cardScreenshot: async (o = {}) => {
        if (!cardsEl.value) throw new Error('卡片预览区不存在（非设备类插件 / 卡片区未渲染，无法截卡）');
        const opts = {
          pixelRatio: Math.min(4, Math.max(1, Number(o.pixelRatio) || 2)),
          backgroundColor: '#ffffff',
          /* 卡片在页面里是 absolute(top:210px; right:10px)，克隆根带着定位进 foreignObject
           * 会重新定位导致全白图；这里覆盖掉定位，让它从 (0,0) 铺开。 */
          style: { position: 'static', inset: 'auto', maxHeight: 'none', margin: '0' },
          /* 卡片全是系统字体，跳过 @font-face 内联，避免几百 KB 的 SVG 超限 */
          skipFonts: true,
        };
        const url = await toPng(cardsEl.value, opts);
        const preview = getPreview();
        const meta = { rev: 2, label: (preview && preview.describe().label) || '' };
        if (o.debug) {
          try {
            const svgUrl = await toSvg(cardsEl.value, opts);
            const svgText = decodeURIComponent(svgUrl.replace(/^data:image\/svg\+xml[^,]*,/, ''));
            meta.debug = { len: svgText.length, head: svgText.slice(0, 900), tail: svgText.slice(-400) };
          } catch (e) { meta.debug = { err: e.message }; }
        }
        return { dataUrl: url, meta };
      },
      setCamera: (o) => { const r = getHost().setCamera(o || {}); syncStatus(); return r; },
      setView: (name) => { setView(name); return getHost().cameraState(); },
      orbit: (a, e) => { const r = getHost().orbit(a, e); syncStatus(); return r; },
      pan: (dx, dy) => { const r = getHost().pan(dx, dy); syncStatus(); return r; },
      zoom: (f) => { const r = getHost().zoomBy(f); syncStatus(); return r; },
      transformModel: (o) => getHost().transformModel(o || {}),
      setEntity: (eid, state, attrs) => {
        const r = getPreview().setEntity(eid, state, attrs);
        refreshEntities();
        syncStatus();
        return r;
      },
      listEntities: () => getPreview().listEntities(),
      labelText: () => getPreview().labelText(),
      describe: () => getPreview().describe(),
      isOnNow: () => getPreview().isOnNow(),
      toggleDevice: () => getPreview().toggleDevice(),
      labelState: () => ({
        label: getPreview().labelText(),
        clickable: !!getPreview()._clickSpec,
        on: getPreview().isOnNow(),
      }),
      /* 2D 平面线稿：PlanInset 拿 preview 实例去取 planInfo / planSymbol */
      getPreview: getPreview,
      loading: () => busy.value,
    };
  }

  /* 实体列表由组件持有；门面通过注入的回调刷新，避免两边各存一份 */
  let refreshEntities = () => {};
  function setEntityRefresher(fn) { refreshEntities = fn; }

  function unregister() {
    if (viewportApi.pluginPreview) delete viewportApi.pluginPreview;
  }

  return { register, unregister, setEntityRefresher };
}
