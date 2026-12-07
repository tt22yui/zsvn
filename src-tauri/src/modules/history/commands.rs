//! `get_log` / `get_revision`。

use crate::contract::{blocking, AppError, LogPage, RevisionDetail};
use crate::svn;

/// 分页取历史。`skip` / `limit` / `query` 的默认值在这里补，服务层只认具体值。
#[tauri::command]
pub async fn get_log(
    path: String,
    skip: Option<u32>,
    limit: Option<u32>,
    query: Option<String>,
) -> Result<LogPage, AppError> {
    blocking("get_log", move || {
        svn::log::page(
            &path,
            skip.unwrap_or(0),
            limit.unwrap_or(200),
            query.as_deref(),
        )
    })
    .await
}

/// 单个修订的详情（含变更文件清单与提交信息正文）。
#[tauri::command]
pub async fn get_revision(path: String, rev: u32) -> Result<RevisionDetail, AppError> {
    blocking("get_revision", move || svn::log::revision(&path, rev)).await
}
