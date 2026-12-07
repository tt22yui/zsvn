//! 阻塞原语：把 svn 子进程挪出异步线程池。
//!
//! 这是**业务错误的唯一日志收口**：所有命令都走这里，所以只需在这一处埋点，
//! 就能保证「每条失败命令都被记录一次」，又不会在 13 个 `commands.rs` 里各写一遍。

use crate::contract::AppError;
use crate::modules::logging;

/// 在阻塞线程池里跑一个返回 `Result` 的任务。
///
/// `tag` 用命令名（如 `get_status`），失败时原样写进日志的第一段。
pub async fn blocking<T, F>(tag: &'static str, task: F) -> Result<T, AppError>
where
    T: Send + 'static,
    F: FnOnce() -> Result<T, AppError> + Send + 'static,
{
    match tokio::task::spawn_blocking(task).await {
        Ok(Ok(value)) => Ok(value),
        Ok(Err(err)) => {
            let summary = err.to_string();
            logging::error(tag, summary);
            Err(err)
        }
        Err(err) => {
            let detail = err.to_string();
            logging::error(tag, format!("后台任务失败: {detail}"));
            Err(AppError::new("INTERNAL", "后台任务失败").with_detail(detail))
        }
    }
}
