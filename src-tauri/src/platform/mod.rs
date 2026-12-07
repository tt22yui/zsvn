//! 平台相关补丁。目前只有 Windows 需要：DWM 边框色 + 四角命中改写。

#[cfg(target_os = "windows")]
mod windows;

#[cfg(target_os = "windows")]
pub use windows::install;

/// 非 Windows 上什么也不做（窗口外观交给系统），但保留同名入口。
#[cfg(not(target_os = "windows"))]
pub fn install(_window: &tauri::WebviewWindow) {}
