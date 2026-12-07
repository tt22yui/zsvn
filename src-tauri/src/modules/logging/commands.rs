//! 诊断开关这两条 IPC：`set_diagnostics` / `get_diagnostics`。

use tauri::AppHandle;

/// 打开 / 关闭诊断日志，返回生效后的状态。
///
/// 开启时会写一个 `diagnostics.flag`：这样「下次启动就落盘」不依赖前端先跑起来，
/// 启动期的错误也能被记录。
///
/// 刻意不返回 `Result`：开关不可能失败到需要前端分支，写不了 flag 也只是「下次启动不生效」。
#[tauri::command]
pub async fn set_diagnostics(app: AppHandle, enabled: bool) -> bool {
    super::set_enabled(&app, enabled)
}

/// 读运行期的真实开关状态。
///
/// 设置页挂载时先问这个，而不是拿 `localStorage` 猜：环境变量或 `--enable-log`
/// 打开的情况下，`localStorage` 里根本没有记录。
#[tauri::command]
pub async fn get_diagnostics() -> bool {
    super::enabled()
}
