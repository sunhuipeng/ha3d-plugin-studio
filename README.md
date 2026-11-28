# ha3d-plugin-studio

> 🔗 项目介绍主页（功能演示、截图）：<https://sunhuipeng.github.io/ha3d-site/>
> 📦 仓库地址：<https://gitee.com/sunhuip/ha3d-plugin-studio.git>

图形化的 [ha-3d-home](../ha-3d-home) 3D 插件开发台：在浏览器里创建插件项目、装配模型、绑定实体、实时预览，并通过内置 **MCP Server** 让 AI 助手（如 WorkBuddy）全流程读写与验证——从一句话需求到可安装的插件压缩包。

配套的 WorkBuddy 技能（独立仓库）：**<https://gitee.com/sunhuip/ha3d-skill.git>**。

> 插件最终效果的决定性因素是提示词质量与参考图片质量。AI 生成的初版不符合要求时，可以多轮对话、针对性修改，直至满意。

## 目录

- [一、快速开始](#一快速开始)：五个项目的关系、本地开发、Docker 部署（完整 compose 示例）、镜像
- [二、MCP 与 AI 开发](#二mcp-与-ai-开发)：46 个工具清单
- [三、参考与维护](#三参考与维护)：相关文档、开源协议、更新维护

---

## 一、快速开始

### 1.1 五个项目的关系

| 项目 | 仓库地址 | 作用 |
|---|---|---|
| **ha-3d-home** | <https://gitee.com/sunhuip/ha-3d-home.git> | 运行时：跑起来的 3D 可视化服务，2D 编辑 + 3D 展示 + HA 全代理，插件与家具的宿主 |
| **ha3d-plugin-studio**（本项目） | <https://gitee.com/sunhuip/ha3d-plugin-studio.git> | 插件工坊：可视化开发 / 预览插件的编辑器，做设备插件、背景插件、家具项目，做好后一键发布到 home |
| **ha3d-skill** | <https://gitee.com/sunhuip/ha3d-skill.git> | AI 技能包：给 AI Agent 用的开发技能（含 studio 的 MCP 工具说明），让 AI 能按规范开发插件 |
| **ha3d-app** | <https://gitee.com/sunhuip/ha3d-app.git> | Android 壳：WebView 承载展示页，提供全屏 / 遥控按键转发 / 服务器地址设置等原生能力 |
| **ha3d-automation** | <https://gitee.com/sunhuip/ha3d-automation.git> | 居控中枢：独立于 HA 原生的自动化执行服务，常驻自动化 + 动作与场景（影子 / 正式版本），经服务端代理供 home 展示与触发 |

典型工作流：在 **studio** 里开发 / 预览插件或家具 → 一键发布到 **home** 安装使用；想让 AI 帮你写插件，给它装 **skill** 即可按同一套规范产出；手机 / 电视端用 **app** 壳打开 home 展示页；复杂自动化逻辑在 **automation** 里编写验证，发布正式版后在 home 快捷操作里勾选触发。

### 1.2 本地开发

```bash
npm install                     # 服务端依赖
npm --prefix client install     # 前端依赖
npm --prefix client run build   # 构建前端（Vue3 + Vite，产物 client/dist）
npm run serve                   # 启动服务 → http://localhost:8098
```

前端开发模式（可选）：`npm --prefix client run dev`（Vite dev server）。服务端热重启：`npm run watch`。

发布到 ha-3d-home 前需该服务在线，并在 studio 设置里填好主机地址与安装密钥。

### 1.3 Docker 部署（完整 compose 示例）

仓库自带 `docker-compose.yml`（`build: .` 本地构建）。下面是一份**公开镜像变体**，把 `build` 换成 `docker.cnb.cool/...` 镜像，其余端口、数据卷与环境变量与仓库版本一致；不需要的项直接删掉即可：

```yaml
services:
  ha3d-plugin-studio:
    image: docker.cnb.cool/sunhuipeng/ha3d-images/ha3d-plugin-studio:latest
    # 然后 docker compose pull && docker compose up -d
    container_name: ha3d-plugin-studio
    restart: unless-stopped
    ports:
      - "8098:8098"                 # 编辑台 + MCP 同端口（/mcp/sse）
    volumes:
      - ./data:/data                # 插件项目（projects/）+ 全局配置（config.json），升级镜像不丢
    environment:
      NODE_ENV: production          # 生产模式
      PORT: 8098                    # 容器内监听端口，与 ports 映射右侧一致
      HA3D_STUDIO_DATA_DIR: /data   # 数据目录挂载点
      # DEBUG: "mcp,ws"             # 可选：打开 MCP 会话 / WS 连接日志，默认静默
      #
      # MCP 接入地址：http://主机IP:8098/mcp/sse （WorkBuddy 里添加这个地址即可）
      # 发布目标：在页面设置里填 remote.host：
      #   Mac/Windows 容器访问宿主机上的 ha-3d-home → http://host.docker.internal:8077
      #   Linux      容器访问宿主机上的 ha-3d-home → http://宿主机内网IP:8077
      #   Linux 也可在 compose 里加：extra_hosts: ["host.docker.internal:host-gateway"]
    mem_limit: 256m                 # GLB 拆分 / 打包时会多吃一些内存
```

启动与更新：

```bash
docker compose pull && docker compose up -d   # 用现成镜像时更新到最新版
```

要点：

| 项 | 说明 |
|---|---|
| 端口 | `8098`（编辑台 + MCP 同端口） |
| 数据卷 | `./data:/data` —— 插件项目与全局配置，升级镜像不丢 |
| 健康检查 | `GET /api/health`（如需自动探活可在 compose 里加 `healthcheck`） |
| 环境变量 | `PORT`（默认 8098）、`HA3D_STUDIO_DATA_DIR`（容器内 `/data`）、`DEBUG`（可选）。注意：前端 `WS_URL` 写死 `:8098`，改 `PORT` 会让 HTTP/MCP 正常但 WS 中继全断；部署请保持 8098 或连同前端一起改后重建 |
| 发布到 home | 容器内访问宿主机 ha-3d-home（默认 `:8077`）：Mac/Windows 填 `http://host.docker.internal:8077`，Linux 填 `http://宿主机内网IP:8077` |

### 1.4 公开镜像（CNB）

公开镜像仓库：<https://cnb.cool/sunhuipeng/ha3d-images>（打开后点顶部「**制品**」查看全部镜像与 tag）。无需登录即可拉取，amd64 + arm64 多架构：

```bash
docker pull docker.cnb.cool/sunhuipeng/ha3d-images/ha3d-plugin-studio:latest
```

用公开镜像部署：删掉 compose 里的 `build: .`，把 `image:` 改成 `docker.cnb.cool/sunhuipeng/ha3d-images/ha3d-plugin-studio:latest`，再 `docker compose up -d`（首次自动拉取）。端口 `8098`、数据卷 `./data`、环境变量沿用自带 compose，升级镜像不丢数据。

---

## 二、MCP 与 AI 开发

### 2.1 MCP 能力（46 个工具）

服务内置 MCP Server（SSE 传输），连接地址：

```
http://localhost:8098/mcp/sse
```

在 WorkBuddy 等支持 MCP 的客户端中添加该地址即可。启动页右下角的 **⛓ MCP 接入** 按钮会展示 `mcpServers` 配置供一键复制 —— 这份 JSON 由服务端 `GET /api/mcp-config` 拼装（端口取启动时的 `PORT`、主机名取请求 Host；开发模式下前端在 Vite 端口，接口会自动换回服务端口），客户端不写死任何端口。

> 46 个工具各自的实现归属（24 纯服务端 / 16 纯前端 / 6 前后端协作）见 [MCP-ARCHITECTURE.md](./MCP-ARCHITECTURE.md)。

工具一览（按用途排列）：

**配置读取**

| 能力 | 说明 |
| --- | --- |
| `studio_get_project` | 一站式读取全部配置（属性 / 字段 / 样式 / 部件 / 提示词 / 快照状态），开工第一步 |
| `studio_get_code` | 读自定义代码（唯一的信息入口） |
| `studio_write_code` | 提交代码：语法体检 → 落盘 → 前端实时重建渲染 |
| `studio_sync_config` | **配置写入**：传最终版 `styles` / `fields` 清单 → 整表替换前端样式 / 字段 tab 的数据 + 落盘 `project.json`，传什么就是什么。不合并、不留删除标记：清单里没有的旧条目即删除（代码里仍声明也不会复活）。落盘是主目标：页面重渲染失败也照样写入（原因在 `hint` / `warn`）。返回 `diff`（落盘前后增删）+ `parity`（tab 实际值 vs 磁盘 JSON）。未传的维度（只传 styles 时）保持不动 |
| `studio_lock_config` | **锁定配置（人机互斥）**：编辑页左侧浮层里的输入控件转只读，避免 AI 改配置的同时用户手改互相覆盖；纯前端状态，用户刷新页面即自动解锁。可选 `note` 说明锁的用途 |
| `studio_unlock_config` | 解锁配置，把编辑权交还用户 |
| `studio_get_lock` | 查当前锁状态（是否锁着、谁锁的） |
| `studio_render` | 立刻重新渲染：重跑插件代码 + 按当前配置合并后重建场景，返回样式 / 实体 / 参数实际取值。只重渲不写盘；`refreshConfig:true` 先从服务器重读配置，`view` 可套用视角预设 |
| `studio_list_projects` | 列出所有项目（id / 名称 / 类型 / 模型数） |
| `studio_create_project` | **新建项目**：传 `name` + `kind`（device / background / catalog，创建后不可改），返回新项目 id；默认立即在编辑页打开，纯服务端实现、不要求页面在线 |
| `studio_copy_project` | **复制项目**：深拷贝配置 + `models/` 目录，返回副本 id；默认只刷新项目列表、不切走当前页面 |
| `studio_set_project_type` | **改 type**（新建项目默认 `switch`，忘改类型就用它）：传 `type`（含 `door` / `window` / `furniture`）；`type:furniture` 可带 `ftype` 家具分类，切走其它 type 自动清掉 `ftype`。`kind` 创建后不可改（背景 / 家具包不支持），默认让编辑页刷新；若 `plugin.js` 里写死了 `register.type` 需同步改代码 |
| `studio_where` | 当前编辑页停在哪：启动页（`page:"home"`）/ 项目编辑页（返回 `projectId`）/ 没打开页面（`"none"`），判断依据是 URL 路由 `#/project/<id>`；`tabs` 列出每个标签页的 `clientId` / 可见 / 聚焦 |
| `studio_single_window` | **单窗口收敛**：同时开着多个标签页时，MCP 操作会在它们之间乱跳。先问一遍所有连接「谁可见/有焦点」，挑一个保留（有焦点 > 可见 > 最近连上，可用 `keepClientId` 指定，`projectId` 限定范围），其余前端收到关闭指令后自动断开中继并关掉页面；不认指令的旧页面由服务端兜底断开。`dryRun` 只列计划 |
| `studio_open_project` | 让编辑页切换到指定项目（URL 直跳） |
| `studio_view` | 转模型 / 移模型、转相机 / 平移 / 缩放（先摆姿态再出图） |
| `studio_screenshot` | 按预设视角（iso / front / top…）截图 |
| `studio_card_screenshot` | 截控制卡预览（DOM → PNG，低频，只核布局；卡内元素状态由人验收） |
| `studio_set_entity` | 给绑定实体推状态，验证「状态变化 → 造型变化」 |
| `studio_click` / `studio_label` | 模拟点击设备 / 读取状态标签 |
| `studio_set_style` | 切换样式，验证多造型 |
| `studio_set_option` | 调节样式参数取值（等价拖左下卡片滑条）：改 `options[].def` 后重跑代码出图，返回改前/改后值 + 引擎实际吃到的 `ctx.options`；不传 `key` 只读当前参数值，供 AI 自动核验参数效果 |
| `studio_upload_model` | 上传 GLB 模型到项目模型库 |
| `studio_list_models` | 列出当前项目的模型：大小、更新时间、代码引用条数、HTTP URL（不解析 GLB 内容） |
| `studio_get_model` | 返回该 GLB 的**完整 `url` 路径** + 字节数 / 魔数校验；AI 把 `url` 拼到 MCP 服务器地址后自行下载，节点树、顶点、包围盒、尺寸、材质明细由 AI 下载后用 Python / Node.js 直接解析（零依赖，不引 three.js 等第三方库）。MCP 不写本机文件 |
| `studio_split_model` | 按顶层节点把 GLB 拆成多个独立部件模型（顶点已烘焙世界变换，**服务端执行**） |
| `studio_delete_model` | 删除**插件项目**的模型文件，并返回仍在引用它的代码行；家具包请改用 `studio_delete_catalog_items` |
| `studio_delete_models` | 批量删除**插件项目**的模型文件（家具包请改用 `studio_delete_catalog_items`） |
| `studio_rename_model` | 重命名模型文件，并返回仍在用旧文件名的代码行 |
| `studio_fix_model_materials` | 修复 GLB 材质发黑（sRGB 未转 / metallic 偏高 / roughness 偏低 / 压暗扩展）；**原地改写不留备份**（幂等可反复跑），`dryRun` 只体检 |
| `studio_get_runtime` | 运行期体检：渲染错误、当前样式与参数实际取值、实体状态、引擎实例数、浏览器控制台报错（含被引擎吞掉的 `update` 异常） |
| `studio_reload` | 刷新编辑页（加载新构建） |
| `studio_export_project` | 导出插件压缩包（zip 以 base64 放在返回的 `zipBase64` 字段，不落盘、不改版本号）。返回里的 `configDrift` 是「配置 vs 快照」的差异（不阻断导出） |
| `studio_publish_project` | 发布到 ha-3d-home（远程安装 + 版本号写回）。返回里的 `configDrift` 同上 |

**家具包项目（`kind:catalog`）**

| 能力 | 说明 |
| --- | --- |
| `studio_list_catalog_items` | 只返回 `items` 数组（每项全量属性 + `modelFile`），不解析 GLB、不附带额外顶层字段 |
| `studio_get_catalog_item` | 单件详情：全量属性 + 模型文件信息（含 `model.url` 下载地址，AI 自行下载，MCP 不写本机文件） |
| `studio_set_catalog_item` | 全量属性覆盖：单件整条替换，或整张清单替换（`merge=true` 才增量合并） |
| `studio_upload_catalog_model` | 上传本机 GLB（可多个）+ 同时写好右侧属性配置 |
| `studio_delete_catalog_items` | 删家具：按 `itemIds` 移除条目，默认连模型文件一起删并同步 `catalog.items`；删单件也用它 |
| `studio_get_catalog_types` | 读取分类枚举（代理 home 的 `/api/catalog`）及当前包各分类使用统计 |
| `studio_select_catalog_item` | 点选清单条目并等 GLB 真正进场景，返回实测包围盒与相机状态（纯前端 UI 状态，不落盘） |
| `studio_get_catalog_selection` | 读取当前预览的家具条目（纯前端，不落盘） |
| `studio_refresh_catalog` | 让前端重扫 `models/` 目录重建清单（服务端触发 + 前端执行） |
| `studio_export_catalog` | 导出家具包 ZIP（base64 放在 `zipBase64`，不落盘、不改版本号） |
| `studio_publish_catalog` | 发布家具包到 ha-3d-home（远程安装 + 版本号写回） |

> 项目 id 可省略：自动使用当前打开了编辑页的项目。截图 / 写码立即运行等前端中继工具依赖浏览器打开着编辑页。
> **同时开了多个标签页时，先 `studio_single_window` 收敛成一个再动手** —— 否则截图、调参、写码可能落到不同标签页，看到的画面和代码对不上。

---

## 三、参考与维护

### 3.1 相关文档

- ha-3d-home：[主项目 README](../ha-3d-home/README.md)、[插件 API 权威口径 PLUGIN-DEV.md](../ha-3d-home/PLUGIN-DEV.md)
- MCP 实现归属：[MCP-ARCHITECTURE.md](./MCP-ARCHITECTURE.md)
- **WorkBuddy 技能（独立仓库，以此为准）**：<https://gitee.com/sunhuip/ha3d-skill.git> —— 完整开发流程（环境检查 → 锁项目 → 拉配置/代码 → 配置项同步 → 生成代码并验证 → 解锁）+ MCP 工具完整清单 + 背景插件规范；安装见仓库内 `README.md`

### 3.2 开源协议

本项目（含 ha3d-plugin-studio 与其配套主项目 ha-3d-home）基于 [PolyForm Noncommercial 1.0.0](LICENSE) 协议开源：

- ✅ **免费使用**：个人使用、学习研究、兴趣爱好项目等一切非商业用途完全免费
- ✅ **自由二次开发**：可以修改源码、基于本项目做二次开发、分发衍生版本
- ❌ **禁止商用**：不可出售、出租、付费分发本项目或基于它的作品，不可付费托管 / SaaS 化，不可用于任何商业目的
- ❌ **衍生项目同样禁止商用**：基于本项目二次开发的项目必须同样遵循本协议，也不能拿来卖钱或商用
- 💼 **商用授权**：确有商业使用需求，请单独联系作者获得商业授权
- 📋 **传递义务**：把本项目（或其衍生版本）提供给任何人时，必须同时附上本协议文本或其链接

> 协议要点为便于快速理解的中文摘要，法律效力以 [LICENSE](LICENSE) 中的英文原文为准。

### 3.3 更新与维护

本项目由作者**提供思路与需求 + AI Agent 全程开发**完成。项目维护需要消耗 token（AI 开发成本），因此：

- 在 token 充足的情况下会**持续维护**：修复 bug、跟进 ha-3d-home 引擎变化、打磨开发体验
- 维护节奏取决于可用资源，不承诺固定排期
- 欢迎提 Issue 反馈问题；按本协议提交的 PR 同样以非商业方式共享给所有用户
