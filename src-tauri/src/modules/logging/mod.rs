//! 诊断日志：零依赖、默认零落盘。
//!
//! 只用 `std::fs` 与 `tauri::path()`，不引 `log`/`tracing`/`tauri-plugin-log`。
//!
//! 开关的三个来源（优先级从高到低）：
//!   1. 命令行含 `--enable-log`
//!   2. 环境变量 `ZSVN_ENABLE_LOG=1`
//!   3. `app_config_dir()/diagnostics.flag` 存在（设置页上次开启过）
//!
//! 默认关闭时 `error/warn/info` 在第一个原子读就返回：
//! **不创建目录、不打开文件**，用户机器上不会凭空多出 `logs/`。
//!
//! 对外开放的只有：`init` / `set_enabled` / `enabled` / `error` / `warn` / `info` /
//! `flush` / `current_file`，以及 `log_error!` / `log_warn!` / `log_info!` 三个宏。

pub(crate) mod commands;
mod core;
mod date;
mod retention;
mod writer;

use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, MutexGuard, OnceLock};

use tauri::Manager;

use self::core::Sink;

/// 设置页开关落成的标记文件（放在配置目录，不影响日志目录的存在性）。
const FLAG_FILE: &str = "diagnostics.flag";

/// 日志级别。固定三档：只有失败路径值得记录，没有 DEBUG。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Level {
    Error,
    Warn,
    Info,
}

impl Level {
    fn as_str(self) -> &'static str {
        match self {
            Level::Error => "ERROR",
            Level::Warn => "WARN",
            Level::Info => "INFO",
        }
    }
}

struct State {
    /// 开关状态：热路径上唯一要读的东西。
    enabled: AtomicBool,
    /// `init` 只生效一次（重复调用返回当前状态）。
    initialized: AtomicBool,
    sink: Mutex<Option<Sink>>,
}

fn state() -> &'static State {
    static STATE: OnceLock<State> = OnceLock::new();
    STATE.get_or_init(|| State {
        enabled: AtomicBool::new(false),
        initialized: AtomicBool::new(false),
        sink: Mutex::new(None),
    })
}

/// 取锁但绝不被 poison 拖下水：panic 过的线程让日志降级，不能让日志再 panic。
fn guard<T>(slot: &Mutex<T>) -> MutexGuard<'_, T> {
    slot.lock().unwrap_or_else(|poison| poison.into_inner())
}

/// 幂等初始化。返回最终是否启用。
pub fn init(app: &tauri::AppHandle) -> bool {
    let st = state();
    if st.initialized.swap(true, Ordering::SeqCst) {
        return enabled();
    }
    install_panic_hook();
    if !requested(app) {
        return false;
    }
    if !attach(app) {
        return false;
    }
    info("logging", "诊断日志已开启");
    enabled()
}

/// 设置页开关。开启时写 flag（下次启动 `init` 直接生效），关闭时删 flag 并关 sink。
pub fn set_enabled(app: &tauri::AppHandle, on: bool) -> bool {
    let flag = flag_path(app);
    if on {
        if let Some(path) = flag.as_ref() {
            if let Some(parent) = path.parent() {
                let _ = std::fs::create_dir_all(parent);
            }
            let _ = std::fs::write(path, b"1\n");
        }
        if !attach(app) {
            return false;
        }
        info("logging", format!("诊断日志已开启: {}", current_name()));
        return enabled();
    }

    if let Some(path) = flag.as_ref() {
        let _ = std::fs::remove_file(path);
    }
    info("logging", "诊断日志已关闭");
    flush();
    state().enabled.store(false, Ordering::SeqCst);
    *guard(&state().sink) = None;
    false
}

/// 当前开关状态。
pub fn enabled() -> bool {
    state().enabled.load(Ordering::Relaxed)
}

/// 记录一条错误。关闭状态是 3 次原子读以内的 no-op。
pub fn error(tag: &str, msg: impl AsRef<str>) {
    record(Level::Error, tag, msg.as_ref());
}

/// 记录一条告警。
pub fn warn(tag: &str, msg: impl AsRef<str>) {
    record(Level::Warn, tag, msg.as_ref());
}

/// 记录一条信息（只在启动/开关这类一次性事件上用）。
pub fn info(tag: &str, msg: impl AsRef<str>) {
    record(Level::Info, tag, msg.as_ref());
}

/// 立刻把缓冲刷到磁盘（当前实现每行都 flush，这里供退出前显式收尾）。
pub fn flush() {
    let st = state();
    let mut slot = guard(&st.sink);
    if let Some(sink) = slot.as_mut() {
        sink.flush();
    }
}

/// 当前生效的日志文件；关闭时为 `None`。
pub fn current_file() -> Option<PathBuf> {
    let st = state();
    let slot = guard(&st.sink);
    slot.as_ref().map(|sink| sink.path().to_path_buf())
}

fn record(level: Level, tag: &str, msg: &str) {
    if !enabled() {
        return;
    }
    let st = state();
    let mut slot = guard(&st.sink);
    let Some(sink) = slot.as_mut() else {
        return;
    };
    // 写盘失败（磁盘满 / 文件被占用）不向上传播：日志坏了不该影响业务。
    let _ = sink.write(level.as_str(), tag, msg);
}

/// 文件名（不含目录）：诊断信息里只暴露 `zsvn-2026-01-01.log`，不暴露绝对路径。
fn current_name() -> String {
    current_file()
        .and_then(|path| {
            path.file_name()
                .map(|name| name.to_string_lossy().into_owned())
        })
        .unwrap_or_default()
}

fn flag_path(app: &tauri::AppHandle) -> Option<PathBuf> {
    app.path()
        .app_config_dir()
        .ok()
        .map(|dir| dir.join(FLAG_FILE))
}

/// 三个来源任一命中即开启。
fn requested(app: &tauri::AppHandle) -> bool {
    if std::env::args().any(|arg| arg == "--enable-log") {
        return true;
    }
    if matches!(std::env::var("ZSVN_ENABLE_LOG").as_deref(), Ok("1")) {
        return true;
    }
    // 设置页的开关要能影响**下次启动**，所以 flag 文件也算一个来源。
    flag_path(app).map(|path| path.is_file()).unwrap_or(false)
}

/// 打开 sink 并置为启用。失败时保持关闭，且不留下半开的句柄。
fn attach(app: &tauri::AppHandle) -> bool {
    let st = state();
    let Ok(dir) = app.path().app_log_dir() else {
        st.enabled.store(false, Ordering::SeqCst);
        return false;
    };
    match Sink::open(&dir) {
        Ok(sink) => {
            *guard(&st.sink) = Some(sink);
            st.enabled.store(true, Ordering::SeqCst);
            true
        }
        Err(_) => {
            st.enabled.store(false, Ordering::SeqCst);
            false
        }
    }
}

/// panic 摘要（不含 backtrace）也要落盘，这是最容易在用户机器上丢的一类信息。
fn install_panic_hook() {
    let previous = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |info| {
        let payload = info.payload();
        let text = if let Some(text) = payload.downcast_ref::<&str>() {
            (*text).to_string()
        } else if let Some(text) = payload.downcast_ref::<String>() {
            text.clone()
        } else {
            "未知 panic".to_string()
        };
        let place = info
            .location()
            .map(|loc| format!("{}:{}", loc.file(), loc.line()))
            .unwrap_or_default();
        error("panic", format!("{text} @ {place}"));
        previous(info);
    }));
}

#[macro_export]
macro_rules! log_error {
    ($tag:expr, $($arg:tt)*) => {
        $crate::modules::logging::error($tag, format!($($arg)*))
    };
}

#[macro_export]
macro_rules! log_warn {
    ($tag:expr, $($arg:tt)*) => {
        $crate::modules::logging::warn($tag, format!($($arg)*))
    };
}

#[macro_export]
macro_rules! log_info {
    ($tag:expr, $($arg:tt)*) => {
        $crate::modules::logging::info($tag, format!($($arg)*))
    };
}
