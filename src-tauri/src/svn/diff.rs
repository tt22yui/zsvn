use std::fs;
use std::path::Path;

use crate::contract::AppError;
use crate::contract::DiffResult;

use super::{info, runner, sanitize_rel, LOCAL_TIMEOUT};

const MAX_BYTES: usize = 2 * 1024 * 1024;

/// 单文件 diff。
///
/// - 工作副本文件：`svn diff --internal-diff -- file`（BASE ↔ 工作区）
/// - 历史文件：`svn diff -c rev --internal-diff -- file`（该修订引入的改动）
/// - 未版本化文件 `svn diff` 会报 E155010：读磁盘内容，合成一份「全新增」的 diff
pub fn run(path: &str, file: &str, rev: Option<u32>) -> Result<DiffResult, AppError> {
    let root = info::wc_root(path)?;
    let file = sanitize_rel(file)?;

    let rev_text;
    let args: Vec<&str> = if let Some(rev) = rev {
        rev_text = rev.to_string();
        vec![
            "diff",
            "-c",
            rev_text.as_str(),
            "--internal-diff",
            "--",
            &file,
        ]
    } else {
        vec!["diff", "--internal-diff", "--", &file]
    };

    let out = runner::run(&root, &args, LOCAL_TIMEOUT)?;
    if !out.ok {
        let all = format!("{}\n{}", out.stderr, out.stdout);
        if rev.is_none()
            && (all.contains("E155010") || all.to_lowercase().contains("not under version control"))
        {
            return synthesize(&root, &file);
        }
        return Err(runner::failure("diff", &out));
    }

    let binary = out
        .stdout
        .contains("Cannot display: file marked as a binary type");
    let truncated = out.stdout.len() > MAX_BYTES;
    let unified = if truncated {
        truncate_text(out.stdout)
    } else {
        out.stdout
    };

    Ok(DiffResult {
        path: file,
        unified,
        binary,
        truncated,
    })
}

fn synthesize(root: &Path, file: &str) -> Result<DiffResult, AppError> {
    let abs = root.join(file);
    let bytes = fs::read(&abs).map_err(|_| AppError::path_missing(file))?;
    let binary = bytes.iter().take(8192).any(|byte| *byte == 0);
    if binary {
        return Ok(DiffResult {
            path: file.to_string(),
            unified: String::new(),
            binary: true,
            truncated: false,
        });
    }

    let truncated = bytes.len() > MAX_BYTES;
    let text = String::from_utf8_lossy(&bytes);
    let mut unified = String::new();
    unified.push_str(&format!("Index: {file}\n"));
    unified.push_str("===================================================================\n");
    unified.push_str("--- (revision 0)\n");
    unified.push_str("+++ (working copy)\n");
    let lines: Vec<&str> = text.lines().collect();
    unified.push_str(&format!("@@ -0,0 +1,{} @@\n", lines.len()));
    for line in lines {
        unified.push('+');
        unified.push_str(line);
        unified.push('\n');
        if unified.len() > MAX_BYTES {
            break;
        }
    }

    Ok(DiffResult {
        path: file.to_string(),
        unified: truncate_text(unified),
        binary: false,
        truncated,
    })
}

fn truncate_text(mut text: String) -> String {
    if text.len() <= MAX_BYTES {
        return text;
    }
    let mut end = MAX_BYTES;
    while end > 0 && !text.is_char_boundary(end) {
        end -= 1;
    }
    text.truncate(end);
    text
}
