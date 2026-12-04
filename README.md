# zsvn

开源 SVN 桌面客户端：把 **更新、提交、历史** 压进一屏，所有写操作走真实 `svn` 命令行。
Tauri 2 + React 19 + TypeScript，Windows 10/11 x64。

![变更视图](docs/screenshots/changes.png)

> 截图：1200×780 逻辑像素、DPR 1.25（125% 系统缩放）的 1:1 物理截图；
> 使用 `D:/work/myproject` 的演示数据，不含真实仓库或个人信息。
> 更多截图： [历史](docs/screenshots/history.png) · [更新](docs/screenshots/update.png) · [设置](docs/screenshots/settings.png)

## 能做什么

| 区域 | 能力 |
|---|---|
| 工作副本 | 打开已有工作副本（`zsvn <path>` 或目录选择器）、检出仓库、显示仓库 URL / 外链 / 当前目录 |
| 变更 | 影子暂存清单：未纳入 / 待提交两框；未版本化文件、冲突、缺失、锁定都有明确状态 |
| 更新 | 先核对服务器（`status -u`），预览新修订与影响文件；`update --accept postpone`，冲突只报不选边；更新动过的已纳入文件自动移回未纳入 |
| 提交 | 只提交清单里的路径；自动 `svn add`、带父目录、`--depth empty`；成功按 `Committed revision N` 判定；过期 / 锁 / 冲突错误分类 |
| 历史 | `svn log -v` 分页、已加载窗口内搜索、单条修订详情、单文件 diff |
| 冲突 | 列出冲突文件、查看差异、外部编辑器解决后「标记为已解决」（不内置三栏合并器） |
| 窗口 | 无系统边框、10px 圆角、自绘最小化 / 最大化-还原 / 关闭、最大化与贴边直角、任意空白拖动 |
| 外观 | 暗色 / 石墨 / 暖沙三套主题；全部走 CSS 令牌 |

**不做**：切换 / 合并 / 复制分支、`svn rm`、锁管理、属性编辑、仓库浏览器。
SVN 没有分支对象——分支和标签都是目录的复制，客户端不提供「切分支」。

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
- **Windows 11 的 1px 强调色边**：CSS 管不到。`window_ext` 里调
  `DwmSetWindowAttribute(DWMWA_BORDER_COLOR, DWMWA_COLOR_NONE)`；Win10 上该属性返回
  `E_INVALIDARG`，忽略即可。
- **DPI**：配置尺寸是 logical px，界面不 zoom、不 `transform: scale()`；图形全部内联 SVG。
  设置页会显示「逻辑尺寸 / 缩放 / DPR」用于诊断。
- **拖窗口**：4px 阈值才 `startDragging()`，否则会吃掉下一次 click；按钮、输入、列表整行、
  可选文字区域都排除。圆角最外侧会被 Windows 先判成角部缩放，这里在 `WM_NCLBUTTONDOWN`
  把它改写成移动，所以角上从 0px 起就能拖（代价是四角不能当缩放角用）。
- **svn 的两个假成功**：`svn update` 有冲突时退出码仍是 0；`svn commit` 对 `!` 路径退出码
  也是 0 但什么都没提交。所以更新逐行认 `C`，提交必须解析 `Committed revision N`。
- **不拼 shell**：所有 svn 调用都是 `Command::new("svn").args([...])`，路径用 `--` 隔开。
- **未版本化目录**：`svn status` 只给一行目录，客户端自己摊平成文件；目前跳过
  `.svn/.git/node_modules/target/dist`，`svn:ignore` / `global-ignores` 还没接。

## 目录结构

```
src/                     React 前端：组件、zustand store、纯函数（lib/）
  hooks/                 useWindowDrag（4px 阈值）、useWindowFrame（最大化/DPI）
src-tauri/src/
  svn/                   runner / info / status / log / update / commit / diff / checkout
  commands.rs            IPC 边界（12 条命令）
  model.rs               前后端 DTO（camelCase）
  window_ext.rs          Windows DWM 边框色 / 窗口补丁
docs/screenshots/        README 截图
docs/verification.md     窗口与核心流程的验收记录
scripts/release-notes.mjs 从 CHANGELOG 截取 Release 正文
prototype/               本地设计稿，已 gitignore，不随源码提交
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
