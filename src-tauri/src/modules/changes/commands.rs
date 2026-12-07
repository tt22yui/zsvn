//! `get_status` / `resolve`。

use crate::contract::{blocking, AppError, StatusSnapshot};
use crate::svn;

/// 拉一次变更清单。
///
/// **必须保留 `rename_all = "snake_case"`**：前端传的是 `with_server`（snake_case），
/// 去掉这个属性后 Tauri 会按 camelCase（`withServer`）找参数，`-u` 就静默失效。
#[tauri::command(rename_all = "snake_case")]
pub async fn get_status(
    path: String,
    with_server: Option<bool>,
) -> Result<StatusSnapshot, AppError> {
    let with_server = with_server.unwrap_or(false);
    blocking("get_status", move || {
        svn::status::snapshot(&path, with_server)
    })
    .await
}

/// 冲突标记为已解决（保留当前文件内容）。
#[tauri::command]
pub async fn resolve(path: String, file: String) -> Result<(), AppError> {
    blocking("resolve", move || {
        let root = svn::info::wc_root(&path)?;
        let file = svn::sanitize_rel(&file)?;
        let out = svn::runner::run(
            &root,
            &["resolve", "--accept", "working", "--", &file],
            svn::LOCAL_TIMEOUT,
        )?;
        if !out.ok {
            return Err(svn::runner::failure("resolve", &out));
        }
        Ok(())
    })
    .await
}
