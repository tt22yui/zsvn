use std::collections::BTreeSet;
use std::fs;
use std::path::Path;

use crate::error::AppError;
use crate::model::{LockInfo, StatusSnapshot, SvnChange};

use super::{
    attr, attr_u32, child, child_text, info, kids, normalize_path, parse_doc, runner, LOCAL_TIMEOUT,
    NETWORK_TIMEOUT,
};

/// 摊开未版本化目录时跳过的目录名。
///
/// 这不是完整的忽略规则：`svn:ignore` / `global-ignores` 还没接（见 README 的已知限制）。
/// 先挡住 VCS 元数据与常见构建产物，避免 `node_modules` 一次摊出几万行。
const SKIP_DIRS: [&str; 5] = [".svn", ".git", "node_modules", "target", "dist"];

pub fn snapshot(path: &str, with_server: bool) -> Result<StatusSnapshot, AppError> {
    let root = info::wc_root(path)?;
    snapshot_at(&root, with_server)
}

pub fn snapshot_at(root: &Path, with_server: bool) -> Result<StatusSnapshot, AppError> {
    let (args, timeout): (Vec<&str>, _) = if with_server {
        (vec!["status", "--xml", "-u"], NETWORK_TIMEOUT)
    } else {
        (vec!["status", "--xml"], LOCAL_TIMEOUT)
    };

    let out = runner::run(root, &args, timeout)?;
    if !out.ok {
        return Err(runner::failure("status", &out));
    }

    let mut snapshot = parse_status(&out.stdout, root)?;
    snapshot.wc_version = info::svnversion_raw(root);
    snapshot.unversioned_count = snapshot
        .changes
        .iter()
        .filter(|change| change.status == "?")
        .count() as u32;
    Ok(snapshot)
}

pub fn parse_status(xml: &str, root: &Path) -> Result<StatusSnapshot, AppError> {
    let doc = parse_doc(xml)?;
    let mut snapshot = StatusSnapshot {
        changes: Vec::new(),
        server_revision: None,
        wc_version: String::new(),
        unversioned_count: 0,
    };

    let root_node = doc.root_element();
    if let Some(against) = child(root_node, "against") {
        snapshot.server_revision = attr_u32(against, "revision");
    }

    let mut unversioned_dirs: Vec<String> = Vec::new();

    for target in kids(root_node, "target") {
        if let Some(against) = child(target, "against") {
            snapshot.server_revision = attr_u32(against, "revision");
        }

        for entry in kids(target, "entry") {
            let path = normalize_path(attr(entry, "path").unwrap_or(""));
            if path.is_empty() {
                continue;
            }

            let wc = child(entry, "wc-status");
            let item = wc
                .and_then(|node| attr(node, "item"))
                .unwrap_or("normal")
                .to_string();
            let props = wc
                .and_then(|node| attr(node, "props"))
                .unwrap_or("none")
                .to_string();
            let tree_conflicted = wc
                .and_then(|node| attr(node, "tree-conflicted"))
                .map(|value| value == "true")
                .unwrap_or(false);

            let status = letter_for(&item, &props, tree_conflicted);
            if status.is_empty() {
                continue;
            }

            let is_dir = root.join(&path).is_dir();
            if item == "unversioned" && is_dir {
                unversioned_dirs.push(path);
                continue;
            }
            // v1 只处理文件级变更：目录的新增/删除需要整棵提交，留给下一版。
            if is_dir {
                continue;
            }

            let revision = wc
                .and_then(|node| attr_u32(node, "revision"))
                .map(|value| value as i64)
                .unwrap_or(-1);
            let repos = child(entry, "repos-status");
            let out_of_date = repos.is_some();
            let lock = repos
                .and_then(|node| child(node, "lock"))
                .map(|node| LockInfo {
                    owner: child_text(node, "owner"),
                    comment: child_text(node, "comment"),
                    created: child_text(node, "created"),
                });

            snapshot.changes.push(SvnChange {
                path,
                status: status.to_string(),
                item,
                props,
                revision,
                is_dir: false,
                tree_conflicted,
                out_of_date,
                lock,
                conflict_copies: Vec::new(),
            });
        }
    }

    expand_unversioned_dirs(&mut snapshot.changes, root, unversioned_dirs);
    attach_conflict_copies(&mut snapshot.changes);
    snapshot
        .changes
        .sort_by(|a, b| a.path.cmp(&b.path));

    Ok(snapshot)
}

fn letter_for(item: &str, props: &str, tree_conflicted: bool) -> &'static str {
    if tree_conflicted {
        return "C";
    }
    match item {
        "added" => "A",
        "deleted" => "D",
        "replaced" => "R",
        "modified" => "M",
        "conflicted" => "C",
        "missing" | "obstructed" | "incomplete" => "!",
        "unversioned" => "?",
        "normal" => match props {
            "modified" => "M",
            "conflicted" => "C",
            _ => "",
        },
        _ => "",
    }
}

fn expand_unversioned_dirs(
    changes: &mut Vec<SvnChange>,
    root: &Path,
    dirs: Vec<String>,
) {
    let mut seen: BTreeSet<String> = changes.iter().map(|change| change.path.clone()).collect();
    for dir in dirs {
        walk_dir(&root.join(&dir), &dir, changes, &mut seen);
    }
}

fn walk_dir(abs: &Path, rel: &str, out: &mut Vec<SvnChange>, seen: &mut BTreeSet<String>) {
    let entries = match fs::read_dir(abs) {
        Ok(entries) => entries,
        Err(_) => return,
    };

    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if SKIP_DIRS.contains(&name.as_str()) {
            continue;
        }
        let file_type = match entry.file_type() {
            Ok(file_type) => file_type,
            Err(_) => continue,
        };
        let child_rel = format!("{}/{}", rel, name);

        if file_type.is_dir() {
            walk_dir(&entry.path(), &child_rel, out, seen);
            continue;
        }
        if !file_type.is_file() && !file_type.is_symlink() {
            continue;
        }
        if !seen.insert(child_rel.clone()) {
            continue;
        }
        out.push(SvnChange {
            path: child_rel,
            status: "?".to_string(),
            item: "unversioned".to_string(),
            props: "none".to_string(),
            revision: -1,
            is_dir: false,
            tree_conflicted: false,
            out_of_date: false,
            lock: None,
            conflict_copies: Vec::new(),
        });
    }
}

fn attach_conflict_copies(changes: &mut [SvnChange]) {
    let paths: Vec<String> = changes.iter().map(|change| change.path.clone()).collect();
    for change in changes.iter_mut() {
        if change.status != "C" {
            continue;
        }
        let base = change.path.clone();
        for candidate in &paths {
            let Some(rest) = candidate.strip_prefix(&format!("{base}.")) else {
                continue;
            };
            let is_rev = rest
                .strip_prefix('r')
                .map(|digits| !digits.is_empty() && digits.chars().all(|c| c.is_ascii_digit()))
                .unwrap_or(false);
            if rest == "mine" || is_rev {
                change.conflict_copies.push(candidate.clone());
            }
        }
        change.conflict_copies.sort();
    }
}

/// `svn commit` 需要把「已调度为新增的父目录」一起带上，否则 E200009。
pub fn added_dirs(root: &Path) -> Vec<String> {
    let out = match runner::run(root, &["status", "--xml"], LOCAL_TIMEOUT) {
        Ok(out) if out.ok => out,
        _ => return Vec::new(),
    };
    let doc = match parse_doc(&out.stdout) {
        Ok(doc) => doc,
        Err(_) => return Vec::new(),
    };

    let mut dirs: Vec<String> = Vec::new();
    for target in kids(doc.root_element(), "target") {
        for entry in kids(target, "entry") {
            let item = child(entry, "wc-status")
                .and_then(|node| attr(node, "item"))
                .unwrap_or("normal");
            if item != "added" {
                continue;
            }
            let path = normalize_path(attr(entry, "path").unwrap_or(""));
            if !path.is_empty() && root.join(&path).is_dir() {
                dirs.push(path);
            }
        }
    }
    dirs
}
