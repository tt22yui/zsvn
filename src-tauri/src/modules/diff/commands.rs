//! `diff`。

use crate::contract::{blocking, AppError, DiffResult};
use crate::svn;

/// 取一个文件的统一差异。`rev` 为空表示「工作副本 vs BASE」，有值表示「该修订 vs 上一修订」。
#[tauri::command]
pub async fn diff(path: String, file: String, rev: Option<u32>) -> Result<DiffResult, AppError> {
    blocking("diff", move || svn::diff::run(&path, &file, rev)).await
}
