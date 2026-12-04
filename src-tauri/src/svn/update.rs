use std::path::Path;

use crate::error::AppError;
use crate::model::UpdateReport;

use super::{info, runner, NETWORK_TIMEOUT};

/// 更新工作副本。
///
/// `--accept postpone`：碰到冲突不替用户选边，只把冲突留在工作区、把 `C` 报上来。
/// 注意 svn 在这种情况下**退出码仍是 0**，冲突只能靠 stdout 的逐行字母认。
pub fn run(path: &str) -> Result<UpdateReport, AppError> {
    let root = info::wc_root(path)?;
    update_at(&root)
}

pub fn update_at(root: &Path) -> Result<UpdateReport, AppError> {
    let from_revision = info::svnversion_raw(root);

    let out = runner::run(
        root,
        &["update", "--accept", "postpone"],
        NETWORK_TIMEOUT,
    )?;
    if !out.ok {
        return Err(runner::failure("update", &out));
    }

    Ok(parse_update(&out.stdout, &from_revision))
}

pub fn parse_update(stdout: &str, from_revision: &str) -> UpdateReport {
    let mut report = UpdateReport {
        from_revision: from_revision.to_string(),
        ..UpdateReport::default()
    };

    for raw in stdout.lines() {
        let line = raw.trim_end();
        if line.is_empty() {
            continue;
        }

        if let Some((revision, up_to_date)) = parse_final_revision(line) {
            report.to_revision = revision;
            report.up_to_date = up_to_date;
            continue;
        }

        let Some((letter, path)) = parse_status_line(line) else {
            continue;
        };

        match letter {
            'A' => report.added += 1,
            'U' => report.updated += 1,
            'D' => report.deleted += 1,
            'C' => {
                report.conflicted += 1;
                report.conflicts.push(path.clone());
            }
            // G（合并）/ E（已存在）/ R（替换）都算「动过这个文件」
            _ => {}
        }

        if !report.touched.iter().any(|item| item == &path) {
            report.touched.push(path);
        }
    }

    report
}

/// `(Updated to|At) revision N.` → (N, 是否已是最新)
fn parse_final_revision(line: &str) -> Option<(u32, bool)> {
    let text = line.trim().to_lowercase();
    let (rest, up_to_date) = if let Some(rest) = text.strip_prefix("updated to revision ") {
        (rest, false)
    } else if let Some(rest) = text.strip_prefix("at revision ") {
        (rest, true)
    } else {
        return None;
    };

    let digits: String = rest.chars().take_while(|c| c.is_ascii_digit()).collect();
    digits.parse::<u32>().ok().map(|rev| (rev, up_to_date))
}

/// `^([ADUGCER]) {4}(.+)$` → (字母, 路径)。
/// 字母后必须有空格：`Updating '.':` 首字母也是 U，但第二个字符是 'p'，靠这条排除。
fn parse_status_line(line: &str) -> Option<(char, String)> {
    let mut chars = line.chars();
    let letter = chars.next()?;
    if !matches!(letter, 'A' | 'D' | 'U' | 'G' | 'C' | 'E' | 'R') {
        return None;
    }
    let rest: String = chars.collect();
    if !rest.starts_with(' ') {
        return None;
    }
    let path = rest.trim().replace('\\', "/");
    if path.is_empty() {
        None
    } else {
        Some((letter, path))
    }
}
