use std::path::Path;

use crate::error::AppError;
use crate::model::{LogPage, Revision, RevisionDetail, SvnChange};

use super::{attr, attr_u32, child, child_text, info, kids, normalize_path, parse_doc, runner, NETWORK_TIMEOUT};

/// 一次最多取多少条：`skip` 很大时不要把整段历史灌进内存。
const MAX_WINDOW: u32 = 2000;

/// 读一页历史。
///
/// svn 没有 `--skip`：第 2 页靠 `-l (skip + limit)` 多取一段再丢掉前 `skip` 条。
pub fn page(
    path: &str,
    skip: u32,
    limit: u32,
    query: Option<&str>,
) -> Result<LogPage, AppError> {
    let root = info::wc_root(path)?;
    page_at(&root, skip, limit, query)
}

fn page_at(
    root: &Path,
    skip: u32,
    limit: u32,
    query: Option<&str>,
) -> Result<LogPage, AppError> {
    let limit = if limit == 0 { 200 } else { limit };
    let window = skip.saturating_add(limit).min(MAX_WINDOW);
    let window_arg = format!("-l{}", window);

    let out = runner::run(
        root,
        &["log", "--xml", "-v", "-r", "HEAD:1", window_arg.as_str()],
        NETWORK_TIMEOUT,
    )?;
    if !out.ok {
        return Err(runner::failure("log", &out));
    }

    let mut revisions = parse_log(&out.stdout)?;
    let fetched = revisions.len() as u32;

    if let Some(query) = query.map(str::trim).filter(|text| !text.is_empty()) {
        let needle = query.to_lowercase();
        revisions.retain(|revision| {
            revision.msg.to_lowercase().contains(needle.as_str())
                || revision.author.to_lowercase().contains(needle.as_str())
                || format!("r{}", revision.revision).contains(needle.as_str())
                || revision.revision.to_string() == needle
        });
    }

    let start = (skip as usize).min(revisions.len());
    let page: Vec<Revision> = revisions
        .into_iter()
        .skip(start)
        .take(limit as usize)
        .collect();
    let oldest_loaded = page.last().map(|revision| revision.revision).unwrap_or(0);

    Ok(LogPage {
        total_loaded: page.len() as u32,
        has_more: fetched >= window && !page.is_empty(),
        oldest_loaded,
        revisions: page,
    })
}

pub fn revision(path: &str, rev: u32) -> Result<RevisionDetail, AppError> {
    let root = info::wc_root(path)?;
    let rev_text = rev.to_string();
    let out = runner::run(
        &root,
        &["log", "--xml", "-v", "-r", rev_text.as_str()],
        NETWORK_TIMEOUT,
    )?;
    if !out.ok {
        return Err(runner::failure("log -r", &out));
    }

    let mut revisions = parse_log(&out.stdout)?;
    let head = revisions.drain(..1).next().ok_or_else(|| {
        AppError::new("SVN_FAILED", "这条 revision 没有返回内容")
    })?;

    let body = match head.msg.split_once('\n') {
        Some((_, rest)) => rest.trim().to_string(),
        None => String::new(),
    };

    Ok(RevisionDetail {
        revision: head,
        body,
    })
}

pub fn parse_log(xml: &str) -> Result<Vec<Revision>, AppError> {
    let doc = parse_doc(xml)?;
    let mut revisions = Vec::new();

    for entry in kids(doc.root_element(), "logentry") {
        let revision = attr_u32(entry, "revision").unwrap_or(0);
        let mut files = Vec::new();

        if let Some(paths) = child(entry, "paths") {
            for path in kids(paths, "path") {
                let action = attr(path, "action").unwrap_or("M").to_string();
                let kind = attr(path, "kind").unwrap_or("file");
                let mut raw = path.text().unwrap_or("").trim().to_string();
                if raw.is_empty() {
                    continue;
                }
                raw = normalize_path(&raw);
                files.push(SvnChange {
                    path: raw,
                    status: action.clone(),
                    item: action_to_item(&action).to_string(),
                    props: if attr(path, "prop-mods") == Some("true") {
                        "modified".to_string()
                    } else {
                        "none".to_string()
                    },
                    revision: revision as i64,
                    is_dir: kind == "dir",
                    tree_conflicted: false,
                    out_of_date: false,
                    lock: None,
                    conflict_copies: Vec::new(),
                });
            }
        }

        revisions.push(Revision {
            revision,
            author: child_text(entry, "author"),
            ts: child_text(entry, "date"),
            msg: child_text(entry, "msg"),
            files,
        });
    }

    Ok(revisions)
}

fn action_to_item(action: &str) -> &'static str {
    match action {
        "A" => "added",
        "D" => "deleted",
        "R" => "replaced",
        _ => "modified",
    }
}
