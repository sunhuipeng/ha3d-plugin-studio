# ha3d-plugin-studio 项目优化审视报告

生成时间：2026-11-28　范围：`server/`（29 文件约 4958 行）、`client/src/`（30 模块文件 6396 行 + 组件/样式约 6800 行）、`scripts/`、README / MCP-ARCHITECTURE / Docker。
方法：5 路并行深度扫描（服务端逐文件通读 + 客户端引擎/模型层 + 组件视图层 + 文档注释核对 + 测试方案评审），全部「疑似零调用」条目经 Grep 全项目验证，高危项由主会话实读源码二次复核。**本次只出报告，未改任何代码。**

## 摘要

| 类别 | 确认问题 | 其中高严重度 |
|---|---|---|
| 1. 死代码 | 29（另 2 项待确认） | 0 |
| 2. 逻辑碎片/过度拆分 | 33 | 0 |
| 3. 架构/功能过度耦合 | 21 | 1（结构性） |
| 4. bug | 69 | 5 |
| 5. 注释描述不符 | 25 | 0 |
| 6. 文档描述不符/引用错误 | 25 | 1（工具数全面过期） |
| 7. 测试缺口 | 无任何测试；P0 10 组 + P1 10 组新增用例清单 | — |

**复核状态**：标 ✅ 的条目已由主会话实读源码二次确认（4-服.1/4-服.2·4-服.4/4-服.3、4-模.1/4-模.2、4-组.1/4-组.3、4-组.4）；标「待确认」的需按所附验证方式实测后定性。

**必须优先处理（P0）**：
- 4-模.1 ✅ 插件 `update()` 每次实体变更执行两次（订阅 + 显式各一次）——有副作用的插件状态翻倍
- 4-模.2 ✅ 项目配置按 `shortId`（`split(':').pop()`）索引代码样式：`a:single`/`b:single` 撞键后样式串味
- 4-服.1 ✅ plugin-pkg 报错读 `w.message||w.text`，validate 实际产出 `w.msg` → 导出报错全退化为 JSON 块
- 4-组.1 ✅ ModelPreview 节点找不到时只置 failed 不复位 loading → 永久显示「加载中…」
- 4-组.3 ✅ CodePanel.load 无竞态令牌，保存/取回期间继续输入会被旧响应覆盖或串项目

---

## 1. 死代码（29 项确认 + 2 项待确认）

### 服务端（4 项）

| # | 位置 | 问题 | 严重度 |
|---|---|---|---|
| 1-服.1 | server/lib/catalog-schema.js:180 | 导出 `ITEM_ID_RE` 全项目零消费（client 侧 catalog.js 是独立手抄副本非 import） | 低 |
| 1-服.2 | server/mcp/helpers.js:217-222 | `settingsOut`/`catalogOut` 导出绑定仅文件内被 `projectConfig()` 消费，模块外零引用（导出面冗余） | 低 |
| 1-服.3 | server/mcp/sse.js:70-76 | `GET /mcp/health` 端点仓库内零引用（README 健康检查只提 /api/health），疑似仅供外部探活 · 待确认 | 低·待确认 |
| 1-服.4 | server/lib/split-glb.js:246 | bake 产出的 `primIndex` 字段全项目零读取 | 低 |

已验证非死代码的疑点：routes/system.js `/api/health`（compose healthcheck 消费）、ws-hub 全部 12 个导出、`fallbackTypes`（tools-catalog:529 展示字段）、`FIELD_TYPE_VALUES`（generator:89）、全部 REST 端点均有 client 消费。

### 客户端模块层（17 项确认）

| # | 位置 | 问题 | 严重度 |
|---|---|---|---|
| 1-模.1 | stores/index.js:103 | `lockByText()` 转发函数零调用（消费者用的是 ui store getter） | 低 |
| 1-模.2 | stores/index.js:93 | `bigToast()` 零调用（组件统一走 `ui.showBigToast()`） | 低 |
| 1-模.3 | stores/ui.js:57 | `isEditing` getter 零消费 | 低 |
| 1-模.4 | stores/ui.js:81 | `hideToast()` 零调用（对照 hideBigToast 有消费） | 低 |
| 1-模.5 | stores/ui.js:99 | `setPreviewStatus()` 零调用（PluginStage 5 处直写 `ui.previewStatus` 绕过它） | 低 |
| 1-模.6 | stores/ui.js:113 | `setMcp(patch)` 零调用（ws-client 直接逐字段写 S.mcp） | 低 |
| 1-模.7 | stores/ui.js:138 | `resetEditorUi()` 零调用（注释称切项目时清理，实际 goHome/openProject 未接） | 低 |
| 1-模.8 | stores/project.js:253 | `rebaseline()` 零调用——顶栏「以当前内存为准」按钮未接（连 bug 4-组.2） | 中 |
| 1-模.9 | engine/cards.js:463-497 | `CardEngine.actionOf(node,o)` 整段零调用（studio 卡片纯渲染，useCards 明确不实现 run/HA 链路） | 低 |
| 1-模.10 | engine/cards.js:99,104,313-317 | `CardEngine.COLS/TYPES/COMPONENTS/domainOf` 四个导出属性零消费（CardDevices 用自己本地映射表） | 低 |
| 1-模.11 | engine/mock-ha.js:42 | `domainOf` 导出冗余（仅文件内使用） | 低 |
| 1-模.12 | engine/plugin-preview.js:24-25 | 导出 `isWallType` 仅内部使用（plugin-engine/plan-draw 从 lib/constants 导入同名函数，属重复实现，连 2-模.3） | 低 |
| 1-模.13 | lib/constants.js:12-14 | `DEVICE_TYPES/WALL_TYPES/FURN_TYPES` 导出零外部消费（仅内部拼 MODEL_TYPES；server 侧是正则抠源码非 import） | 低 |
| 1-模.14 | field-schema.js:19 | `FIELD_TYPE_VALUES` 导出冗余（仅内部使用） | 低 |
| 1-模.15 | catalog.js:18,24 | `slugOf`/`uniqueItemId` 导出冗余（仅内部使用；server 是同源独立实现） | 低 |
| 1-模.16 | option-schema.js:27,36 | `OPTION_TYPE_FIELDS`/`OPTION_TYPE_ONLY_KEYS` 导出冗余（仅内部使用） | 低 |
| 1-模.19 | engine/cards.js:12 | 注释声称的 `engine/index.js` 挂 window 不存在（文件不存在，连 5-模.1） | 低 |

待确认（插件运行时注入 API，项目源码不含插件正文，按「动态消费」口径不删）：
| # | 位置 | 问题 | 严重度 |
|---|---|---|---|
| 1-模.17 | engine/plugin-engine.js:425-563 | `ico/isOnState/runningState/baseStateText/fieldBits/boundEntities/devicePalette` 等注入 API 源码零调用，但为 `new Function` 注入给项目插件代码的运行时面 · 待确认 | 低·待确认 |
| 1-模.18 | engine/plugin-engine.js:290-292 | `bgKit.offsetOpts()`（一行转发包装）全项目零命中，同属注入 API · 待确认 | 低·待确认 |

### 组件层（8 项）

| # | 位置 | 问题 | 严重度 |
|---|---|---|---|
| 1-组.1 | PluginStage.vue:329,345 | `lastCode` 只写不读（注释称 options 实时预览软重渲，实际 refreshOpts 走 respawn） | 低 |
| 1-组.2 | ModelPreview.vue:14,60,89 | `info` ref（meshes/vertices/size 统计）赋值后模板零呈现、父组件零消费 | 低 |
| 1-组.3 | Home.vue:11 | 解构出的 `ui` 脚本与模板均未使用 | 低 |
| 1-组.4 | CodePanel.vue:7 | `computed` 从 vue 导入但未使用 | 低 |
| 1-组.5 | App.vue:129-135 | 「配置快照徽标 = 重置基线」整条链路未接：store.rebaseline() 零调用，onSnapChip 实际打开漂移弹窗（连 4-组.2） | 中 |
| 1-组.6 | PluginStage.vue:120,511-515 | 两个永不命中分支：`setMeta('z')` 的门分支（门模板无事件绑定）、`toggleEntity()` 的 numeric 分支（数值域走 input） | 低 |
| 1-组.7 | SettingsPanel.vue:85 | kind 只读下拉的 `catalog` 选项不可达（select disabled，catalog 走独立 CatalogEditor） | 低 |
| 1-组.8 | style.css:1604-1605 | 相邻两条重复注释描述同一段样式 | 低 |

## 2. 逻辑碎片 / 过度拆分（33 项）

### 服务端（12 项）

| # | 位置 | 问题 | 严重度 |
|---|---|---|---|
| 2-服.1 | lib/fixglb.js:66-72 vs lib/split-glb.js:79-93 | `parseGlb` 两份近似实现且已分叉（split 版校验 version===2、fix 版不校验），应收敛共享解析器（顺带修 4-服.8） | 中 |
| 2-服.2 | lib/generator.js:24-29 vs lib/catalog-schema.js:148-151 | semver patch+1 两份逐字同构（catalog-schema 已导出 bumpVersion，generator 未复用） | 中 |
| 2-服.3 | lib/plugin-pkg.js:56-85 vs lib/catalog-pkg.js:51-61 | 「读项目→注入 models→校验→打包」同构流程两份，差异仅打包函数 | 中 |
| 2-服.4 | routes/publish.js:32-44,48-58,89-100,102-112 | 错误分派 catch（NOT_FOUND→404/INVALID→400/else→500/502）逐字重复 4 次 | 低 |
| 2-服.5 | routes/projects.js:23-28、routes/models.js:16-21、routes/publish.js:14-19 | `:id` 参数守卫三份拷贝（含相同注释） | 低 |
| 2-服.6 | mcp/tools-models.js:75,156,204,245 | 「模型不存在: X（该项目现有: Y）」错误串 4 份手抄 | 低 |
| 2-服.7 | mcp/tools-preview.js:141-159 vs 180-199 | studio_view 与 studio_screenshot 的 zod shape 约 20 个字段两处各抄一遍，加姿态参数必须双改 | 中 |
| 2-服.8 | mcp/tools-models.js:114 vs mcp/helpers.js:67-77 | 代码引用扫描两份实现（一个计数一个取行），应统一走 helpers.codeRefLines | 低 |
| 2-服.9 | mcp/tools-catalog.js:85-100 vs mcp/helpers.js:57-64 | 模型文件信息统计（models 目录 → {file,size,url}）两份近似实现 | 低 |
| 2-服.10 | mcp/tools-catalog.js + tools-models.js 多处 | GLB 边界提示长文案约 8 份手抄（「零依赖即可」「12 字节头+JSON chunk+BIN chunk」等），应收敛常量 | 低 |
| 2-服.11 | routes/publish.js:56,98 | param 守卫已保证合法仍重复调 `safeId(req.params.id)` | 低 |
| 2-服.12 | mcp/tools-config.js:170-176 vs mcp/helpers.js:80-94 | plugin 元信息投影两份（tools-config 手写版少 description/entityId，口径已漂移） | 低 |

### 客户端模块层（12 项）

| # | 位置 | 问题 | 严重度 |
|---|---|---|---|
| 2-模.1 | client field-schema.js / option-schema.js vs server/lib 同名文件 | 注释自认「同口径双实现」，splitList/normalizeFieldType/normalizeOptionType 等逐字近似，改规则必须两处同步 | 中 |
| 2-模.2 | engine/cards.js（498 行） | 与 ha-3d-home 的 cards.js 同源漂移副本，注释要求「逐字同步」但已产生 studio 差异 | 中 |
| 2-模.3 | engine/plugin-preview.js:24-25 vs lib/constants.js:16 | `isWallType` 同一判定两份手抄且写法不同（对象查表 vs 字面量） | 低 |
| 2-模.4 | stores/index.js:92-108 | 连续 9 个一行纯转发（其中 2 个还是死代码 1-模.1/1-模.2） | 低 |
| 2-模.5 | project-config.js:19 / config-diff.js:13-14 / stores/project.js:215 | 样式元信息字段清单三份手抄（`['icon','desc','z','labelOffset','refresh']`），改字段要改三处 | 中 |
| 2-模.6 | engine/plugin-engine.js:280-292 | `bgKit.offsetOpts()` 仅 positionOpts(range).slice(0,2) 一行转发 | 低 |
| 2-模.7 | engine/plugin-preview.js:668-672 | `planOn()` 仅 `return this.isOnNow()` 一行转发 | 低 |
| 2-模.8 | engine/three-host.js:393 | `applyView(name)` 仅 setCamera({view:name}) 一行转发 | 低 |
| 2-模.9 | ws-client.js:344 vs :308 vs :758 | `catalog_refresh` handler 一行转发且 broadcast 分支同实现重复出现 | 低 |
| 2-模.10 | stores/project.js:425-484 | 5 个发布/导出 Action 清一色 `if(publishing)return; setPublishing(true); try{saveNow…}finally{…}`，可收敛高阶包装 | 低 |
| 2-模.11 | client catalog.js:18-29 vs server/lib/catalog-schema.js:37-47 | slugOf/唯一 id 生成两份近似实现（正则字符集与兜底后缀不同，客户端 ≤48 字符、服务端口径未必一致） | 中 |
| 2-模.12 | engine/plugin-preview.js:207-261 vs :92-182 | `respawn()` 与 `load()` 约 40 行近乎逐字重复，差异只在「是否重执行代码/清状态」 | 中 |

### 组件层（9 项）

| # | 位置 | 问题 | 严重度 |
|---|---|---|---|
| 2-组.1 | cards/CardChoice:22、CardRange:30、CardSelect:17、CardToggle:22 | `dis() { return !!this.node._disabled; }` 四份逐字重复；另 CardButton/CardReadonly/CardImage 内联 `node._disabled` 三处 | 低 |
| 2-组.2 | CardGroup.vue:16-25,33 vs CardDevices.vue:42-53,67 | `COMPONENTS` 映射表与 `comp(c)` 两处逐字相同 | 低 |
| 2-组.3 | panels/PromptPanel.vue:26-35 vs Home.vue:203-206 / ProjectTitle.vue:10,23 | 复制实现三套，PromptPanel 绕开 lib/clipboard.copyText（在非安全上下文还会裸抛，连 4-组.24） | 中 |
| 2-组.4 | panels/CodePanel.vue:110-144 vs PluginStage.vue:339-371,617-621 | 「保存→刷新→判 st.ok/error→toast」链路两份实现 | 低 |
| 2-组.5 | PluginStage.vue:105-106,121-123 vs panels/StylesPanel.vue:149-158 | z/labelOffset 范围两份且口径不一致：卡片侧 clamp 到 [0,10]，面板侧 el-input-number 无 min/max 可写负数/超大值 | 中 |
| 2-组.6 | CatalogEditor.vue:102 vs :125 | `items.map(x=>({id,name,model}))` 同式重复 | 低 |
| 2-组.7 | CatalogEditor.vue:81-82 | `fit()` 仅 view('iso') 别名，按钮「适配」实际是固定等轴机位 | 低 |
| 2-组.8 | panels/FieldsPanel.vue:52-61,115 | `attrState(f)` 模板同一行调用两次，每次重跑 YAML 解析 | 低 |
| 2-组.9 | style.css:1714-1737 vs :1783-1795 | `.pub-opt` 拆成两段定义可合并 | 低 |

## 3. 架构 / 功能过度耦合（21 项）

### 服务端（7 项）

| # | 位置 | 问题 | 严重度 |
|---|---|---|---|
| 3-服.1 | lib/ws-hub.js（全文） | `clients/pending/seq/mcpSessionsFn` 模块级可变量被 routes、sse、7 个 tools-* 直读直写；sse→hub 反向注入 `setMcpSessions(()=>sessions.size)` 形成双向隐式耦合；exec 的 pending 状态机分散三处 | 高（结构性） |
| 3-服.2 | mcp/tools-projects.js:25-42 | `assertPluginTypesSync` 服务端启动期读前端源码文本、正则抠枚举字面量比对——运行时耦合前端文件路径与书写格式，格式变化校验静默失效 | 中 |
| 3-服.3 | mcp/tools-config.js:306-308 | `studio_sync_config` 的「落盘」职责在前端（hub.call → 浏览器回写），前端离线写工具直接失败；tools-catalog 同类写操作是服务端 writeProject+notify——同一 server 两套相反写路径 | 中 |
| 3-服.4 | lib/config.js（148 行） | 单文件混 8 类职能：路径常量/环境解析/safeId/原子写/项目 CRUD/远程目标校验/目录列举/删除降级 | 中 |
| 3-服.5 | lib/generator.js | 名为生成器实为「清单构建 + 发布校验」混装，校验依赖三方 schema，两类消费方各取一半 | 低 |
| 3-服.6 | mcp/helpers.js:155-167 | assertPluginProject 错误文案硬编码 9 个家具工具名 + 6 个公共工具名，tools 增删必须手改（tools.js 头注编号清单同样存在第二份手抄） | 低 |
| 3-服.7 | routes/projects.js:60-95 | import 端点单函数混 4 类职责（zip 解析+校验+id 冲突+zip-slip 防护+落盘），业务校验位于路由层与全文件薄路由风格相悖 | 低 |

### 客户端模块层（8 项）

| # | 位置 | 问题 | 严重度 |
|---|---|---|---|
| 3-模.1 | lib/api.js:18 | `viewportApi` 模块级可变单例被 PluginStage/CatalogEditor 注册、ui store 与 ws-client 直读，身份靠 `delete viewportApi.pluginPreview` 维护，无生命周期封装 | 中 |
| 3-模.2 | stores/project↔ui、project↔assets、project→guards→ui | 三组循环依赖，靠 Pinia defineStore 延迟求值规避，模块求值顺序脆弱 | 中 |
| 3-模.3 | stores/index.js:38-69 + ws-client.js | `S` Proxy 兼容视图让非组件模块用魔法字符串直写 store（S.proj.catalog=…、S.mcp.active=…），无类型约束 | 中 |
| 3-模.4 | engine/plugin-engine.js:33-37 | `window.THREE` 全局桥与 npm THREE_NS 双轨，插件按 window.THREE 判能力但 ctx.THREE 是另一引用，身份可能不同 | 中 |
| 3-模.5 | engine/three-host.js:271 + plugin-preview.js:67 | 渲染宿主经 setProtoProvider 闭包反向依赖引擎 sharedResources，两层互持 | 中 |
| 3-模.6 | engine/plugin-preview.js:60-72 | `preview.engine` 被组件门面透出，ws-client/MCP 层直读引擎私有 defs/instances/_lastError | 中 |
| 3-模.7 | thumb.js 多处 | 缩略图用 window.dispatchEvent 全局事件双轨广播，ws-client 又独立走 viewportApi | 低 |
| 3-模.8 | stores/project.js:271-273 | `engineStyles/engineFields` 是 reactive(preview.def.styles) 的 live 引用，UI 改值即改引擎内存，def/Pinia/组件三方持同一可变引用 | 中 |

### 组件层（6 项）

| # | 位置 | 问题 | 严重度 |
|---|---|---|---|
| 3-组.1 | PluginStage.vue（930 行） | 上帝组件混 5 类职责：3D 宿主生命周期 / 引擎渲染防抖 / 样式实体编辑 / MCP 门面 15 方法 / 截图与 2D 卡片协调 | 中 |
| 3-组.2 | PluginStage/CatalogEditor/各 panel 的 v-model="S.proj…" | 组件直读直写兼容 Proxy 绕过 store Action，任意 key 静默落进 project store | 中 |
| 3-组.3 | PluginStage.vue:616-689、CatalogEditor.vue:122-137、PlanInset.vue:21-33 | 组件把引擎实例/闭包挂 viewportApi 全局单例，PlanInset 反向 getPreview() 直调 pv.ha.on() | 中 |
| 3-组.4 | RightPanel.vue:26-34 → 6 个 panel | 锁状态每个 panel 各自 computed + 每控件 :disabled，6 份重复，未在浮层容器统一注入 | 低 |
| 3-组.5 | PluginStage.vue:56 → useCards → CardView → CardDevices → CardGroup → 7 卡片 | 卡片展示链 6 层逐层透传 | 低 |
| 3-组.6 | CatalogEditor.vue:13-14,178-188 | 家具页内直接 new THREE.Box3/Vector3/GLTFLoader，与 thumb.js/three-host 解析能力重复未下沉 | 低 |

## 4. bug（69 项：5 高 / 17 中 / 47 低；含 4 项待确认）

### 服务端（19 项）

| # | 位置 | 问题 | 严重度 |
|---|---|---|---|
| 4-服.1 ✅ | lib/plugin-pkg.js:75 | 报错读 `w.message \|\| w.text`，generator.validate 实际产出 `{level,msg}` → 「配置有问题，无法导出」全部退化为 `{"level":"error","msg":"…"}` JSON 块（对照 catalog-pkg.js:27 用对 `w.msg`） | 中 |
| 4-服.2 ✅ | lib/split-glb.js:95-110 | `readAccessor` 忽略 bufferView.byteStride（交错顶点 GLB 静默读成错乱顶点不报错）；Draco 压缩 accessor 无 bufferView 会从偏移 0 读垃圾；索引 componentType 5122 落入 readUInt8 兜底读错——产物损坏但流程「成功」 | 高·待确认（触发面取决于常用模型是否交错/压缩） |
| 4-服.3 ✅ | lib/catalog-pkg.js:65-69 + mcp/tools-catalog.js:657 + routes/publish.js:91,105 | 发布链路 `prepareCatalogExport(pid,{bump})` 未传 `types` → validateCatalog 回落 FALLBACK_TYPES；而 studio_export_catalog 显式传真实枚举——home 新增分类的家具包「能导出、不能发布」（REST /export-catalog、/publish-catalog 同样走兜底表） | 中 |
| 4-服.4 ✅ | lib/remote-install.js:19-28 | `postInstallZip` fetch 无 AbortSignal.timeout（对照 meta.js:52、catalog-types.js:29 均有 4s）——home 服务挂起时 studio_publish_project/publish_catalog 永久 pending | 中 |
| 4-服.5 | mcp/tools-catalog.js:596-604 | 删除家具非原子：unlinkSync 中途抛错（Windows EBUSY 常见）→ 已删模型不回滚、project.json 未写，留「清单引用已删模型」的不一致态；且用 unlinkSync 未走 config.safeRemove 降级路径（沙箱环境直接挂），与文件自注「避免留下半套数据」矛盾 | 中 |
| 4-服.6 | routes/projects.js:33-35 | 项目列表 `readProject(it.id)` 用 project.json 内部 id 而非 listProjectSummaries 专门返回的 `dirId`（磁盘目录 id）——id 与目录名不一致时读错目录或 ENOENT 使 hasCustomJs 恒 false | 低 |
| 4-服.7 | lib/config.js:50-59 | atomicWrite tmp 名含 Date.now() 无随机数：同文件同毫秒两次写入共用 tmp 路径，A rename 搬走 B 的内容、B rename ENOENT（REST PUT 与 MCP 并发触发） | 低 |
| 4-服.8 | lib/fixglb.js:67 | parseGlb 不校验 version===2；jsonLen 污染时 slice 钳制后 JSON.parse 报错信息失真 | 低 |
| 4-服.9 | routes/models.js:42-43 | PUT 模型文件对不存在项目 `ensureDir` 创建孤儿目录（无 project.json 空壳） | 低 |
| 4-服.10 | routes/models.js:55-89 + lib/split-glb.js | 大 GLB 同步 readFileSync + 逐顶点循环（十万顶点级秒级阻塞）——拆分/修材质期间整个服务（含 ws 心跳）卡死 | 中 |
| 4-服.11 | mcp/tools-projects.js:220 | reload 应答非对象时 `(...).reloading` 抛 TypeError 被 catch 转成工具失败，但 reload 指令已送达——应 `(st)=>!!(st&&st.reloading)` | 低 |
| 4-服.12 | lib/ws-hub.js:88-95 | tool_result 只按请求 id 匹配不核对来源连接（pending 里记录了 ws 却不用），多页面可串台应答 | 低 |
| 4-服.13 | routes/projects.js:60-95 | zip 导入有上传上限（256mb）但无解压总量上限，zip bomb 可填满磁盘（zip-slip 已防） | 低 |
| 4-服.14 | routes/publish.js:22-28 | `/build` 对 catalog 项目不拦截（prepareExportZip 拦了），家具项目得到「插件式」构建结果与无关告警 | 低 |
| 4-服.15 | lib/generator.js:63-64 | ftype 校验用 FALLBACK_TYPES 发 warn，tools-projects 用真实枚举——home 新增分类时导出预览假阳性告警 | 低 |
| 4-服.16 | lib/config.js:45 | project.json 为 null/字符串时 normalizeProject 返回 null → REST 返 200 null、MCP 侧 .customJs 抛不知所云的 TypeError | 低 |
| 4-服.17 | index.js | 缺全局错误中间件：express.json 解析失败/超限返回 HTML 错误页，前端 api() 与 MCP 客户端 resp.json() 二次抛错掩盖原始问题 | 低 |
| 4-服.18 | routes/meta.js:31-36 | /mcp-config 未设 trust proxy，反代后 protocol 判定恒 http；`/:\d+$/` 对 IPv6 Host 失配误走 dev 分支（docker 直连场景正确） | 低 |
| 4-服.19 | mcp/tools-catalog.js:415 | takenIds 在 staged 循环外计算一次不回填，理论可生成重复 id；实际撞车路径被 byModel 复用挡住，仅「两个不同 target slug 出同 id 且显式传 id」触发 · 待确认 | 低·待确认 |

### 客户端模块层（22 项）

| # | 位置 | 问题 | 严重度 |
|---|---|---|---|
| 4-模.1 ✅ | engine/plugin-preview.js:72 + :404-408 | 插件 update() 双执行：构造时 `ha.on(()=>updateAll())` 已订阅，setEntity 里 setState 触发 emit→updateAll 后又显式 updateAll——toggleDevice/set_entity 全中招，有副作用的插件结果翻倍 | **高** |
| 4-模.2 ✅ | engine/project-config.js:16,31-56,76 | 样式函数载体串味：`codeById[shortId(s.id)]` 用 split(':').pop() 作键，`a:single`/`b:single` 撞键后者覆盖前者；restoreStyle 就地改写 codeStyle 对象，第一个样式拿到第二个样式的 options/元信息 | **高** |
| 4-模.3 ✅ | stores/assets.js:63-66 | deleteModel catch 后无条件执行 loadModels + 「已删除」成功 toast，覆盖错误 toast——删除失败仍提示成功 | 中 |
| 4-模.4 | engine/plugin-engine.js:768-771 | lightKit `m.emissive.setHex` 假设所有材质有 emissive——插件经 kit.addMat 传入 MeshBasicMaterial/ShaderMaterial 时开灯抛 TypeError 被 updateAll catch 吞掉，灯不亮仅 runtime log 可见 | 中 |
| 4-模.5 | thumb.js:103-120 | 缩略图 GPU 泄漏：每次 renderThumb 全新 GLTFLoader scene 渲染后 geometry/material/texture 从不 dispose，bumpModel 只删缓存键 | 中 |
| 4-模.6 | engine/three-host.js:311-327 | `_disposeObject` 只清 map/emissiveMap/alphaMap/normalMap 四种贴图，GLB 常见 roughnessMap/metalnessMap/aoMap/bumpMap/envMap 及 material.userData 泄漏；每次 respawn/切样式泄漏 | 中 |
| 4-模.7 | ws-client.js:28,73-87,810-816 | 被 MCP 关闭后永不重连：shutdownSelf 置 shuttingDown=true 后 initWs 从不重置该标志，HMR 或单窗口收敛误判后 socket 永久断 | 中 |
| 4-模.8 | ws-client.js:166-202 + :134-140 | MCP busy 状态机可卡死：busy 只靠 idle 事件清，工具执行崩溃/未广播 idle 时横条永久「正在执行」（MCP_IDLE_MS 只在 sessions>0 分支生效） | 中 |
| 4-模.9 | stores/project.js:41-44 | 下载 a.click() 后同步 revokeObjectURL，Firefox/Safari 可能 0 字节下载失败（应延迟 revoke） | 中 |
| 4-模.10 | stores/project.js:240-250 + :134 | saveNow 捕获异常默认只 toast 不 rethrow，openProject 开头 await saveNow 不传 throwOnError——保存失败仍加载新项目覆盖 this.proj，旧项目未落盘改动静默丢失 | 中 |
| 4-模.11 | engine/plugin-engine.js:999-1013,1140-1146 | dead 实例只标 dead 不移出 instances，连续失败数组持续膨胀，tick/updateAll 每帧空转 | 低 |
| 4-模.12 | engine/three-host.js:219-227 | _renderGizmo 无 finally：render 中途抛错后 autoClear=false 与 scissorTest 不恢复，主场景渲染被污染 | 低 |
| 4-模.13 | engine/plugin-preview.js:185-199 | _frameWhenReady 超时 2500ms 后仍 applyView——模型加载失败时对空场景取景并返回「成功」，AI 截图拿到空白 | 低 |
| 4-模.14 | stores/index.js:45-51 | S Proxy set 陷阱对未知 key 静默写 project store 并长期保留，误写极难排查 | 低 |
| 4-模.15 | ws-client.js:726-728 | onMessage JSON.parse 失败直接 return，无日志无计数，非法 JSON 静默丢指令 | 低 |
| 4-模.16 | engine/plugin-engine.js:133-145 | loadGlb 失败 delete 缓存与 resolve(null) 之间有竞态窗口：其间新请求复用同一个已失败 Promise 拿 null 不再 fetch（注释声称的保证仅对 delete 之后成立） | 低 |
| 4-模.17 | engine/plugin-preview.js:553-557 | respawn 的 clearInstances→host.clearModel→setModel→_setupClick 间隙点击，pickDevice 对已 dispose 的旧 mesh 射线拾取 | 低 |
| 4-模.18 | stores/assets.js:69-80 | fixMaterial 缺 denyWhenLocked()（同文件其它写操作都有），配置锁定时仍可修复材质并触发重载 | 低 |
| 4-模.19 | ws-client.js:239-242 | waitPreviewIdle 对裸 PluginPreview 实例（loading 是布尔非函数）会 TypeError 被吞成 tool_result 错误——接口形态契约未固化 | 低 |
| 4-模.20 | runtime-log.js:119-127 | error/unhandledrejection 回调内 pushRuntimeLog→toText 遍历含 getter 对象可二次抛错，丢失原始错误记录 | 低 |
| 4-模.21 | config-diff.js:32-55 | stylesNorm 未过滤空 key options，diffOptions 的 Map 会被多个无 key 参数互相覆盖，差异漏报（脏数据场景正是 diff 的职责） | 低 |
| 4-模.22 | engine/plugin-engine.js:861-903 | plane() 每次调用 new CanvasTexture：多背景样式共用 canvas 时创建多份 2048² 级纹理，复用分支无引用计数（叠加 4-模.6 的 dispose 盲区） | 低 |

### 组件层（28 项）

| # | 位置 | 问题 | 严重度 |
|---|---|---|---|
| 4-组.1 ✅ | ModelPreview.vue:62,70-75 | 节点找不到时只置 failed 未复位 loading，模板 `v-if="loading"` 优先于 failed → 永久「加载中…」，错误态永不出现 | **高** |
| 4-组.2 | App.vue:30-35,129-133 | 「配置快照」徽标注释定义为重置基线，实际走发布弹窗——rebaseline() 存在但零调用（连 1-组.5），功能错位 | 中 |
| 4-组.3 ✅ | panels/CodePanel.vue:64-84,168,176-180 | load() 无竞态令牌：await saveNow + GET build 期间继续打字/切项目，旧响应回来覆盖新编辑内容或把旧项目代码塞进新项目 | **高** |
| 4-组.4 | Home.vue:185-199 | openMcp 的 fetch 无 race token/AbortController/unmount guard，快速开关弹窗旧响应晚到覆盖 mcpInfo/mcpHealth | 中 |
| 4-组.5 | PluginStage.vue:235-249 | syncHouseSize 只在入口查 disposed，await 之后直写 S.proj.safeW/safeD 并 refresh——期间切项目旧户型写进新项目 | 中 |
| 4-组.6 | panels/FieldsPanel.vue:66 | 字段列表 `:key="i"` 索引键，增删字段后 el-input 草稿/焦点串到相邻项 | 中 |
| 4-组.7 | panels/PromptPanel.vue:93,133,143 | `:key="f.key"` 等——项目支持 key 留空的半成品条目，空/重复 key 导致节点复用状态串卡 | 中 |
| 4-组.8 | panels/StylesPanel.vue:180,195,224 | `:key="st.id+':'+i"` 与 `:key="ci"`，moveChoice/delChoice 改变数组顺序后输入框错位 | 中 |
| 4-组.9 | composables/useCards.js:39-48,50-64,92 | attrSig 变化重建 tree 但 cardKey 仍由 structVersion 驱动——结构已变而 CardView key 不变，子组件状态复用 | 低 |
| 4-组.10 | PluginStage.vue:819 | 选项列表 `:key="'opt-'+o._idx"` 索引键，删中间参数后本地状态串位 | 低 |
| 4-组.11 | PluginStage.vue:859 | 实体卡 `:key="e.entityId"`，两字段绑同实体时重复 key | 低 |
| 4-组.12 | PluginStage.vue:593-595 | updateLabelDom 每帧 querySelector('.ln').textContent 无空值保护——DOM 变化后 rAF tick 抛错被吞，标签永久停止更新 | 中 |
| 4-组.13 | PluginStage.vue:104,186,218,256-257 | metaTimer/safeTimer/bgOptTimer/optsRetry 四个 setTimeout 在 onBeforeUnmount 均未 clearTimeout（有 disposed 守卫兜底） | 低 |
| 4-组.14 | PluginStage.vue:559-566 | canvas 上 pointerdown/click/mousemove 三匿名监听无 removeEventListener，host 被外部持有时闭包残留 | 低 |
| 4-组.15 | PluginStage.vue:277 | setStyleOpt 背景快路径直接 preview.setBgOffset 无空值检查（同函数其它路径都检查） | 低 |
| 4-组.16 | RightPanel.vue:50-55 | 锁定时 dispatchEvent 合成 MouseEvent 冒泡到全局，可能触发其它 document 级 click 处理器 | 低 |
| 4-组.17 | LeftRail.vue:39-49 | el-dialog 打开且焦点在非输入控件时快捷键仍生效切换底层面板，Escape 不关弹窗 | 低 |
| 4-组.18 | Home.vue:216-222 | fmtTime 对无效日期串渲染成 NaN-NaN-NaN（try/catch 挡不住 Invalid Date） | 低 |
| 4-组.19 | CatalogEditor.vue:48-78 | loadSel 在 `!it \|\| !it.model` 分支直接 resolve(null) 未复位 loading——切到无模型条目后永久「加载模型…」 | 中 |
| 4-组.20 | ModelPreview.vue:55-57,110-112 | clearModel 只 scene.remove 不 dispose——切模型频繁时 GPU 泄漏（与 three-host 清理口径不一致） | 中 |
| 4-组.21 | ModelPreview.vue:27,42-48 | setPixelRatio 只在 init 取一次，跨 DPI 屏拖动后分辨率不对 | 低 |
| 4-组.22 | PartThumb.vue:12-29 | setTimeout(refresh,400) 轮询无最大次数/退避，缩略图卡死时无限轮询 | 低 |
| 4-组.23 | PlanInset.vue:27-33 | pvOf 返回 null 时 ensureSub 直接 return 不解绑旧 subOff，订阅挂到自身卸载 | 低 |
| 4-组.24 | panels/PromptPanel.vue:26-35 | 直接 navigator.clipboard，局域网 http 非 localhost 下 undefined 报错无 execCommand 兜底（连 2-组.3） | 中 |
| 4-组.25 | panels/CodePanel.vue:59-62,151-155 | keymap.of([runKey,tabKey]) 追加在 basicSetup 之后，Mod-Enter/Tab 可能被内建 keymap 抢占，「运行」快捷键不触发 · 待确认 | 中·待确认 |
| 4-组.26 | panels/CodePanel.vue:110-143 | run() 在 setPanel(null) 组件卸载后继续写 running/err refs，状态写入无意义 | 低 |
| 4-组.27 | CatalogEditor.vue:56-77 | GLTFLoader.load 无 timeout/abort，切项目仅靠 seq 丢结果不取消请求 | 低 |
| 4-组.28 | Home.vue:177-183 | mcpHtml 用 v-html 渲染服务端 config，转义了 &<> 但信任边界完全在服务端（低风险记录） | 低 |

排除项（已复核不成立，避免误报）：cards 组件层 relay() 同式重复（studio 卡片纯渲染不 emit act）；CardEngine.COLS/TYPES 等被内部使用；server 端 routes 全部端点均有 client 消费；split-glb 的 `<20` 防护确认存在。

## 5. 注释描述不符（25 项）

### 服务端（5 项）

| # | 位置 | 问题 | 严重度 |
|---|---|---|---|
| 5-服.1 | lib/split-glb.js:7 | 头注承诺产出 `<base>__rest.glb`，实现明确「不做剩余部分，原文件保持不变」（旧行为残留） | 低 |
| 5-服.2 | mcp/tools.js:48-55（对照 helpers.js:8-15） | 工具编号清单漏 5 个 catalog 工具（export/publish/select/refresh/get_selection） | 低 |
| 5-服.3 | lib/option-schema.js:12 | 「用在两处」与实际不符——发布校验只用 normalizeOptionType，OPTION_TYPE_FIELDS/optionOwns 在 server 侧仅被 stripExtraOptionKeys 消费，注释把客户端职责写进了服务端口径 | 低 |
| 5-服.4 | lib/catalog-types.js:41 | 「MCP 校验时用兜底表」与实际不符——校验始终走异步 resolveCatalogTypes，fallbackTypes 只做展示字段 | 低 |
| 5-服.5 | lib/ws-hub.js:20 | close_extra 协议注释少列 keptPageId/ts 两个字段 | 低 |

### 客户端模块层（8 项）

| # | 位置 | 问题 | 严重度 |
|---|---|---|---|
| 5-模.1 | engine/cards.js:5 vs :11-13 | 头注自相矛盾：说 studio 不挂 window.CardEngine，又说由（不存在的）engine/index.js 挂载 | 低 |
| 5-模.2 | engine/cards.js:339 | 注释引用 useCards.run 的 _defaultToggle 分支——studio 的 useCards 刻意不实现 run | 低 |
| 5-模.3 | engine/cards.js:250 | 「避免外部解构后 this 丢失」与实现不符（decorate 本就不依赖 this） | 低 |
| 5-模.4 | attrs-yaml.js:47 | 「留最近 200 条」实为超限全清（非 LRU） | 低 |
| 5-模.5 | stores/index.js:8-11 | 「S 不持有任何状态」——set 陷阱实际会把未知 key 长期写进 project store | 低 |
| 5-模.6 | ws-client.js:59 | 「锁是纯前端状态，切项目不需要补拉」——openProject 每次都 loadLock 清锁，注释口径过时 | 低 |
| 5-模.7 | engine/plugin-engine.js:131-132 | 「下一次 loadGlb 会重新 fetch」强于实现保证（存在 4-模.16 竞态窗口） | 低 |
| 5-模.8 | engine/plugin-preview.js:349-351 | 解析失败兜底注释未提示 parsed.value 保留键可覆盖 mock 状态字段的风险 | 低 |

### 组件层（12 项）

| # | 位置 | 问题 | 严重度 |
|---|---|---|---|
| 5-组.1 | App.vue:129 与 :30-35 | 「点一下 = 以当前内存为准重置基线」实际是打开漂移弹窗走向发布（连 4-组.2） | 中 |
| 5-组.2 | PluginStage.vue:329 | lastCode 注释「软重渲不再打服务端」——变量从未被读取 | 低 |
| 5-组.3 | PluginStage.vue:900 | 提示「离地高度可为负（低洼）」但 clamp 到 [0,10] 且 input min=0，负值不可达（连 2-组.5） | 中 |
| 5-组.4 | RightPanel.vue:13-15 | 「优先 1180px」实际 PANEL_W.code 是 min(1240px, 100vw-140px) | 低 |
| 5-组.5 | style.css:1739 | 「发布确认弹窗 v2：独立组件」实际内联在 App.vue/CatalogEditor.vue，无独立组件 | 低 |
| 5-组.6 | cards/CardView.vue:1-9 | 按 home 口径描述「全屋/房间/单设备」三态——studio 只有单实例 | 低 |
| 5-组.7 | ModelPreview.vue:14 | info 注释暗示展示统计，模板从未呈现 | 低 |
| 5-组.8 | PlanInset.vue:6 | 「仅渲染/状态/样式切换时重画一次」——实现还有 ResizeObserver 触发 | 低 |
| 5-组.9 | PluginStage.vue:25 | 「view/screenshot 参数可临时指定其他视角」——viewportApi.setView 持久写 view.value，并非临时 | 低 |
| 5-组.10 | Home.vue:203-204 | 「复制实现统一走 lib/clipboard」——PromptPanel 直接 navigator.clipboard | 低 |
| 5-组.11 | PluginStage.vue:35-36 | 「纯前端状态（S.lock）」——锁实际在 ui store，S.lock 只是兼容 Proxy，出处描述错误 | 低 |
| 5-组.12 | CatalogEditor.vue:106-118 | 「selecting 抑制 watch 重复加载」——selecting 在 await nextTick 后即复位，之后 loadSel 期间 watch 已恢复（靠 loadSeq 兜底） | 低 |

## 6. 文档描述不符 / 引用错误（25 项）

| # | 位置 | 问题 | 严重度 |
|---|---|---|---|
| 6.1 | README.md:15,106,116（3 处） | 「44 个工具」实际逐个数 `server.tool(` = **46 个**（tools-config 4、tools-catalog 11、tools-lock 3、tools-models 8、tools-preview 11、tools-projects 7、tools-publish 2） | **高** |
| 6.2 | MCP-ARCHITECTURE.md:3,8,86 | 同样写 44 个；且自文算术矛盾——纯服务端逐行相加 = 24（标题写 23），正确口径 24 纯服务端 + 16 纯前端 + 6 协作 = 46 | **高** |
| 6.3 | MCP-ARCHITECTURE.md:41-54 | 纯前端工具表漏 `studio_card_screenshot`（tools-preview.js:219-250，ws-client.js:506 有对应执行器） | 中 |
| 6.4 | MCP-ARCHITECTURE.md:13 | 「前端 18 个执行器」实际 handlers 清点 = **19 个** | 中 |
| 6.5 | README.md:118-155 | 工具一览表只列 33 个：**catalog 域 11 个工具全部缺失**，另缺 studio_card_screenshot、studio_delete_models——与自己的「44 个」总数自相矛盾 | 中 |
| 6.6 | scripts/push-image.sh:7-8 | 注释命令 `npm run push:image:arm64/push:image:public`——实际脚本名是 `image:nas`/`image:public`（home/automation 项目同款问题再现） | 中 |
| 6.7 | scripts/push-image.sh:36 | 报错提示「npm run push:image:*」按提示执行必然 npm 报错 | 中 |
| 6.8 | scripts/push-image.sh:13 | 示例「IMAGE 镜像名，如 ha-3d-home」应为 ha3d-plugin-studio（沿用别项目名） | 低 |
| 6.9 | server/index.js:1 | 头注「npm start → …」根 package.json 无 start script，应为 `npm run serve` | 低 |
| 6.10 | server/index.js:47,60 | 「先执行 npm run client:build」——根与 client 的 package.json 均无此 script，实际是 `npm --prefix client run build`（README 1.2 写对了，代码注释写错） | 低 |
| 6.11 | server/lib/config.js:48 | 注释引用不存在的 `studio_write_project` 工具（配置写入工具是 studio_sync_config） | 低 |
| 6.12 | server/mcp/tools-lock.js:3 | 「见 client/src/store.js 的 applyLock」——store.js 不存在（实际在 stores/index.js:102 转发到 stores/ui.js:115） | 低 |
| 6.13 | server/mcp/helpers.js:6 | 「详见 README『GLB 处理边界』」——README 无该章节，实际在 MCP-ARCHITECTURE.md:71 | 低 |
| 6.14 | server/lib/ws-hub.js:5-6 | 头注「选第一个连上的前端，断开后自动改用下一个」——实际 pick/pickPage 是页面级打分（焦点 4 > 可见 2 > lastSeen > 最近连接），README 与 MCP-ARCHITECTURE 的口径都对，唯独 ws-hub 自己的头注是旧版 | 中 |
| 6.15 | server/mcp/helpers.js:9-17 | 目录清单漏 sync_config 工具、**整行遗漏 mcp/tools-catalog.js**（11 个工具的域文件） | 低 |
| 6.16 | server/mcp/tools.js:19-54 | 编号工具清单止于 27，漏 5 个 catalog 工具（连 5-服.2） | 低 |
| 6.17 | server/mcp/tools.js:34 | 「家具包请用 28」——清单无编号 28，studio_delete_catalog_items 是 27 | 低 |
| 6.18 | server/mcp/tools-models.js:1 | 头注列 7 个工具实际注册 8 个（漏 studio_delete_models） | 低 |
| 6.19 | server/mcp/tools-projects.js:1-3 | 头注列 6 个实际注册 7 个（漏 studio_set_project_type） | 低 |
| 6.20 | server/mcp/tools-catalog.js:5-11 | 头注「四类能力 + 附 2」共列 6 个，实际注册 11 个 | 低 |
| 6.21 | README.md:70-71,90 + docker-compose.yml:20-21 | 发布目标示例统一写 ha-3d-home → **:8099**，ha-3d-home 实际默认 **8077**（studio 侧 DEFAULT_REMOTE_HOST 也是 8077），照抄示例连不上 | 中 |
| 6.22 | README.md:89 + client/src/ws-client.js:29 | README 宣称 PORT 可配置（默认 8098），但前端 WS_URL 写死 :8098——改 PORT 后 HTTP/MCP 正常而 WS 中继全断，文档未提示此限制 | 中 |
| 6.23 | README.md:49 | 「完整示例，与仓库版本一致」实际是公开镜像变体（image: docker.cnb.cool/... 无 build:），与仓库 compose（build: .）不一致 | 低 |
| 6.24 | server/mcp/sse.js:9 | 「由 mcp-tools 的 wrapToolActivity 广播」——不存在 mcp-tools 模块，实际在 mcp/helpers.js | 低 |
| 6.25 | README.md:26-27 | 五项目表格 ha-3d-home 与 ha3d-plugin-studio 两行都标「（本项目）」（复制残留） | 低 |

其余核对一致项：README 1.2 本地开发命令、Docker 链路（PORT/HA3D_STUDIO_DATA_DIR/EXPOSE/CMD 挂载与 config.js 完全一致）、/api/health 与 /api/mcp-config 行为、MCP 架构主干（hub.call 中继口径、GLB 边界、执行器名）、index.js 路由挂载注释、push-image.sh 参数面、lib 交叉引用（prepareExportZip/publishProject/splitGlb/fixGlbMaterials 等全部存在）、前端核心头注抽查。

## 7. 测试缺口 + 新增用例清单

### 7.0 现状评估

- **全项目零测试**（无 tests/ 目录，根与 client 的 package.json 均无 test script）。
- **服务端 `server/lib/` 全部 CommonJS**、零浏览器耦合，`createRequire(import.meta.url)` 直接可测（与 automation 项目 `mcp-helpers.test.mjs` 同构）。
- **split-glb.js 与 fixglb.js 是纯 Node Buffer 解析，完全不依赖 three.js**——构造最小 GLB（12 字节头 + JSON chunk + BIN chunk）即可驱动全部分支，应作为首批落地。
- **客户端 ESM 有一个独特障碍**：client/src/ 用 Vite 风格**无后缀相对 import**（`./math`），Node 原生加载报 ERR_MODULE_NOT_FOUND——需经 `--import ./tests/resolve-js.mjs` 注册补全 `.js` 后缀的 resolve loader（评审时已实测可行，且 `--import` 会被 `node --test` 工作进程继承）。
- plan-draw.js 强 DOM/canvas 耦合，几何与绘制同函数内不可纯测；其唯一纯逻辑 `clamp` 由 engine/math.js 覆盖即可。
- 临时数据目录环境变量是 **HA3D_STUDIO_DATA_DIR**（区别于 home 的 HA3D_DATA_DIR），且必须在 require('config') **之前**设置（DATA_DIR 模块加载时固化）。
- package.json 建议补：`"test": "node --import ./tests/resolve-js.mjs --test tests/*.test.mjs"`（Node 22 目录参数不可用，沿用姊妹项目 glob 写法，已验证）。

### 7.1 P0 用例清单（10 组，防回归核心）

| # | 目标模块 | 用例要点 | 前置 | 文件 |
|---|---|---|---|---|
| P0-1 | server catalog-schema | ITEM_ID_RE 合法性；slugOf 去后缀+非法字符；uniqueId 碰撞递增 `_2`；itemDef 缺省尺寸/大小写 type；validateCatalog error/warn 分级（空名/空列表/分类越界/模型不存在/unused）；checkItems strict 降级；buildCatalogManifest 只出引用模型 + bumpVersion 边界 | 无 | tests/catalog-schema.test.mjs |
| P0-2 | field-schema（server+client） | splitList 数组/字符串/中英文逗号/去空；normalizeFieldType 未知→text；normalizeEnumValues 去重；**双实现同口径对比** | client 侧需 loader | tests/field-schema.test.mjs |
| P0-3 | option-schema（server+client） | normalizeOptionType bool→checkbox/未知→text；optionOwns 类型→字段表；stripExtraOptionKeys 按类型删脏键；双实现同口径 | client 侧需 loader | tests/option-schema.test.mjs |
| P0-4 | client config-diff | styles 按 id 匹配顺序无关；options 按 key、类型特有键归零；fields domains/enumValues 排序后比（集合语义）；数值 `"0.3"`==0.3；attributes YAML 归一化后比；brief 截断；pluginKind 决定是否比 z/labelOffset | loader | tests/config-diff.test.mjs |
| P0-5 | client attrs-yaml | normalizeAttrsYaml CRLF/行尾空格/对象→JSON；parseAttrsYaml 顶层数组/标量→error、语法错误带行号、缓存命中同引用 | 无 | tests/attrs-yaml.test.mjs |
| P0-6 | server split-glb | parseGlb magic/version/缺 JSON chunk 抛错；readAccessor 四种 componentType；splitGlb 全拆/空节点跳过/文件名去重 `__2`；splitGlbOne 找不到节点/无网格抛错；世界矩阵烘焙与法线逆转置；材质重映射；产物可再 parse | GLB fixture helper | tests/split-glb.test.mjs |
| P0-7 | server fixglb | fixMaterials 幂等；过暗 gamma 提亮/纯黑不动/有贴图不动；metallic>0.05→0；roughness<0.7→0.7；移除 KHR 压暗扩展且清空 extensions；writeGlb 4 字节对齐；changed/problems/notes | 同 fixture | tests/fixglb.test.mjs |
| P0-8 | client lib/normalize | plugin.id 恒等 proj.id；opening→device；background→type=bg；catalog 分支提前返回；options 删脏键补 choices；fields domains 字符串→数组；delete snapshot；幂等 | loader | tests/normalize.test.mjs |
| P0-9 | client lib/guards | denyWhenLocked 未锁 false/已锁 true 且 2.5s 只 toast 一次（注入假 ui store） | loader + pinia | tests/guards.test.mjs |
| P0-10 | client lib/route-core | syncHash 有/无 id 写 `#/project/<id>`、相同不重写；routeFromHash 合法 id/`#/`→null/非法字符 | location shim | tests/route-core.test.mjs |

### 7.2 P1 用例清单（10 组，补充覆盖）

| # | 目标模块 | 用例要点 | 前置 |
|---|---|---|---|
| P1-1 | server project-ops | createProject 三种 kind 默认结构/id 前缀/非法 kind/name 截断 60；copyProject 深拷贝、id 换新、models 复制、name 跟随 | 临时目录 |
| P1-2 | server plugin-pkg | buildPluginZip 包内 plugin.json/plugin.js/models、无模型不出 models 条目；prepareExportZip 注入后校验、catalog 拒绝、error 抛 INVALID、bump | 临时目录 + JSZip 读回 |
| P1-3 | server catalog-pkg | buildCatalogPackage 只打引用模型/去重/item.json 结构/validateCatalog 闸门；prepareCatalogExport 非 catalog 拒绝 | 临时目录 |
| P1-4 | server ws-hub | groupPages 按 pageId 归组；pageScore 焦点>可见；pickPage 挑优；broadcast/notify 计数与 readyState 过滤 | 假 client 注入 |
| P1-5 | server remote-install | postInstallZip 拼 URL/请求头/非 ok 翻译/404 405 提示/**200 但非 {ok:true} 判失败**；savePublishedVersion 写 version 删 models | mock fetch + 临时目录 |
| P1-6 | server config | safeId/safeFile 边界；normalizeProject opening→device；assertPublishTarget 主机/密钥正则；atomicWrite 原子性；safeRemove 降级 | 临时目录（require 前设） |
| P1-7 | client engine/mock-ha | domainOf 无点→sensor；define 各域默认值；setState 合并+emit；isOn 仅 on/open/opening/true；on 取消函数、单监听出错不影响其他；guessEntityId 驼峰→下划线 | 无 |
| P1-8 | client engine/project-config | 项目配置覆盖代码声明；_baseline 深拷贝剥函数；同 id 样式保留渲染函数；背景样式借首个代码样式函数；字段按 key 覆盖 | 无 |
| P1-9 | client stores 纯逻辑 | 参照 automation client-store.test.mjs：normalize 派生、锁状态、toast 文案 | loader + pinia + localStorage shim |
| P1-10 | client engine/plan-draw 边界 | drawPlan(null)→false；pv 无 planInfo/未 ready→false；ready 无 planSymbol→画提示返回 true（真几何不做） | loader + window/canvas shim |

---

## 附：处理顺序建议

1. **P0 五项真 bug**（半天量级，全部实读复核 ✅）：
   - 4-模.1 双重 update（删一行显式 updateAll，注意确认无「非 setEntity 路径依赖这次显式调用」的暗依赖）
   - 4-模.2 shortId 样式串味（codeById 改用完整 id 或保序查找；顺带评估 restoreStyle 就地改写改复制写法）
   - 4-服.1 `w.message||w.text`→`w.msg`（一行修复）
   - 4-组.1 ModelPreview failed 分支复位 loading（一行修复，4-组.19 CatalogEditor 同款顺手修）
   - 4-组.3 CodePanel.load 竞态令牌（seq 令牌范式，同 CatalogEditor.loadSeq）
2. **发布链路修复**：4-服.3（publish 传真实枚举 types）、4-服.4（fetch 加 AbortSignal.timeout）、4-服.5（删除原子化 + safeRemove 统一）、4-模.9/4-模.10（下载延迟 revoke、openProject 传 throwOnError）。这条链直接关系「AI 生成 → 发布到 home」主业务。
3. **第 7 类测试基建**：按 P0 清单建 tests/（先立 GLB 两个纯 Node 用例 + schema/diff 纯函数组），补 resolve-js loader 与 test script；修 bug 时同轮固化回归用例（4-模.1/4-模.2/4-服.1 各配一条）。
4. **GPU/资源泄漏三连**：4-模.5（thumb dispose）、4-模.6（three-host _disposeObject 补全贴图清单）、4-模.22（plane 纹理复用）+ 4-组.20（ModelPreview clearModel dispose）——studio 是长时间开着反复 respawn/拆模型的工具页，泄漏影响最直接。
5. **文档全面纠错**（6.1-6.25，低风险文本修正）：工具数 44→46 与完整工具表（补 catalog 域 11 个）、push-image.sh 脚本名、8099→8077、ws-hub 头注、代码内 6 处引用错误顺手修。
6. **第 1、2 类顺手清理**：死代码 29 项（1-模.8 rebaseline 与 4-组.2 功能错位二选一：要么接上按钮要么删实现，先向用户确认预期行为）；碎片按「先收敛 server 打包双实现（2-服.1/2/3）与 GLB 文案常量（2-服.10）」推进。
7. **结构性重构**（建议单独分轮，每轮全量验证）：3-服.1（ws-hub 状态收口 + 解 sse↔hub 双向耦合）、3-服.3（sync_config 落盘职责收归服务端）、3-服.2（跨端枚举改共享 JSON 或构建期校验）、4-服.10（GLB 处理移出事件循环或加 worker）、3-组.1（PluginStage 930 行拆分）。
