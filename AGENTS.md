# AGENTS.md - 智能体协作与开发指南

> 本文档专为接手此项目的 AI 智能体（如 Cursor, Claude Code, Antigravity, Devin, GitHub Copilot 等）设计，旨在帮助新智能体快速理解项目架构、技术栈、核心定制逻辑与开发规范，避免重复排查踩坑。

---

## 1. 项目定位与背景

- **上游原项目**：[gethomepage/homepage](https://github.com/gethomepage/homepage)（官方 `dev` 分支）。
- **当前 Fork 仓库**：`fu5502/my-homepage`。
- **核心二开诉求**：
  原版 Homepage 所有服务（`services.yaml`）和书签（`bookmarks.yaml`）都需要直接在服务器上手动编辑 YAML 文件。本项目在此基础上新增了**内置可视化后台管理（`/admin`）**，允许用户直接在网页端：
  - 增删改查书签（Bookmarks）与分类（Groups）；
  - 增删改查服务（Services）与分组（Service Groups），包括图标、跳转链接、Docker 容器绑定、健康检查、监控组件（`widget`）与列表选项（`options`）；
  - **原地排序保护**：编辑已有书签或服务时保留当前排序位置，不被追加到列表末尾；
  - **可视化拖拽排序**：支持通过拖拽手柄直观调整书签和服务在组内的显示顺序；
  - **原子写与自动备份**：写入配置文件前自动生成 `.bak` 备份文件，并通过 `.tmp` 文件原子重命名，确保配置永不因崩溃损坏；
  - **原生权限复用**：直接接入 Homepage 内置的 `HOMEPAGE_AUTH_*` 登录鉴权，无需额外账号系统。
- **发布与部署模式**：
  GitHub Actions 会在推送至 `main` 分支时自动构建多架构 Docker 镜像（`linux/amd64`, `linux/arm64`）并推送到 GitHub Container Registry：`ghcr.io/fu5502/my-homepage:latest`，主要面向飞牛 NAS（FnOS）、群晖 DSM 或 Linux 服务器，并支持搭配同机 Watchtower 在后台一键拉取更新。

---

## 1.5 项目当前状态基线（2026-12-27）

- **当前分支与基线**：`main` 分支最新功能提交 `e65d14d`（对应镜像 `ghcr.io/fu5502/my-homepage:latest`），GitHub Actions `Tests`、`Lint`、`Fork Docker Build & Push (GHCR)` 均处于绿色通过状态。
- **已落地核心二开能力**：
  - **可视化后台 `/admin`（6 大标签页）**：
    1. `bookmarks`（书签 / 链接）：增删改查、跨分组移动、原地排序保护、HTML5 拖拽排序；
    2. `services`（服务 / 分组）：增删改查、Docker/健康检查、原始 YAML 编辑 `widget`/`options`、拖拽排序；
    3. `site`（站点信息）：页脚与站点元信息配置；
    4. `settings`（基础与背景设置）：分组布局列数上限扩展至 `10` 列、背景模糊/饱和度/亮度内联滤镜实时预览；
    5. `backup`（数据备份）：纯内容快照导出与还原；
    6. `update`（系统更新）：对接同机 Watchtower HTTP API，支持版本对比与一键拉取重建容器。
  - **前端安全脱敏**：`src/utils/config/service-helpers.js` 在输出至客户端前对 `service.ping` 与 `service.siteMonitor` 进行布尔化脱敏，避免内网真实 IP 或拓扑泄露至页面 HTML 与 `__NEXT_DATA__`。
  - **飞牛音乐监控组件（`fnosmusic`）**：支持曲库统计与当前播放条（可选对接 5669 Helper，播放结束自动隐藏，无 Helper 时降级 `play-history`）；具备 `Connection: close` 重试、fresh/stale 双层缓存、`401`/`403` 快速失败并清理缓存、默认 `15000ms` 刷新。
  - **Komari 服务器监控组件（`komari`）**：支持集群概览与单节点（`nodeId`）模式（兼容公开访问与 Bearer Token 私有模式）；单节点内存显示百分比，并在悬停 `title` 提示中展示整数 `used MB / total MB`。
  - **`customapi` 与通用 `Block` 增强**：
    - `src/components/services/widget/block.jsx` 新增 `title` 悬停提示属性与可选 `compact` 单行紧凑模式（`flex-[1.6]` + `text-[10px] leading-5 whitespace-nowrap`）。
    - `src/widgets/customapi/component.jsx` 卡片块（`block`）模式新增 `additionalField` + `separator`（默认 `" / "`）双字段拼接能力；当配置 `field: "ram_used"`、`suffix: "MiB"` 或 `"MB"` 且接口同时返回 `ram_total > 0` 时，自动渲染为与旁边 `CPU` 等宽同字号的**整数百分比**（如 `26%`、`81%`），鼠标悬停 `title` 显示精确 `used MB / total MB`（如 `1545 MB / 5925 MB`），并保留 `highlightValue` 为百分比数值。

---

## 2. 核心架构与二开代码地图

本项目所有自定义二开功能均保持了对官方目录结构的最小侵入：

```
homepage/
├── src/
│   ├── components/services/widget/
│   │   ├── block.jsx                # 通用统计块（新增 title 悬停提示与 compact 单行模式）
│   │   └── block.test.jsx           # Block 组件单元测试
│   ├── utils/config/
│   │   ├── admin.js                 # 核心配置读写工具库（重点）
│   │   ├── admin.test.js            # admin 工具函数的单元测试
│   │   └── service-helpers.js       # 服务配置加载与 ping/siteMonitor 布尔化脱敏
│   ├── widgets/
│   │   ├── customapi/
│   │   │   ├── component.jsx        # 块模式 ram_used/ram_total 百分比+悬停 MB 提示与 additionalField 拼接
│   │   │   └── component.test.jsx   # customapi 组件单元测试
│   │   ├── fnosmusic/               # 飞牛音乐自定义监控组件（重试、双层缓存、401/403 快速失败）
│   │   │   ├── component.jsx / component.test.jsx
│   │   │   ├── proxy.js / proxy.test.js
│   │   │   └── widget.js / widget.test.js
│   │   └── komari/                  # Komari（小鞠探针）自定义监控组件（百分比+悬停 MB 提示）
│   │       ├── component.jsx / component.test.jsx
│   │       ├── proxy.js / proxy.test.js
│   │       └── widget.js / widget.test.js
│   ├── pages/
│   │   ├── admin.jsx                # 可视化管理面板页面（/admin，6 标签页）
│   │   ├── index.jsx                # 首页仪表盘（右下角植入齿轮入口）
│   │   └── api/
│   │       └── admin/               # 后台 API 接口集合（共 8 个路由）
│   │           ├── bookmarks.js     # 书签 CRUD & PATCH 排序
│   │           ├── groups.js        # 书签分类 CRUD
│   │           ├── services.js      # 服务 CRUD & PATCH 排序
│   │           ├── service-groups.js# 服务分组 CRUD
│   │           ├── site.js          # 站点信息配置读写
│   │           ├── settings.js      # 基础与背景/布局设置（含最多 10 列）
│   │           ├── backup.js        # 配置快照导出与还原
│   │           └── update.js        # Watchtower HTTP API 一键拉取更新
│   └── __tests__/
│       ├── pages/api/admin/bookmarks.test.js # 书签 API 测试
│       └── pages/index.test.jsx     # 首页渲染与滤镜测试
├── .github/workflows/
│   ├── fork-docker-publish.yml      # GHCR 镜像构建工作流
│   ├── lint.yml                     # 代码风格检查（Prettier + ESLint）
│   └── test.yml                     # Vitest 单元测试工作流
├── docker-compose.yml               # 飞牛 NAS / 生产部署配置文件（含 Watchtower）
├── .env.example                     # 敏感环境变量模版
├── .npmrc                           # 配置 shamefully-hoist=true 确保依赖解析
├── CLAUDE.md                        # AI 智能体速查规范
└── AGENTS.md                        # 本指南
```

### 核心模块技术细节

#### (1) `src/utils/config/admin.js`

- **读写逻辑**：通过 `js-yaml` 解析并写回 `config/bookmarks.yaml` 和 `config/services.yaml`。
- **备份与原子写**：
  - 写入前调用 `fs.copyFile` 生成 `.bak`。
  - 使用 `fs.writeFile` 写入 `.tmp` 临时文件，确认成功后再 `fs.rename` 替换原文件，防止并发或断电写坏配置。
- **顺序保持（In-place Update）**：
  在 `updateBookmark` 和 `updateService` 中，如果目标分组与原分组一致（`oldGroup === group`），使用 `findIndex` 找到原项目下标并就地替换，保留列表顺序；仅在跨分组移动时才从旧组移除并追加到新组末尾。
- **拖拽排序（Reorder）**：
  `reorderBookmarks({ group, order })` 与 `reorderServices({ group, order })` 接收客户端传递的该组全量名称数组，按新的索引映射重建数组。

#### (2) `src/pages/api/admin/*.js`

- 规范的 RESTful API：
  - `GET`：获取全量列表。
  - `POST`：新增条目。
  - `PUT`：修改条目。
  - `DELETE`：删除条目。
  - `PATCH`：重新排序（接收 `{ group, order: string[] }`）。

#### (3) `src/pages/admin.jsx`

- 包含「书签 / 链接」与「服务 / 分组」两个顶级标签页。
- 对复杂的 `widget`（如 customapi、openwrt 等）和 `options` 字段，采用**原始 YAML 文本框**进行编辑和反序列化，避免表单映射丢失上游未知的自定义字段。
- 支持 HTML5 原生拖拽事件（`onDragStart`, `onDragOver`, `onDrop`），拖拽松开后自动调用 `PATCH` 接口持久化顺序。

---

## 3. 开发环境与命令速查

本项目基于 **Next.js 16** 与 **React 19**，使用 **pnpm** 管理依赖。

> ⚠️ **强制规范**：**切勿使用 npm 或 yarn**，必须使用 `pnpm`。由于 Next.js 16 与 React 19 的包解析机制，根目录必须保留 `.npmrc`（内容为 `shamefully-hoist=true`）。

### 常用命令

| 操作               | 命令                              | 说明                                                  |
| :----------------- | :-------------------------------- | :---------------------------------------------------- |
| **安装依赖**       | `pnpm install`                    | 请确保 `.npmrc` 生效                                  |
| **启动开发服务器** | `pnpm dev`                        | 运行于 `http://localhost:3000`                        |
| **执行单元测试**   | `pnpm test`                       | 执行全量 Vitest 测试                                  |
| **单测指定文件**   | `pnpm vitest run <测试文件路径>`  | 例如 `pnpm vitest run src/utils/config/admin.test.js` |
| **项目生产构建**   | `pnpm build`                      | 检查 Next.js 编译与 standalone 模式                   |
| **代码格式化**     | `npx prettier --write <文件路径>` | **修改代码后必跑**                                    |
| **代码规范检查**   | `pnpm run lint`                   | ESLint 检查                                           |

---

## 4. 关键避坑与代码规范（极其重要）

新智能体在提交代码前，**必须严格遵守以下规范**，否则 GitHub Actions CI 将会挂掉：

### 1. Prettier 与 Pre-commit 检查（CI 硬性约束）

GitHub Actions 的 `Lint` 工作流会运行 `pre-commit`，严格校验 `prettier@3.3.3` 和 `prettier-plugin-organize-imports@4.1.0`：

- **每次编辑任何 `.js`、`.jsx`、`.md`、`.yaml` 文件后，必须在终端执行**：
  ```bash
  npx prettier --write "修改的文件路径"
  ```
- 也可以直接使用 `npx prettier --check "修改的文件路径"` 预先验证是否合规。

### 2. 测试流水线与 Codecov 注意事项

- `.github/workflows/test.yml` 中的 Codecov 上传步骤已设置 `fail_ci_if_error: false`，因为在个人 fork 仓库中未配置 `CODECOV_TOKEN`，无需强求 codecov 上传成功，但 **Vitest 测试本身必须 100% 通过**。
- `src/__tests__/pages/index.test.jsx` 中断言背景滤镜时，应检查元素的 `style.backdropFilter` 属性而非 CSS 类名（由于 Tailwind v4 运行时动态类限制，背景滤镜是通过行内样式生效的）。

### 3. Git 分支与推送

- 当前二开开发分支为 `main`。
- 推送至 `main` 分支后会触发 `Fork Docker Build & Push (GHCR)`，自动构建 `ghcr.io/fu5502/my-homepage:latest`。

### 4. Windows `core.autocrlf=true` 与暂存规范

- 在 Windows 环境下由于 `core.autocrlf=true`，`git status` 可能将大量未修改文件标为 `M`。**严禁执行 `git add .` 或 `git add -A`**，必须显式指定改动文件路径，并在提交前用 `git diff --cached --stat` 核对暂存清单。

### 5. `renderWithProviders` 测试陷阱

- `src/test-utils/render-with-providers.jsx` 直接将 `ui` 包裹在 `<SettingsContext.Provider>` 中而非使用 RTL `wrapper` 参数，因此在单测里直接调用 `rerender(...)` 会卸载 `SettingsContext`。需要重新渲染时请先调用 `unmount()`，再重新执行 `renderWithProviders(...)`。

### 6. ESLint 与 EditorConfig 细节

- `.editorconfig` 规定 `end_of_line = lf`、`max_line_length = 120`，CI `pre-commit` 会严格校验（含 `prettier@3.3.3` + `prettier-plugin-organize-imports@4.1.0`）。
- `src/components/services/widget/block.jsx` 当前被 ESLint 配置忽略，直接传给 `npx eslint` 会产生 1 条 ignore warning（0 个错误），属预期现象。

---

## 5. 常见拓展需求指引（智能体接手参考）

如果用户提出新的功能需求，请参考以下实现模式：

1. **若需要增加其他 YAML 配置的可视化管理（如 `widgets.yaml`, `docker.yaml`, `settings.yaml`）**：
   - 参考 `src/utils/config/admin.js`，添加对应配置的解析、校验、备份及原子写入函数。
   - 在 `src/pages/api/admin/` 下新增对应的 REST 接口文件。
   - 在 `src/pages/admin.jsx` 中新增对应的新 Tab 面板。
2. **若需要实现容器自动更新**：
   - 优先推荐在 `docker-compose.yml` 中引入 `containrrr/watchtower`，利用 `watchtower.enable=true` 标签实现优雅热更新。
3. **若需与上游最新版本同步（Rebase Upstream）**：
   - 上游仓库为 `https://github.com/gethomepage/homepage.git`，分支为 `dev`。
   - 关注 `src/pages/index.jsx` 与依赖升级（如 Next.js/Tailwind 的版本变动）。
