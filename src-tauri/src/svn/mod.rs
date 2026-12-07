//! SVN 领域包。
//!
//! 只做三件事：**更新、提交、看历史**（外加打开/检出、比对与冲突标记）。
//! 不实现 switch / merge / copy / rm / props —— svn 的分支就是目录，
//! 把这些做成 Git 的同名按钮只会让两边语义互相污染。
//!
//! 所有 svn 调用都是 `Command::new("svn").args([...])`，绝不拼 shell。

pub mod checkout;
pub mod commit;
pub mod diff;
pub mod info;
pub mod log;
pub mod status;
pub mod update;

use std::time::Duration;

use roxmltree::{Document, Node};

use crate::contract::AppError;
use crate::contract::SvnProbe;

pub mod runner;

/// 本地只读命令的超时（status / info / diff）。
pub const LOCAL_TIMEOUT: Duration = Duration::from_secs(30);
/// 网络命令的超时（update / commit / log）。老工作副本首次更新可能几分钟。
pub const NETWORK_TIMEOUT: Duration = Duration::from_secs(300);

pub fn probe() -> SvnProbe {
    match runner::version() {
        Some(version) => SvnProbe {
            found: true,
            version,
        },
        None => SvnProbe {
            found: false,
            version: String::new(),
        },
    }
}

pub fn parse_doc(xml: &str) -> Result<Document<'_>, AppError> {
    Document::parse(xml)
        .map_err(|e| AppError::new("SVN_XML", "svn 返回的 XML 无法解析").with_detail(e.to_string()))
}

pub fn child<'a, 'input>(node: Node<'a, 'input>, name: &str) -> Option<Node<'a, 'input>> {
    node.children()
        .find(|n| n.is_element() && n.tag_name().name() == name)
}

pub fn kids<'a, 'input>(node: Node<'a, 'input>, name: &str) -> Vec<Node<'a, 'input>> {
    node.children()
        .filter(|n| n.is_element() && n.tag_name().name() == name)
        .collect()
}

pub fn text(node: Node<'_, '_>) -> String {
    node.text().unwrap_or("").trim().to_string()
}

pub fn child_text(node: Node<'_, '_>, name: &str) -> String {
    child(node, name).map(text).unwrap_or_default()
}

pub fn attr<'a, 'input>(node: Node<'a, 'input>, name: &str) -> Option<&'a str> {
    node.attribute(name)
}

pub fn attr_u32(node: Node<'_, '_>, name: &str) -> Option<u32> {
    node.attribute(name)
        .and_then(|v| v.trim().parse::<u32>().ok())
}

pub fn normalize_path(raw: &str) -> String {
    raw.replace('\\', "/")
}

/// 把前端传来的路径收敛成工作副本内的相对路径。
///
/// 拒绝绝对路径、盘符、`..` 与空段：这些路径会交给 `svn commit` / `svn diff`，
/// 不能让前端一条 IPC 把目标指到工作副本外面。
pub fn sanitize_rel(raw: &str) -> Result<String, AppError> {
    let normalized = normalize_path(raw)
        .trim()
        .trim_start_matches("./")
        .to_string();
    if normalized.is_empty()
        || normalized == "."
        || normalized.starts_with('/')
        || normalized.contains('\0')
        || normalized.contains(':')
    {
        return Err(AppError::invalid_path(raw));
    }
    for segment in normalized.split('/') {
        if segment.is_empty() || segment == "." || segment == ".." {
            return Err(AppError::invalid_path(raw));
        }
    }
    Ok(normalized)
}

#[cfg(test)]
mod flow_tests {
    use super::*;
    use std::fs;
    use std::path::PathBuf;
    use std::process::Command;

    fn temp_dir(tag: &str) -> PathBuf {
        let base = std::env::temp_dir().join(format!("zsvn-test-{}-{}", tag, std::process::id()));
        let _ = fs::remove_dir_all(&base);
        fs::create_dir_all(&base).expect("create temp");
        base
    }

    fn has_svnadmin() -> bool {
        Command::new("svnadmin")
            .arg("--version")
            .output()
            .map(|out| out.status.success())
            .unwrap_or(false)
    }

    /// 真实 svn 仓库走一遍检出 → 状态 → 提交 → diff → 历史 → 更新。
    /// 本机没有 svnadmin 时跳过，不让 CI 因环境缺工具而红。
    #[test]
    fn real_svn_flow() {
        if !has_svnadmin() {
            eprintln!("skip: svnadmin not found");
            return;
        }

        let root = temp_dir("flow");
        let repo = root.join("repo");
        let wc = root.join("wc");

        let created = Command::new("svnadmin")
            .arg("create")
            .arg(&repo)
            .status()
            .expect("run svnadmin");
        assert!(created.success());

        let url = format!("file:///{}", repo.to_string_lossy().replace('\\', "/"));
        let info = checkout::run(&url, wc.to_str().unwrap(), "infinity").expect("checkout");
        assert_eq!(info.revision, 0);

        fs::write(wc.join("a.txt"), "first\n").expect("write");
        let snapshot = status::snapshot(wc.to_str().unwrap(), false).expect("status");
        assert!(snapshot
            .changes
            .iter()
            .any(|change| change.path == "a.txt" && change.status == "?"));

        let first = commit::run(wc.to_str().unwrap(), &["a.txt".to_string()], "first")
            .expect("commit first");
        assert_eq!(first.revision, 1);

        fs::write(wc.join("a.txt"), "first\nsecond\n").expect("write");
        let diff = diff::run(wc.to_str().unwrap(), "a.txt", None).expect("diff");
        assert!(diff.unified.contains("+second"));

        let page = log::page(wc.to_str().unwrap(), 0, 10, None).expect("log");
        assert_eq!(page.revisions.first().map(|item| item.revision), Some(1));

        let detail = log::revision(wc.to_str().unwrap(), 1).expect("revision");
        assert!(detail
            .revision
            .files
            .iter()
            .any(|file| file.path.ends_with("a.txt")));

        let update = update::run(wc.to_str().unwrap()).expect("update");
        assert!(update.up_to_date);

        let second = commit::run(wc.to_str().unwrap(), &["a.txt".to_string()], "second")
            .expect("commit second");
        assert_eq!(second.revision, 2);

        let _ = fs::remove_dir_all(&root);
    }
}
