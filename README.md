# zsvn

开源 SVN 桌面客户端：把 **更新、提交、历史** 压进一屏，所有写操作走真实 `svn` 命令行。
Tauri 2 + React 19 + TypeScript，Windows 10/11 x64。

![变更视图](docs/screenshots/changes.png)

> 截图：1200×780 逻辑像素、DPR 1.25（125% 系统缩放）的 1:1 物理截图；
> 使用 `D:/work/myproject` 的演示数据，不含真实仓库或个人信息。
> 更多截图： [历史](docs/screenshots/history.png) · [更新](docs/screenshots/update.png) · [设置](docs/screenshots/settings.png) · [比对](docs/screenshots/diff.png)

## 能做什么

| 区域 | 能力 |
|---|---|
| 工作副本 | 打开已有工作副本（`zsvn <path>` 或目录选择器）、检出仓库、显示仓库 URL / 外链 / 当前目录 |
| 变更 | 影子暂存清单：未纳入 / 待提交两框；未版本化文件、冲突、缺失、锁定都有明确状态 |
| 更新 | 先核对服务器（`status -u`），预览新修订与影响文件；`update --accept postpone`，冲突只报不选边；更新动过的已纳入文件自动移回未纳入 |
| 提交 | 只提交清单里的路径；自动 `svn add`、带父目录、`--depth empty`；成功按 `Committed revision N` 判定；过期 / 锁 / 冲突错误分类 |
| 历史 | `svn log -v` 分页、已加载窗口内搜索、单条修订详情、单文件 diff |
| 冲突 | 列出冲突文件、查看差异、外部编辑器解决后「标记为已解决」（不内置三栏合并器） |
| 窗口 | 无系统边框、10px 圆角、自绘最小化 / 最大化-还原 / 关闭、最大化与贴边直角；还原态任意空白可拖，**最大化态只在标题栏空白拖拽** |
| 外观 | 暗色 / 石墨 / 暖沙三套主题；全部走 CSS 令牌 |
| 诊断 | 全局禁选 + 自定义右键菜单（剪切 / 复制 / 粘贴 / 全选）；**诊断日志默认不落盘**，设置页可开，开着的状态以运行期真实值（`get_diagnostics`）为准 |

**不做**：切换 / 合并 / 复制分支、`svn rm`、锁管理、属性编辑、仓库浏览器。
SVN 没有分支对象——分支和标签都是目录的复制，客户端不提供「切分支」。

## UI 地图

一屏十个区域，代码里的 `data-region` 与 `styles.css` 的区域注释同字母，可互相 grep。

```text
┌──────────────────────────────────────────────────────────────────────┐
│ A 标题栏   ◆zsvn   [工作副本 · trunk]  +              ◐ ⚙  – ▢ ✕    │
├──────────────────────────────────────────────────────────────────────┤
│ B 工具行   [更新][提交]        1 变更   2 历史          r1284  ⟳     │
├──────────┬─────────────────────────────────┬─────────────────────────┤
│ C 侧栏    │ D 清单区                        │ E 详情区                │
│ 搜索      │ 未纳入（散列）/ 待提交（两框）  │ 提交框 + 差异预览       │
│ 分支      │ 或：历史列表（分页）            │ 或：修订正文 + 变更文件 │
│ 外链      │                                 │                         │
├──────────┴─────────────────────────────────┴─────────────────────────┤
│ F 状态栏   ● svn 1.14.5   已加载 200 条 · 冲突 0        D:/work/x    │
└──────────────────────────────────────────────────────────────────────┘
  叠加层：G 弹窗层（60） < H toast（70） < 右键菜单（100） < J 外壳描边（1000）
  I 空态：没有工作副本时整屏换成欢迎卡（打开 / 检出 / svn 缺失提示）
```

```mermaid
graph TD
  J["J 外壳 · .app（圆角 + 1px 描边）"] --> A["A 标题栏（拖动白名单）"]
  J --> B["B 工具行"]
  J --> C["C 侧栏"]
  J --> D["D 清单区（变更 / 历史）"]
  J --> E["E 详情区（提交框 / 修订正文）"]
  J --> F["F 状态栏"]
  J --> G["G 弹窗层"]
  J --> H["H 浮层 · toast"]
  J --> I["I 空态 · 欢迎页"]
```

| 区域 | 职责 | 组件与路径 |
|---|---|---|
| A 标题栏 | 品牌、工作副本标签、主题 / 设置、自绘三键；最大化态唯一可拖区域 | `src/components/Titlebar.tsx` |
| B 工具行 | 更新 / 提交入口、变更 / 历史视图切换、修订号与刷新 | `src/components/Toolbar.tsx` |
| C 侧栏 | 变更过滤、分支与外链、仓库信息 | `src/components/Sidebar.tsx` |
| D 清单区 | 影子暂存的未纳入 / 待提交两框，或历史列表 | `src/App.tsx` + `ChangeList.tsx` / `HistoryList.tsx` |
| E 详情区 | 提交框 + 单文件 diff 预览，或修订正文与变更文件 | `src/App.tsx` + `ChangesDetail.tsx` / `RevisionDetail.tsx` |
| F 状态栏 | svn 版本、已加载条数、冲突数、当前路径 | `src/components/StatusBar.tsx` |
| G 弹窗层 | 检出 / 更新 / 提交 / 比对 / 冲突 / 设置六个弹窗 | `src/components/ModalHost.tsx` |
| H 浮层 | toast 提示（含可复制的详情） | `src/components/Toast.tsx` |
| I 空态 | 未打开工作副本时的欢迎卡与 svn 缺失提示 | `src/components/Welcome.tsx` |
| J 外壳 | 圆角窗口本体与 1px 描边覆盖层 | `src/App.tsx` + `src/styles.css` |

## 安装

系统要求：

- Windows 10/11 x64，WebView2（系统自带）
- **svn 命令行**：安装 [TortoiseSVN](https://tortoisesvn.net/) 时勾选
  `command line client tools`，或安装 SlikSVN；`svn --version --quiet` 能跑通
- 不需要 Node / Rust（只有从源码开发才需要）

从 Releases 下载 `zsvn-win64-v<version>.zip`，解压到任意目录，双击 `zsvn.exe`。
zip 内包含 `zsvn.exe`、`LICENSE`、`NOTICE`；**没有安装包**（nsis/msi 都不提供）。

## 配置放在哪

- 主题与上次打开的工作副本：WebView 的 `localStorage`（`zsvn.theme` / `zsvn.lastWc`）
- 诊断日志开关：`localStorage.zsvn.diagnostics` + 配置目录里的 `diagnostics.flag`
  （只有手动开启过一次才会有这个文件；**默认不创建日志目录、不写任何文件**）
- 日志文件（开启后才有）：系统日志目录下的 `zsvn-YYYY-MM-DD.log`，按天分文件，
  7 天 / 10MB 双口径自动清理，只记失败路径（不含 diff 内容、仓库账号、完整路径）
- 没有额外的数据目录、没有服务端、没有账号
- svn 密码与私钥交给 svn 自己的凭据缓存（GCM / manager / Windows 凭据管理器），客户端不落盘
- 不做遥测、不上传日志、不做崩溃上报

## 开发

```bash
npm install
npm run tauri dev -- -- "D:/work/myproject"   # 启动并直接打开一个工作副本
npm run typecheck                            # tsc --noEmit
npm test                                     # vitest（纯函数）
cargo test --manifest-path src-tauri/Cargo.toml --lib   # 真实 svn 仓库走一遍核心流程
npm run tauri build -- --no-bundle           # 只出 exe，不打包安装器
```

环境：Node 22+、Rust stable、TortoiseSVN 命令行工具；端口 `2608`（见 `vite.config.ts` 与
`src-tauri/tauri.conf.json` 的 `devUrl`，两处必须一致）。

### 本项目的坑

- **首帧白闪**：窗口 `visible: false`，前端画完两帧后 `show()`；隐藏窗口里的 rAF 可能被
  WebView2 节流，Rust 侧另有 1.5s 兜底 `show`。
- **圆角露底**：必须同时满足 `transparent: true`、`html/body` 透明、`.app` 带
  `border-radius + overflow: hidden`；少一个就在四角露出白块/黑块。
- **Windows 11 的 1px 强调色边**：CSS 管不到。`platform/windows/frame.rs` 里调
  `DwmSetWindowAttribute(DWMWA_BORDER_COLOR, DWMWA_COLOR_NONE)`；Win10 上该属性返回
  `E_INVALIDARG`，忽略即可。
- **DPI**：配置尺寸是 logical px，界面不 zoom、不 `transform: scale()`；图形全部内联 SVG。
  设置页会显示「逻辑尺寸 / 缩放 / DPR」用于诊断。
- **拖窗口**：4px 阈值才 `startDragging()`，否则会吃掉下一次 click；按钮、输入、列表整行、
  可选文字区域都排除。**最大化态只认 `[data-drag-region]`（标题栏）里的空白**——窗口已贴满屏，
  在列表留白或状态栏上按下只会触发系统的「拖出还原」。圆角最外侧会被 Windows 先判成角部缩放，
  这里在 `WM_NCLBUTTONDOWN` 把它改写成移动，所以角上从 0px 起就能拖（代价是四角不能当缩放角用）。
- **外壳描边不占布局**：`.app` 用 `border: 0` + `.app::after` 的 `inset box-shadow` 画 1px 描边，
  `[data-max="1"]` 时直接 `display: none`。所以还原↔最大化之间零尺寸差，不需要任何 1px 补偿。
- **右键菜单**：`window` 捕获阶段无条件 `preventDefault()`，窗口任何位置都不出系统菜单；
  可不可用由 `src/lib/context-menu.ts` 的纯函数决定（空白处不弹）。粘贴在 WebView2 里读不到
  剪贴板时会提示按 Ctrl+V（引擎原生处理），不算功能缺失。
- **全局禁选**：`* { user-select: none }`，只有 `input` / `textarea` / `[contenteditable]` /
  `.allow-select` 例外。**不要**加全局 `selectstart` 拦截——那会连带打死输入框里的拖选。
- **svn 的两个假成功**：`svn update` 有冲突时退出码仍是 0；`svn commit` 对 `!` 路径退出码
  也是 0 但什么都没提交。所以更新逐行认 `C`，提交必须解析 `Committed revision N`。
- **不拼 shell**：所有 svn 调用都是 `Command::new("svn").args([...])`，路径用 `--` 隔开。
- **未版本化目录**：`svn status` 只给一行目录，客户端自己摊平成文件；目前跳过
  `.svn/.git/node_modules/target/dist`，`svn:ignore` / `global-ignores` 还没接。

## 目录结构

```
src/                        React 前端
  components/               21 个组件（A–I 九个区域 + 右键菜单）
  hooks/                    useWindowDrag（4px 阈值 + 最大化白名单）、useWindowFrame（最大化/DPI）、
                            useContextMenuGuard（window 捕获阶段去原生右键）、useClipboardActions
  lib/                      纯函数：ipc / format / diff / context-menu（可被 vitest 直接 import）
  store.ts                  应用状态（zustand）
src-tauri/src/
  lib.rs                    只做装配：模块声明 + 日志 init + 平台补丁 + 命令注册 + run()
  contract/                 前后端契约：error（错误码）/ dto（DTO）/ run（blocking + 唯一错误日志口）
  modules/                  IPC 适配层，8 个 feature：env / workspace / changes / history /
                            update / commit / diff / logging（诊断两条命令：set_diagnostics /
                            get_diagnostics），共 14 条 invoke
  svn/                      服务层与 CLI 基础设施：runner / info / status / log / update /
                            commit / diff / checkout
  platform/                 Windows 补丁：DWM 边框色 + 四角命中改写（platform/windows/frame.rs）
docs/screenshots/           README 截图
docs/verification.md        窗口、外壳、拖拽、右键菜单、日志的验收记录
scripts/release-notes.mjs   从 CHANGELOG 截取 Release 正文
prototype/                  本地设计稿，已 gitignore，不随源码提交
```

## 发布

发版 = 推 `v*` tag，CI（`release.yml`）只做一件事：出一个 win64 zip。

```bash
# 先把 CHANGELOG.md 的「未发布」改成 ## vX.Y.Z — 一句话标题（CI 会按 tag 截取）
git tag -a vX.Y.Z -m "vX.Y.Z · 一句话标题"
git push origin vX.Y.Z
```

- 只跑 `windows-latest`，不加 matrix；产物名 `zsvn-win64-<tag>.zip`
- `bundle.active: false`，CI 再显式 `--no-bundle`；不会产出 nsis/msi
- zip 里固定包含 `LICENSE` 与 `NOTICE`（Apache-2.0 §4 要求随分发附带）
- Release 正文由 `scripts/release-notes.mjs` 从 `CHANGELOG.md` 截取；截不到直接失败，
  不会把整份 CHANGELOG 贴上去

## 许可

[Apache License 2.0](LICENSE) © 2026 zsvn contributors。分发时请同时保留 [`NOTICE`](NOTICE)。
依赖（Tauri / React / zustand 等）以 MIT / Apache-2.0 为主，声明随各自分发。

## 已知限制（v0.1）

- 只做更新 / 提交 / 历史 + 比对；切换、合并、`svn rm`、锁、属性、仓库浏览都不做
- 影子暂存清单只在内存里，重启清空；`!`（缺失）文件不会自动 `svn rm`
- 未版本化目录会摊平，但 `svn:ignore` / `global-ignores` 还没接
- 四角优先拖动，不能从角上缩放窗口（四边中段可缩放）
- 自绘最大化按钮不弹 Win11 Snap Layouts（系统按钮才有）
- 只在 125% 缩放下做过实测；100% / 150% / 200% 仍需要真机复核
- 冲突解决不内置三栏合并编辑器，需外部编辑器改好后标记
