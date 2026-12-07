//! Windows 专用：DWM 边框色与四角命中测试改写。

mod frame;

use tauri::WebviewWindow;

/// 给窗口打上 Windows 专用补丁。失败只记日志，不影响启动。
pub fn install(window: &WebviewWindow) {
    frame::install(window);
}
