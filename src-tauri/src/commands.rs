use crate::error::AppError;
use crate::model::{
    CommitResult, DiffResult, LogPage, RevisionDetail, StatusSnapshot, SvnProbe, UpdateReport,
    WcInfo,
};
use crate::svn;

/// 把阻塞的 svn 子进程挪出异步线程池。
async fn blocking<T, F>(task: F) -> Result<T, AppError>
where
    T: Send + 'static,
    F: FnOnce() -> Result<T, AppError> + Send + 'static,
{
    let joined = tokio::task::spawn_blocking(task)
        .await
        .map_err(|err| AppError::new("INTERNAL", "后台任务失败").with_detail(err.to_string()))?;
    joined
}

#[tauri::command]
pub async fn probe_svn() -> Result<SvnProbe, AppError> {
    blocking(|| Ok(svn::probe())).await
}

#[tauri::command]
pub async fn open_wc(path: String) -> Result<WcInfo, AppError> {
    blocking(move || svn::info::read(&path)).await
}

#[tauri::command]
pub async fn checkout(url: String, dir: String, depth: Option<String>) -> Result<WcInfo, AppError> {
    let depth = depth.unwrap_or_else(|| "infinity".to_string());
    blocking(move || svn::checkout::run(&url, &dir, &depth)).await
}

/// 启动参数里的工作副本路径：`zsvn <path>` / 文件管理器“打开方式”。
#[tauri::command]
pub fn initial_wc() -> Option<String> {
    std::env::args()
        .skip(1)
        .find(|arg| !arg.starts_with('-') && std::path::Path::new(arg).is_dir())
}

#[tauri::command(rename_all = "snake_case")]
pub async fn get_status(path: String, with_server: Option<bool>) -> Result<StatusSnapshot, AppError> {
    let with_server = with_server.unwrap_or(false);
    blocking(move || svn::status::snapshot(&path, with_server)).await
}

#[tauri::command]
pub async fn get_log(
    path: String,
    skip: Option<u32>,
    limit: Option<u32>,
    query: Option<String>,
) -> Result<LogPage, AppError> {
    blocking(move || {
        svn::log::page(
            &path,
            skip.unwrap_or(0),
            limit.unwrap_or(200),
            query.as_deref(),
        )
    })
    .await
}

#[tauri::command]
pub async fn get_revision(path: String, rev: u32) -> Result<RevisionDetail, AppError> {
    blocking(move || svn::log::revision(&path, rev)).await
}

#[tauri::command]
pub async fn update(path: String) -> Result<UpdateReport, AppError> {
    blocking(move || svn::update::run(&path)).await
}

#[tauri::command]
pub async fn commit(
    path: String,
    files: Vec<String>,
    message: String,
) -> Result<CommitResult, AppError> {
    blocking(move || svn::commit::run(&path, &files, &message)).await
}

#[tauri::command]
pub async fn diff(path: String, file: String, rev: Option<u32>) -> Result<DiffResult, AppError> {
    blocking(move || svn::diff::run(&path, &file, rev)).await
}

#[tauri::command]
pub async fn resolve(path: String, file: String) -> Result<(), AppError> {
    blocking(move || {
        let root = svn::info::wc_root(&path)?;
        let file = svn::sanitize_rel(&file)?;
        let out = svn::runner::run(
            &root,
            &["resolve", "--accept", "working", "--", &file],
            svn::LOCAL_TIMEOUT,
        )?;
        if !out.ok {
            return Err(svn::runner::failure("resolve", &out));
        }
        Ok(())
    })
    .await
}

/// 在系统文件管理器里打开工作副本目录。
///
/// 只接受已存在的目录；用 `Command` + 参数数组启动系统程序，不经过 shell。
#[tauri::command]
pub async fn open_folder(path: String) -> Result<(), AppError> {
    blocking(move || {
        let target = std::path::Path::new(&path);
        if !target.is_dir() {
            return Err(AppError::path_missing(&path));
        }

        #[cfg(target_os = "windows")]
        let mut command = std::process::Command::new("explorer");
        #[cfg(target_os = "macos")]
        let mut command = std::process::Command::new("open");
        #[cfg(all(unix, not(target_os = "macos")))]
        let mut command = std::process::Command::new("xdg-open");

        command
            .arg(target)
            .spawn()
            .map_err(|err| AppError::new("IO", "无法打开文件管理器").with_detail(err.to_string()))?;
        Ok(())
    })
    .await
}
