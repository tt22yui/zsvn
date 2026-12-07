use std::path::{Path, PathBuf};

use crate::contract::AppError;
use crate::contract::WcInfo;

use super::{attr_u32, child, child_text, normalize_path, parse_doc, runner, LOCAL_TIMEOUT};

/// `svn info` 里与打开工作副本相关的字段（不含 svnversion / externals）。
struct Basic {
    wc_root: String,
    url: String,
    relative_url: String,
    branch_dir: Option<String>,
    revision: u32,
    repo_root: String,
    last_changed_rev: u32,
    last_changed_author: String,
    last_changed_at: String,
}

/// 打开工作副本：`svn info` + `svnversion` + externals 三合一。
pub fn read(path: &str) -> Result<WcInfo, AppError> {
    let basic = read_basic(path)?;
    let root = PathBuf::from(&basic.wc_root);
    let version_raw = svnversion_raw(&root);
    let externals = externals(&root);
    let svn_version = runner::version().unwrap_or_default();

    Ok(WcInfo {
        path: normalize_path(path),
        wc_root: basic.wc_root,
        url: basic.url,
        branch_dir: basic.branch_dir,
        relative_url: basic.relative_url,
        repo_root: basic.repo_root,
        revision: basic.revision,
        last_changed_rev: basic.last_changed_rev,
        last_changed_author: basic.last_changed_author,
        last_changed_at: basic.last_changed_at,
        mixed: version_raw.contains(':'),
        has_local_mods: version_raw.ends_with('M'),
        version_raw,
        svn_version,
        externals,
    })
}

/// 所有写命令的 cwd：先向上找到工作副本根，避免“打开的是子目录”时行为不一致。
pub fn wc_root(path: &str) -> Result<PathBuf, AppError> {
    Ok(PathBuf::from(read_basic(path)?.wc_root))
}

/// `svnversion` 原样输出：干净 `7`、有本地改动 `3M`、混合 `3:5M`。
/// 失败返回空串 —— 它是辅助信息，不该让打开动作失败。
pub fn svnversion_raw(cwd: &Path) -> String {
    match runner::run_tool("svnversion", cwd, &[], LOCAL_TIMEOUT) {
        Ok(out) if out.ok => out.stdout.replace(' ', "").trim().to_string(),
        _ => String::new(),
    }
}

fn read_basic(path: &str) -> Result<Basic, AppError> {
    let given = Path::new(path);
    if !given.is_dir() {
        return Err(AppError::path_missing(path));
    }

    let out = runner::run(given, &["info", "--xml"], LOCAL_TIMEOUT)?;
    if !out.ok {
        let all = format!("{}\n{}", out.stderr, out.stdout);
        if all.contains("E155007") || all.contains("is not a working copy") {
            return Err(AppError::not_a_wc(path));
        }
        return Err(runner::failure("info", &out));
    }

    let doc = parse_doc(&out.stdout)?;
    let entry = child(doc.root_element(), "entry")
        .ok_or_else(|| AppError::new("SVN_XML", "svn info 的 XML 里没有 <entry>"))?;

    let wc_root = child(entry, "wc-info")
        .map(|node| child_text(node, "wcroot-abspath"))
        .unwrap_or_default();
    let wc_root = if wc_root.is_empty() {
        normalize_path(path)
    } else {
        normalize_path(&wc_root)
    };

    let relative_url = child_text(entry, "relative-url");
    let repository = child(entry, "repository");
    let commit = child(entry, "commit");

    Ok(Basic {
        wc_root,
        url: child_text(entry, "url"),
        branch_dir: branch_dir_from(&relative_url),
        relative_url,
        revision: attr_u32(entry, "revision").unwrap_or(0),
        repo_root: repository
            .map(|node| child_text(node, "root"))
            .unwrap_or_default(),
        last_changed_rev: commit
            .and_then(|node| attr_u32(node, "revision"))
            .unwrap_or(0),
        last_changed_author: commit
            .map(|node| child_text(node, "author"))
            .unwrap_or_default(),
        last_changed_at: commit
            .map(|node| child_text(node, "date"))
            .unwrap_or_default(),
    })
}

/// `^/trunk` → `trunk`；`^/branches/release-1.9` → `branches/release-1.9`；`^/` → None。
pub fn branch_dir_from(relative_url: &str) -> Option<String> {
    let trimmed = relative_url.trim();
    let rest = trimmed
        .strip_prefix("^/")
        .or_else(|| trimmed.strip_prefix('^'))
        .unwrap_or(trimmed)
        .trim_matches('/');
    if rest.is_empty() {
        None
    } else {
        Some(rest.to_string())
    }
}

/// `svn propget svn:externals -R`：没有外链时退出码同样是 0，只能看 stdout 是否为空。
fn externals(cwd: &Path) -> Vec<String> {
    let out = match runner::run(cwd, &["propget", "svn:externals", "-R"], LOCAL_TIMEOUT) {
        Ok(out) if out.ok => out,
        _ => return Vec::new(),
    };
    let mut dirs: Vec<String> = Vec::new();
    for line in out.stdout.lines() {
        let text = line.trim();
        if text.is_empty() {
            continue;
        }
        // 两种形态：`path - url@rev` 与 `path url@rev`
        let dir = text
            .split(|c: char| c == '-' || c.is_whitespace())
            .next()
            .unwrap_or("")
            .trim();
        if dir.is_empty() {
            continue;
        }
        let dir = normalize_path(dir);
        if !dirs.contains(&dir) {
            dirs.push(dir);
        }
    }
    dirs
}
