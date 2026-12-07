//! `open_wc` / `checkout` / `initial_wc` / `open_folder`。

use crate::contract::{blocking, AppError, WcInfo};
use crate::svn;

/// 打开一个已存在的工作副本（参数可以是 WC 内的子目录）。
#[tauri::command]
pub async fn open_wc(path: String) -> Result<WcInfo, AppError> {
    blocking("open_wc", move || svn::info::read(&path)).await
}

/// 检出。`depth` 缺省即 `infinity`（默认值在适配层补，服务层只认具体值）。
#[tauri::command]
pub async fn checkout(url: String, dir: String, depth: Option<String>) -> Result<WcInfo, AppError> {
    let depth = depth.unwrap_or_else(|| "infinity".to_string());
    blocking("checkout", move || svn::checkout::run(&url, &dir, &depth)).await
}

/// 启动参数里的工作副本路径：`zsvn <path>` / 文件管理器「打开方式」。
#[tauri::command]
pub fn initial_wc() -> Option<String> {
    std::env::args()
        .skip(1)
        .find(|arg| !arg.starts_with('-') && std::path::Path::new(arg).is_dir())
}

/// 在系统文件管理器里打开工作副本目录。
///
/// 只接受已存在的目录；用 `Command` + 参数数组启动系统程序，不经过 shell。
#[tauri::command]
pub async fn open_folder(path: String) -> Result<(), AppError> {
    blocking("open_folder", move || {
        let target = std::path::Path::new(&path);
        if !target.is_dir() {
            return Err(AppError::path_missing(&path));
        }

        #[cfg(target_os = "windows")]
        let mut command = std::process::Command::new("explorer");
        #[cfg(target_os = "macos")]
        let mut command = std::process::Command::new("open");
        #[cfg(all(unix, not(target_os = "macos")))]
        let mut command = std::process::Command::new("xdg-open");

        command.arg(target).spawn().map_err(|err| {
            AppError::new("IO", "无法打开文件管理器").with_detail(err.to_string())
        })?;
        Ok(())
    })
    .await
}
