//! `commit`。

use crate::contract::{blocking, AppError, CommitResult};
use crate::svn;

/// 提交已选文件。`files` 是工作副本内的相对路径，服务层会逐个校验（`sanitize_rel`）。
#[tauri::command]
pub async fn commit(
    path: String,
    files: Vec<String>,
    message: String,
) -> Result<CommitResult, AppError> {
    blocking("commit", move || svn::commit::run(&path, &files, &message)).await
}
