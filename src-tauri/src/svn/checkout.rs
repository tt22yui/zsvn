use std::fs;
use std::path::Path;

use crate::contract::AppError;
use crate::contract::WcInfo;

use super::{info, runner, NETWORK_TIMEOUT};

pub fn run(url: &str, dir: &str, depth: &str) -> Result<WcInfo, AppError> {
    validate_url(url)?;
    let depth = match depth {
        "infinity" | "files" | "empty" => depth,
        _ => "infinity",
    };

    let target = Path::new(dir);
    if target.exists() {
        if !target.is_dir() {
            return Err(AppError::new("TARGET_NOT_EMPTY", "检出目标不是文件夹"));
        }
        let mut entries = fs::read_dir(target).map_err(AppError::io)?;
        if entries.next().is_some() {
            return Err(AppError::new(
                "TARGET_NOT_EMPTY",
                "检出目录必须为空；请换一个目录或先清空它",
            )
            .with_detail(dir.to_string()));
        }
    }

    let cwd = std::env::current_dir().map_err(AppError::io)?;
    let out = runner::run(
        &cwd,
        &["checkout", url, dir, "--depth", depth],
        NETWORK_TIMEOUT,
    )?;
    if !out.ok {
        return Err(runner::failure("checkout", &out));
    }

    info::read(dir)
}

fn validate_url(url: &str) -> Result<(), AppError> {
    let lower = url.trim().to_lowercase();
    let ok = ["http://", "https://", "svn://", "svn+ssh://", "file://"]
        .iter()
        .any(|prefix| lower.starts_with(prefix));
    if !ok || url.trim().len() <= 8 {
        return Err(AppError::new(
            "INVALID_URL",
            "仓库地址要以 http://、https://、svn://、svn+ssh:// 或 file:// 开头",
        )
        .with_detail(url.to_string()));
    }
    Ok(())
}
