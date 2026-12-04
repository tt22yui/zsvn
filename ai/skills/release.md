---
name: release
description: "zsvn 的发布流程（定版）：升版本号（默认 patch +1）、只改 5 个版本文件与 CHANGELOG.md、打 annotated tag vX.Y.Z，默认不推送。触发场景：发布 / 发版 / 出个版本 / release / 升版本号 / bump 版本 / 定版。"
---

# zsvn · 发布（定版）

**发布 = 定版，不构建、不打包、不上传、不推送。**
构建、打包、投递产物是流水线的下一段，不属于本技能。

## 触发

用户说「发布」「发版」「出个版本」「release」「升版本号」「bump 版本」「定版」时启用。

## 0. 前置检查（有异常就停，先问）

```bash
git status --porcelain
git log --oneline -5
git tag -l
```

- 工作区或暂存区非空 → 列明细让用户决定（一起发 / 先单独提交 / 先撤掉 / 取消发布）。
  禁止把无关改动卷进版本提交。
- `git log` 确认在 `main`、最近一条就是本次要发的改动。
- `git tag -l` 确认目标 tag 还不存在。

本项目的版本文件布局（**6 处，缺一不可**）：

| 文件 | 位置 |
|---|---|
| `package.json` | 顶层 `"version"` |
| `package-lock.json` | 顶层 `"version"` 与 `packages[""]` 里的 `"version"`，**两处** |
| `src-tauri/tauri.conf.json` | 顶层 `"version"`（决定 exe 的版本资源） |
| `src-tauri/Cargo.toml` | `[package]` 的 `version` |
| `src-tauri/Cargo.lock` | `[[package]] name = "zsvn"` 下的 `version`；**别动**第三方包的同名版本（如 `vswhom 0.1.0`） |
| `CHANGELOG.md` | 新增版本段（放最上面，旧段保留） |

## 1. 定版本号

- 语义化版本，**默认 patch +1**（`0.1.1 → 0.1.2`）。
- `minor` / `major` 必须由用户明确指定，不要自己推断。
- 用户给了具体版本号（如「发 0.2.5」）就以它为准。

## 2. 改版本号

本项目**没有** bump 脚本，手工改上面 6 处。改完逐项自检（把 `X.Y.Z` 换成本次版本）：

```bash
node -p "require('./package.json').version"
grep -m1 '"version"' src-tauri/tauri.conf.json
grep -m1 '^version' src-tauri/Cargo.toml
grep -A1 'name = "zsvn"' src-tauri/Cargo.lock | grep version
# 残留旧版本号：只应剩 CHANGELOG.md 里的历史段
grep -rn "0.1.1" --include="*.json" --include="*.toml" --include="*.md" . \
  | grep -v node_modules | grep -v src-tauri/target
```

`git diff` 复核：只动了版本号相关行。动手改 `Cargo.lock` 时不要跑 `cargo update`，
那会把整份锁文件搅乱。

`CHANGELOG.md` 的段落格式（沿用现有写法）：

```md
## vX.Y.Z — 一句话标题

2026-12-04

- 改了什么、影响了哪些文件
```

**有实质变更才写**；纯版本号提升可以不写条目，但要在报告里说明。

## 3. 提交

只 `git add` 上面这 6 个文件，逐个列路径：

```bash
git add package.json package-lock.json src-tauri/tauri.conf.json \
        src-tauri/Cargo.toml src-tauri/Cargo.lock CHANGELOG.md
git commit -m "chore(release): vX.Y.Z"
```

- **严禁** `git add -A` / `git add .` / `git commit -a`。
- **提交前先过隐私自查**：按 `AGENTS.md` 的「提交前自查」看一遍（身份 / 新增行 / 文件名 / 截图）。
  命中就停下来把命中内容报给用户，等用户决定；不许「先提交再说」。
- 本项目是开源仓库，本机 git 配置通常是私人邮箱。提交与 tag 都用中性身份，
  不要改全局配置：

```bash
git -c user.name="zsvn contributors" -c user.email="zsvn@users.noreply.github.com" \
    commit -m "chore(release): vX.Y.Z"
```

## 4. 打 tag

annotated tag，名 `vX.Y.Z`，message「`vX.Y.Z` · 一句话标题」：

```bash
git tag -l vX.Y.Z     # 必须为空
git -c user.name="zsvn contributors" -c user.email="zsvn@users.noreply.github.com" \
    tag -a vX.Y.Z -m "vX.Y.Z · 一句话标题"
git rev-parse --short vX.Y.Z^{commit}   # 必须等于本次版本提交
```

## 5. 收尾

- **默认不推送**。用户没说「推送 / push / 推到远端」就停在提交 + 打 tag 这一步。
- 输出发布报告，包含：
  - 旧版本 → 新版本
  - 改了哪些文件、每个文件的改动行
  - commit hash 与 tag 名
  - 「下一步命令」区（供用户自己执行）：
    `git push origin main && git push origin vX.Y.Z`

## 硬约束

1. 暂存区有未提交内容 → 先停下提醒，绝不顺手提交。
2. 只提交本次涉及的文件，禁止通配符 add。
3. 不构建、不打包、不上传、不推送；除版本文件与 `CHANGELOG.md` 外不改别的文件。
4. `CHANGELOG.md` 有实质变更才写；写就写清「影响了哪些文件」。
5. 遇到不认识的版本文件布局 → 先查这个仓库的发布脚本 / CI 配置（`.github/workflows/release.yml`、
   `scripts/release-notes.mjs`），别猜。

## 边界

- 构建 `npm run tauri build -- --no-bundle`、打 zip、传 Release 资产：**不做**，属于 `docs/verification.md`
  里那条流水线的下一段。
- 推送、force push、改远端：**不做**，除非用户明确要求。
