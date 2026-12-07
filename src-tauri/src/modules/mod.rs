//! IPC 适配层：8 个 feature 模块 + 一张命令表。
//!
//! 每个模块只做三件事：`#[tauri::command]`、补参数默认值、把 `AppError` 交回前端。
//! 真正的实现都在 `svn/`（服务层）与 `contract/`（契约层），所以模块之间**互为 0 import**。
//!
//! `generate_handler!` 全仓只允许出现在这里：它展开出的闭包按值吞掉 `Invoke`，
//! 两个闭包无法链式组合，跨模块拼宏只会换来一次编译失败。

pub mod changes;
pub mod commit;
pub mod diff;
pub mod env;
pub mod history;
pub mod logging;
pub mod update;
pub mod workspace;

use tauri::{Builder, Wry};

/// 把 14 条命令一次性挂到 builder 上。
pub fn register(builder: Builder<Wry>) -> Builder<Wry> {
    builder.invoke_handler(tauri::generate_handler![
        env::commands::probe_svn,
        workspace::commands::open_wc,
        workspace::commands::checkout,
        workspace::commands::initial_wc,
        workspace::commands::open_folder,
        changes::commands::get_status,
        changes::commands::resolve,
        history::commands::get_log,
        history::commands::get_revision,
        update::commands::update,
        commit::commands::commit,
        diff::commands::diff,
        logging::commands::set_diagnostics,
        logging::commands::get_diagnostics,
    ])
}
