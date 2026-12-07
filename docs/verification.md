# zsvn v0.1 验收记录

环境：Windows x64、Node 22.22.2、Rust 1.96、svn 1.14.5；系统缩放 **125%**
（`GetDpiForWindow = 120`）。截图均为 **1500×975 物理像素 = 1200×780 逻辑像素**
（DPR 1.25），演示数据来自 `D:/work/myproject`。

## 1. 窗口与无系统边框

| 项 | 结果 |
|---|---|
| `tauri.conf.json` | `decorations:false`、`transparent:true`、`shadow:false`、`visible:false`、`resizable:true`、`maximizable:true`、`1200×780`、`minWidth/Height 900×600` |
| 实测窗口 | `GetWindowRect = 1200×780`；`GetClientRect = 1200×780` |
| 显示时机 | 前端渲染后两次 `requestAnimationFrame` 调 `show()`；另有 Rust 1.5s 兜底（隐藏窗口的 rAF 可能被 WebView2 节流） |
| 截图 | 无系统标题栏；右上角只有自绘最小化 / 最大化-还原 / 关闭 |
| 边框像素扫描 | `docs/screenshots/changes.png` 边缘 2px 带（跳过四角 20px）：上/下 max chroma 7，左/右 max chroma 13（单像素抗锯齿），**绿色命中 0**；背景 `(22,23,26)` = `--bg #16171a` |
| Win11 强调色边 | `DwmSetWindowAttribute(DWMWA_BORDER_COLOR, DWMWA_COLOR_NONE)`；本机返回 `E_INVALIDARG`（无该属性），忽略 |

## 2. 圆角与透明

用一块白色 `STATIC` 窗口垫在 zsvn 后面，取窗口左上角 1:1 像素：

- 圆角外：`(255,255,255)`（白底透出，说明 transparent + html/body 透明生效）
- 描边：`(64,66,72)`（中性，chroma 8 以内）
- 圆角内：`(28,30,35)`（标题栏底色）
- 10px CSS 圆角 @125% ≈ **12.5 物理像素**，放大 16 倍后是平滑圆弧，无白块/黑块/方角残留
- `.app` 带 `border-radius: 10px + overflow: hidden`；`[data-max="1"]` 同时清掉圆角与描边

## 3. 自绘三键

| 操作 | 结果 |
|---|---|
| 最小化 | `IsIconic(hwnd) = true`；`ShowWindow(SW_RESTORE)` 后恢复，几何不变 |
| 最大化 | `IsZoomed = true`；client `1536×824`（工作区）；图标切为「还原」（两方块）；四角变直角、无描边残留 |
| 还原 | `IsZoomed = false`；回到 `1200×780`；圆角恢复 |
| 双击标题栏 | 最大化 / 还原各一次均生效 |
| 关闭 | 点击后进程退出（`tasklist` 无 `zsvn.exe`） |
| 关闭键 hover | 背景为 `--win-close #c42b1c` 红，最小化/最大化保持中性 |
| 键盘 focus | Tab 到主题键，2px `--ring` 焦点环可见（截图与关闭键 hover 同帧） |
| release exe | `target/release/zsvn.exe D:/work/myproject` 启动成功，自绘三键可用，关闭后进程退出 |
| 拖动排除 | 在列表整行按下并移动 40px：窗口位移 **0**；在标题栏空白/列表留白/状态栏/圆角内侧各移动 40px：均跟随 |

按钮尺寸 46×43（> 46×32），图标为 10×10 内联 SVG，关闭键 hover 用 `--win-close` 红。

## 4. DPI

- 页面 `window.devicePixelRatio = 1.25`，Tauri `scaleFactor = 1.25`，两者一致
- 设置页截图显示：**1200 × 780 逻辑像素 · 缩放 125% · DPR 1.25**
- 界面不 zoom / 不 `transform: scale()`；全部尺寸为 CSS logical px
- Windows 图标 `icon.ico` 含 16/20/24/32/40/48/64/128/256 九档
- **未覆盖**：100% / 150% / 200%。改系统缩放需要重新登录，本机只实测 125%；
  代码使用 logical px + `onScaleChanged` 监听，跨屏拖动时 `data-max` / 缩放诊断会重算。

## 5. 拖动（4px 阈值）

坐标以 `ClientToScreen` 计算，鼠标事件为真实 `mouse_event` 序列：

| 起点 | 结果 |
|---|---|
| 标题栏空白（700,22） | 移动 32×24，尺寸不变 |
| 列表整行（300,212） | **不移动**（`.file-row` 排除生效） |
| 列表下方留白（300,500） | 移动 32×24 |
| 状态栏空白（600,770） | 移动 32×24 |
| 圆角内侧（8,8） | 移动 32×24，尺寸不变 |
| 圆角最外侧（0,0）/（1,1）/（2,2）/（3,3） | 移动 40×30，尺寸不变 |
| 四边中段（600,0）/（0,400）/（1199,400） | 原生缩放：尺寸变、位置不变 |

四角由 `src-tauri/src/platform/windows/frame.rs` 处理：拦截 `WM_NCLBUTTONDOWN`，命中码是缩放手柄且光标
落在圆角方形内时，`ReleaseCapture()` + 同步 `SendMessage(WM_SYSCOMMAND, SC_MOVE | HTCAPTION)`，
走标题栏同一条原生 move loop。所以角上从 0px 起就能拖，拖到屏幕边缘还会触发 Aero Snap；
代价是四角不再当缩放角用，四边中段仍保留原生缩放。

> 本表是 v0.1 的**还原态**记录。最大化态的拖拽白名单见第 8 节。

反例（真实 mouse_event 拖动 40×30px，窗口位移均为 **0**）：
侧栏搜索框、列表整行、提交文本域、主题按钮、当前标签。

## 6. 构建与测试

```text
npm run typecheck                    通过（tsc --noEmit，0 error）
npm test                             3 file / 20 test passed（新增 context-menu.test.ts 15 例）
cargo fmt --check                    通过
cargo clippy --all-targets -- -D warnings
                                     0 warning
cargo test --manifest-path src-tauri/Cargo.toml --lib
                                     18 test passed（date 5 + mask 8 + sink 1 + retention 3 +
                                     真实 svnadmin 仓库流程 1：
                                     检出 → status → commit r1 → diff → log → update → commit r2）
npm run tauri build -- --no-bundle   见下方构建产物
```

构建产物（`src-tauri/target/release/zsvn.exe`）：

- exe 存在，大小 **10.2 MB**
- `src-tauri/target/release/bundle` **不存在**（`bundle.active:false` + `--no-bundle`）
- 模拟 zip：`zsvn-win64-v0.1.1.zip` 内只有 `zsvn.exe` / `LICENSE` / `NOTICE`，zip 数量 1
- CI 只用 `windows-latest` + `--no-bundle`，workflow 中无 `i686` / `aarch64`

## 7. 外壳零残边（#1 / #5）

`src/styles.css` 的口径：

- `.app` 不再用 `border` 占位：`border: 0`；描边改由 `.app::after` 的
  `box-shadow: inset 0 0 0 1px var(--app-border)` 绘制。伪元素**不参与布局**，
  所以还原态与最大化态之间**零尺寸差**，不需要任何 1px padding 补偿。
- `[data-max="1"] .app::after { display: none }`（不是 `border-color: transparent`）
  → 最大化时描边是**真的 0px**。
- `[data-max="1"] .app { border-radius: 0 }`；描边层 `z-index: 1000`，压在内容与弹窗之上。

```text
grep -n "border: 0;" src/styles.css     .app 内为 0，没有 border 占位
grep -n "::after" src/styles.css        .app::after 存在；[data-max="1"] 时 display:none
```

状态：实现完成。**像素扫描（`GetClientRect` 边缘 1px 无描边色残留）与「切换时标题栏 44px /
状态栏高度 / 列表滚动位置无 1px 跳动」属 GUI 项，本轮未在真机复跑，需实机确认。**

## 8. 最大化态拖拽白名单（#2）

`src/hooks/useWindowDrag.ts` 在 `mousedown` 时的判定顺序：

1. `event.button !== 0 || event.defaultPrevented` → 退出
2. `target.closest(IGNORE_SELECTOR)` → 退出
3. `isTextSelectable(target)`（祖先链 `computed.userSelect === 'text'`）→ 退出
4. **`maximized && !target.closest('[data-drag-region]')` → 退出**
5. 4px 阈值后 `getCurrentWindow().startDragging()`

`data-drag-region` 只有一处：`src/components/Titlebar.tsx` 的 `<header className="titlebar">`。
还原态（`maximized === false`）第 4 步整步跳过，行为与 v0.1 一致。

| 位置 | 还原态 | 最大化态 |
|---|---|---|
| 标题栏空白（`.drag-space`、brand 与 tabs 之间） | 拖 | **拖** |
| 工具栏行 / 列表下方留白 / 状态栏 / 内容区空白 | 拖 | 不拖 |
| 任意按钮 / 列表整行 / 输入框 | 不拖 | 不拖 |

状态：实现完成 + `npm run typecheck` 通过。**真实 `mouse_event` 拖动 40px、位移应为 0 的实测属 GUI 项，
需实机复核。**

## 9. 右键菜单与全局禁选（#3 / #4）

- `contextmenu` 在 **window 捕获阶段** 无条件 `preventDefault()`（`{ capture: true }`），
  窗口任何位置（标题栏 / 空白 / 列表 / 状态栏 / 按钮 / 圆角外 / 弹窗内）都不出系统菜单。
- 全局禁选只有一条 `* { user-select: none }` + 一条白名单：
  `input, textarea, [contenteditable="true"], [contenteditable="true"] *, .allow-select, .allow-select * { user-select: text }`。
- 没有全局 `selectstart` 拦截；`pointer-events: none` 只出现在描边覆盖层（必须不挡点击）
  与既有的 `.toast-host`，都不是用来兜禁选的。
- 可选中区域：`.diff`（预览）、`.modal-diff`（比对弹窗）、`.rd-body`（修订正文）、
  `.toast-body pre`（toast 详情）—— 统一加 `allow-select` 类，元素级 `user-select: text` 已全部删除。
- 可用性矩阵（`src/lib/context-menu.ts`）由 `npm test` 的 `context-menu.test.ts` 15 例覆盖：
  `isEditable` 矩阵、input 选区取值、`shouldOpenMenu` 边界、`buildMenu` 四项启用矩阵、
  `clampToViewport`、`withTimeout`、`insertText` 拒绝只读区。
- 菜单根节点 `data-no-drag`、`z-index: 100`；`ESC` / 外部 `mousedown` / `scroll` / `resize` / `blur` 都关闭。
- 粘贴降级：`clipboard.readText()` 300ms 超时 → toast「WebView 不允许读剪贴板，请按 Ctrl+V」，
  不插入任何内容、焦点不丢。

```text
grep -rn "user-select: *text" src/styles.css   仅 1 条（白名单）
grep -rn "contextmenu" src                     仅 useContextMenu.ts，且为 { capture: true }
grep -rn "selectstart" src                     无命中
```

状态：实现 + 单测完成。**「右键任何位置都不出原生菜单」「菜单区域不触发窗口拖动」
「ESC 只关菜单不关弹窗」属 GUI 项，需实机复核。**

## 10. 诊断日志默认零落盘（#9）

- 三个来源（`--enable-log` > `ZSVN_ENABLE_LOG=1` > `app_config_dir()/diagnostics.flag`）
  全不命中时 `init` 直接返回：**不 `create_dir_all`、不 `open` 文件**；
  `error/warn/info` 在第一个 `AtomicBool::load` 就返回。
- 落盘口径：`app_log_dir()/zsvn-YYYY-MM-DD.log`，`create + append`，每行写完即 `flush`；
  行格式固定 5 段：`2026-01-02T03:04:05Z [ERROR] [boot] 应用退出: ...`
- 埋点 4 类：`lib.rs` 的 `run()` 失败、`platform/windows` 的 hwnd / 子类化失败、
  `contract::run::blocking` 的每个 `Err`、panic hook 摘要（不含 backtrace）。
- 清理：`init`、跨天第一次写、以及累计写满 256 KiB 各跑一次；>7 天（mtime）删，总量 >10MB
  从最旧删到 ≤10MB。**正在写的当天文件永不参与删除**（`enforce(dir, now, Some(keep))`），
  当天文件自己超过 10MB 时就删光更旧的然后停手。
- 脱敏 `mask()`：先按字符扫路径跨度（路径里可以有空格：`C:\Program Files\…`、
  `\\server\My Dir\…`），遇到中文 / 引号 / 中文标点或行尾收尾 → `<path>`；
  再按 token 判邮箱 → `<email>`；压空白后限长 2048 字节。
- 设置页挂载时先调 `get_diagnostics` 读**运行期真实状态**（`--enable-log` 或
  `ZSVN_ENABLE_LOG=1` 打开的情况也能正确显示为「开」），IPC 失败才回退 `localStorage`。
- 单测：`date` 5 例（1970 / 2000-02-29 / 2024-02-29 / 2038-01-19 / 1969-12-31）+ `mask` 8 例
  （含带空格的盘符路径、带空格的 UNC 路径、路径后接中文正文）+ `Sink` 1 例（每次 write 恰好一行、
  追加写）+ `retention` 3 例（10 天前的被删、非本项目文件不动；9×2MB 清到 ≤10MB；
  当天文件 12MB 时只清旧文件、绝不删当天）。

状态：实现 + 单测完成。**「默认启动后 `%LOCALAPPDATA%\com.zsvn.app\` 不存在」「造 9 个 2MB 旧日志后
只剩 ≤10MB」「设置页开启→重启后继续落盘」三条需要在真机跑一次（`Test-Path $env:LOCALAPPDATA\com.zsvn.app`）
才算闭环，本轮未启动 GUI。**

## 11. 已知限制
- 四角优先拖动，因此不能从角上缩放窗口（四边中段可以）
- 自绘最大化按钮不弹 Win11 Snap Layouts
- 只在 125% 缩放下实测；100% / 150% / 200% 待真机复核
- 影子暂存只存内存；`!`（缺失）不自动 `svn rm`；`svn:ignore` / `global-ignores` 未接
