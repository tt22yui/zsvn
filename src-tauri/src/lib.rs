//! zsvn 应用入口。
//!
//! 只做装配：注册插件、命令表、启动窗口。业务在 `svn/`，IPC 契约在 `model.rs`。

mod commands;
mod error;
mod model;
mod svn;
mod window_ext;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            // 主路径是前端画完两帧后 show（见 src/main.tsx）。
            // 隐藏窗口里的 rAF 在个别 WebView2 版本会被节流；这里兜底 1.5s 再 show 一次，
            // 保证「前端脚本失败时至少能看到窗口」，也让启动不会永远黑着。
            use tauri::Manager;
            if let Some(window) = app.get_webview_window("main") {
                window_ext::install(&window);
            }
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                std::thread::sleep(std::time::Duration::from_millis(1500));
                if let Some(window) = handle.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::probe_svn,
            commands::open_wc,
            commands::checkout,
            commands::initial_wc,
            commands::get_status,
            commands::get_log,
            commands::get_revision,
            commands::update,
            commands::commit,
            commands::diff,
            commands::resolve,
            commands::open_folder,
        ])
        .run(tauri::generate_context!())
        .expect("error while running zsvn");
}
