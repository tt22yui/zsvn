use serde::Serialize;

/// 本机 svn 探测结果。找不到不是错误：前端要能提示安装方式。
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SvnProbe {
    pub found: bool,
    pub version: String,
}

/// 工作副本信息（`svn info` + `svnversion` + externals）。
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WcInfo {
    /// 打开时传进来的目录（可能是 WC 内的子目录）。
    pub path: String,
    /// 工作副本根（后续所有命令的 cwd）。
    pub wc_root: String,
    pub url: String,
    /// 相对 URL 反推出来的目录，如 `trunk` / `branches/release-1.9`；仓库根为 null。
    pub branch_dir: Option<String>,
    pub relative_url: String,
    pub repo_root: String,
    /// 工作副本根目录的修订。
    pub revision: u32,
    pub last_changed_rev: u32,
    pub last_changed_author: String,
    pub last_changed_at: String,
    /// `svnversion` 带冒号：不同路径停在不同修订。
    pub mixed: bool,
    pub has_local_mods: bool,
    pub version_raw: String,
    pub svn_version: String,
    pub externals: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LockInfo {
    pub owner: String,
    pub comment: String,
    pub created: String,
}

/// 一个变更条目。`status` 是给界面看的单字母（M/A/D/R/?/!/C/L）。
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SvnChange {
    /// 工作副本相对路径（正斜杠）。
    pub path: String,
    /// 单字母状态。
    pub status: String,
    /// svn 的原始 item（modified / unversioned / ...）。
    pub item: String,
    pub props: String,
    /// 未版本化条目为 -1。
    pub revision: i64,
    pub is_dir: bool,
    pub tree_conflicted: bool,
    /// `svn status -u` 带回的「服务器上还有新版本」。
    pub out_of_date: bool,
    pub lock: Option<LockInfo>,
    /// 冲突时同目录下的 `.mine` / `.rN` 兄弟文件。
    pub conflict_copies: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StatusSnapshot {
    pub changes: Vec<SvnChange>,
    /// 仅 `-u` 时有值。
    pub server_revision: Option<u32>,
    pub wc_version: String,
    pub unversioned_count: u32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Revision {
    pub revision: u32,
    pub author: String,
    pub ts: String,
    pub msg: String,
    /// 历史里的路径是**仓库绝对路径**（`/trunk/src/a.ts`），由前端按 branchDir 还原。
    pub files: Vec<SvnChange>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LogPage {
    pub revisions: Vec<Revision>,
    pub total_loaded: u32,
    pub has_more: bool,
    pub oldest_loaded: u32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RevisionDetail {
    pub revision: Revision,
    /// 提交信息去掉首行后的正文。
    pub body: String,
}

#[derive(Debug, Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateReport {
    pub from_revision: String,
    pub to_revision: u32,
    pub up_to_date: bool,
    pub updated: u32,
    pub added: u32,
    pub deleted: u32,
    pub conflicted: u32,
    pub conflicts: Vec<String>,
    /// 本次更新动过的全部路径（用于把已纳入的文件移回未纳入）。
    pub touched: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommitResult {
    pub revision: u32,
    pub files_committed: u32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiffResult {
    pub path: String,
    pub unified: String,
    pub binary: bool,
    pub truncated: bool,
}
