# Changelog

## v0.1.1 — 四角可拖

2026-12-04

- 修复：无边框窗口的四角先落进 Windows 原生角部缩放，圆角外缘拖不动窗口
  （拦 `WM_NCLBUTTONDOWN`，在圆角区内把缩放改写成移动；四边中段仍保留原生缩放）

## v0.1.0 — 第一个可运行版本

2026-12-04

- Tauri 2 + React 19 + TypeScript 的 Windows 桌面客户端骨架
- 打开 / 检出 SVN 工作副本，显示工作副本信息、外链与仓库地址
- 更新预览（服务器修订、新修订列表、冲突提醒）与 `svn update --accept postpone`
- 影子暂存清单：未纳入 / 待提交两框，提交前自动 `svn add`、带父目录、`--depth empty`
- 提交成功按 `Committed revision N` 判定，out-of-date / 锁 / 冲突错误分类
- 历史分页、客户端搜索、单条修订详情与单文件 diff
- 冲突列表与「标记为已解决」，不内置三栏合并编辑器
- 无边框透明窗口：自绘三键、10px 圆角、最大化/贴边直角、任意空白拖动
- 暗色 / 石墨 / 暖沙三套主题
- Apache-2.0 许可，Windows 仅发布 win64 zip（无安装包）
