//! `probe_svn`：找不到 svn 不算错误，降级成 `found: false` 让前端提示装法。

use crate::contract::{blocking, AppError, SvnProbe};
use crate::svn;

#[tauri::command]
pub async fn probe_svn() -> Result<SvnProbe, AppError> {
    blocking("probe_svn", || Ok(svn::probe())).await
}
