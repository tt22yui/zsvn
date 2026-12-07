use std::collections::BTreeSet;
use std::path::Path;

use crate::contract::AppError;
use crate::contract::CommitResult;

use super::{info, runner, sanitize_rel, status, LOCAL_TIMEOUT, NETWORK_TIMEOUT};

/// 提交影子清单里的路径。
///
/// 两个不是可选项的步骤：
/// 1. 先 `svn add`：未纳入区会列出未版本化文件，提交前必须把它们登记进版本库；
///    `--parents --depth empty --force --quiet` 对已版本化路径是幂等的。
/// 2. 把「已调度为新增的父目录」一起带上：只提交子文件会被 E200009 拒掉。
///
/// 成功判据不是退出码：`!`（missing）或无改动路径时 svn 退 0 却什么都不提交，
/// 必须解析到 `Committed revision N` 才算成功。
pub fn run(path: &str, files: &[String], message: &str) -> Result<CommitResult, AppError> {
    let root = info::wc_root(path)?;
    commit_at(&root, files, message)
}

pub fn commit_at(root: &Path, files: &[String], message: &str) -> Result<CommitResult, AppError> {
    if files.is_empty() {
        return Err(AppError::new("SVN_NOTHING_TO_COMMIT", "没有选中任何文件"));
    }
    let message = message.trim();
    if message.is_empty() {
        return Err(AppError::new("SVN_INVALID_MESSAGE", "提交信息不能为空"));
    }

    let mut staged: Vec<String> = Vec::new();
    for file in files {
        let normalized = sanitize_rel(file)?;
        if !staged.contains(&normalized) {
            staged.push(normalized);
        }
    }
    if staged.is_empty() {
        return Err(AppError::new("SVN_NOTHING_TO_COMMIT", "没有选中任何文件"));
    }

    // ① 登记未版本化路径（对已版本化路径是 no-op）。失败不在这里报：
    //    `!` / `D` 这类路径 add 会退非 0，让下面的 commit 用 svn 自己的话报错更准。
    let mut add_args: Vec<&str> = vec![
        "add",
        "--parents",
        "--depth",
        "empty",
        "--force",
        "--quiet",
        "--",
    ];
    for file in &staged {
        add_args.push(file.as_str());
    }
    let _ = runner::run(root, &add_args, LOCAL_TIMEOUT);

    // ② 已调度的父目录必须与子文件同一次提交
    let added: BTreeSet<String> = status::added_dirs(root).into_iter().collect();
    let mut parents: Vec<String> = Vec::new();
    for file in &staged {
        let parts: Vec<&str> = file.split('/').collect();
        for depth in 1..parts.len() {
            let dir = parts[..depth].join("/");
            if added.contains(&dir) && !parents.contains(&dir) {
                parents.push(dir);
            }
        }
    }
    parents.sort_by_key(|dir| dir.matches('/').count());

    let mut targets: Vec<&str> = parents.iter().map(String::as_str).collect();
    targets.extend(staged.iter().map(String::as_str));

    let mut args: Vec<&str> = vec!["commit", "--depth", "empty", "-m", message, "--"];
    args.extend(targets.iter().copied());

    let out = runner::run(root, &args, NETWORK_TIMEOUT)?;
    if !out.ok {
        return Err(classify(&out));
    }

    let Some(revision) = committed_revision(&out.stdout) else {
        return Err(
            AppError::new("SVN_NOTHING_TO_COMMIT", "暂存的文件已经没有可提交的改动了")
                .with_detail(out.stdout.trim_end().to_string()),
        );
    };

    Ok(CommitResult {
        revision,
        files_committed: staged.len() as u32,
    })
}

fn committed_revision(stdout: &str) -> Option<u32> {
    for line in stdout.lines() {
        let lower = line.to_lowercase();
        let Some(position) = lower.find("committed revision ") else {
            continue;
        };
        let rest = &line[position + "committed revision ".len()..];
        let digits: String = rest.chars().take_while(|c| c.is_ascii_digit()).collect();
        if let Ok(revision) = digits.parse::<u32>() {
            return Some(revision);
        }
    }
    None
}

fn classify(out: &runner::RunOutput) -> AppError {
    let all = format!("{}\n{}", out.stderr, out.stdout);
    let lower = all.to_lowercase();

    let code = if all.contains("E155011")
        || all.contains("E160028")
        || lower.contains("out of date")
        || lower.contains("is out-of-date")
    {
        "SVN_OUT_OF_DATE"
    } else if all.contains("E195022") || lower.contains("locked by") {
        "SVN_LOCKED"
    } else if all.contains("E155015") || lower.contains("remains in conflict") {
        "SVN_CONFLICT"
    } else {
        "SVN_FAILED"
    };

    let message = match code {
        "SVN_OUT_OF_DATE" => "工作副本已过期，先更新再提交",
        "SVN_LOCKED" => "有文件被其他人锁定，提交被拒绝",
        "SVN_CONFLICT" => "还有未解决的冲突，提交被拒绝",
        _ => "提交失败",
    };

    AppError::new(code, message).with_detail(all)
}
