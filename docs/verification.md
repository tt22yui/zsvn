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

四角由 `src-tauri/src/window_ext.rs` 处理：拦截 `WM_NCLBUTTONDOWN`，命中码是缩放手柄且光标
落在圆角方形内时，`ReleaseCapture()` + 同步 `SendMessage(WM_SYSCOMMAND, SC_MOVE | HTCAPTION)`，
走标题栏同一条原生 move loop。所以角上从 0px 起就能拖，拖到屏幕边缘还会触发 Aero Snap；
代价是四角不再当缩放角用，四边中段仍保留原生缩放。

反例（真实 mouse_event 拖动 40×30px，窗口位移均为 **0**）：
侧栏搜索框、列表整行、提交文本域、主题按钮、当前标签。

## 6. 构建与测试

```text
npm run typecheck                    通过
npm test                             2 file / 5 test passed
cargo test --manifest-path src-tauri/Cargo.toml --lib
                                     1 test passed（真实 svnadmin 仓库：
                                     检出 → status → commit r1 → diff → log → update → commit r2）
npm run tauri build -- --no-bundle   见下方构建产物
```

构建产物（`src-tauri/target/release/zsvn.exe`）：

- exe 存在，大小 **10.2 MB**
- `src-tauri/target/release/bundle` **不存在**（`bundle.active:false` + `--no-bundle`）
- 模拟 zip：`zsvn-win64-v0.1.1.zip` 内只有 `zsvn.exe` / `LICENSE` / `NOTICE`，zip 数量 1
- CI 只用 `windows-latest` + `--no-bundle`，workflow 中无 `i686` / `aarch64`

## 7. 已知限制

- 四角优先拖动，因此不能从角上缩放窗口（四边中段可以）
- 自绘最大化按钮不弹 Win11 Snap Layouts
- 只在 125% 缩放下实测；100% / 150% / 200% 待真机复核
- 影子暂存只存内存；`!`（缺失）不自动 `svn rm`；`svn:ignore` / `global-ignores` 未接
