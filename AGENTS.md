# AGENTS.md · zsvn

给所有 AI 编码助手和贡献者的入口。正文在 `README.md` 与 `docs/verification.md`，这里只列
「不读就会做错」的红线。

## 先读

- `README.md`：功能、安装、开发命令、已知限制
- `docs/verification.md`：窗口 / DPI / 拖动 / 构建的实测记录
- `CHANGELOG.md`：当前版本段（Release 正文从这里截）
- `ai/skills/release.md`：发布（定版）的完整流程与版本文件清单

## 红线

1. **许可**：Apache-2.0。分发必须带 `LICENSE` 与 `NOTICE`；不要引入 GPL 代码。
2. **设计稿不提交**：`prototype/` 与 `.workbuddy/` 已在 `.gitignore`，不要强行 add。
3. **纯本地**：不做遥测、账号、云同步；不把仓库路径、diff、凭据上传到外部服务。
4. **窗口规范**：1200×780、最小 900×600、无边框透明、10px 圆角、最大化/贴边直角、
   自绘三键、4px 阈值拖动、列表整行/输入/按钮不拖窗口。改窗口行为必须更新
   `docs/verification.md` 并重新截图。
5. **SVN 语义**：只做更新 / 提交 / 历史 + 比对。SVN 没有分支对象，不引入 Git 的
   分支切换 / 上游 / 游离 HEAD；提交成功必须解析 `Committed revision N`。
6. **不拼 shell**：svn 调用一律 `Command::new("svn").args([...])`，路径用 `--` 隔离。
7. **提交门槛**：`npm run typecheck`、`npm test`、`cargo test --manifest-path src-tauri/Cargo.toml --lib`
   全过；窗口改动另跑 `npm run tauri build -- --no-bundle` 确认只出 exe。
8. **提交前先过隐私自查**（见下节）：这是一份要公开的仓库。用真实邮箱 / 本机路径提交，
   推上去就擦不掉了。命中就停下来报给用户，不许「先提交再说」。
9. **提交身份一律中性**：`zsvn contributors <zsvn@users.noreply.github.com>`。本机全局
   `user.email` 是私人邮箱，不要拿它提交，也不要改全局配置。

## 提交前自查（每次 commit）

用户一般让 AI 提交，所以这一步由你负责，**不能省**。按顺序看一遍，只看**新增行**：

```bash
git diff --cached --name-only          # 改了哪些文件
git diff --cached                      # 逐块看新增内容
git log -1 --format='%an <%ae>'        # 上一次提交的作者（确认没串味）
```

- **身份**：commit 用 `git -c user.name="zsvn contributors" -c user.email="zsvn@users.noreply.github.com"`。
- **内容**：新增行里不能有
  - 本机用户目录：`C:\Users\<名字>`、`/Users/<名字>`、`/home/<名字>`、`AppData`
  - 真实邮箱、主机名、内网 IP / 内网域名、仓库 URL 里的个人账号
  - token、私钥、密码、`.env` 的值
  - 别人的真实姓名（演示数据用 `alice` / `bob` 这种）
- **文件名**：不能有 `.env`、`*.pem`、`*.key`、`id_rsa`、凭据 / 密钥文件。
- **截图**：新增或修改的 PNG 要打开看 —— 里面可能露出路径、用户名、其他窗口、真实仓库地址。
  这一条只能人眼看，grep 不出来。

命中任何一条 → **停下，把命中的文件与行报给用户**，等用户决定（改掉 / 换成中性演示数据 / 放弃提交）。
不要用 `--no-verify`，不要为了过检查把内容删一半留个坏文件。

## 发布

**发布 = 定版**：升版本号（默认 patch +1）→ 只提交 5 个版本文件 + `CHANGELOG.md` →
打 annotated tag `vX.Y.Z`。**不构建、不打包、不上传、不推送**；用户没说「推送」就停在提交 + tag。

- 版本文件 6 处：`package.json`、`package-lock.json`（两处）、`src-tauri/tauri.conf.json`、
  `src-tauri/Cargo.toml`、`src-tauri/Cargo.lock`（只动 `zsvn` 那条）、`CHANGELOG.md`
- 只 `git add` 这几个路径，**禁止 `git add -A` / `git add .`**；暂存区有其他改动先停下问
- 提交与 tag 用中性身份 `zsvn contributors <zsvn@users.noreply.github.com>`（不改全局配置）
- 完整步骤、自检命令、报告格式 → `ai/skills/release.md`

## 常用命令

```bash
npm install
npm run tauri dev -- -- "D:/work/myproject"
npm run typecheck
npm test
cargo test --manifest-path src-tauri/Cargo.toml --lib
npm run tauri build -- --no-bundle
```
