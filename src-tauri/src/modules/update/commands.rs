//! `update`。

use crate::contract::{blocking, AppError, UpdateReport};
use crate::svn;

#[tauri::command]
pub async fn update(path: String) -> Result<UpdateReport, AppError> {
    blocking("update", move || svn::update::run(&path)).await
}
