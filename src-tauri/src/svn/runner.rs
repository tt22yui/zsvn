use std::io::Read;
use std::path::Path;
use std::process::{Command, Stdio};
use std::time::Duration;

use wait_timeout::ChildExt;

use crate::contract::AppError;

/// 一次子进程的完整结果。
pub struct RunOutput {
    pub ok: bool,
    pub code: Option<i32>,
    pub stdout: String,
    pub stderr: String,
}

/// 跑 svn。`--non-interactive` 永远放在子命令之前，避免任何认证/冲突提示卡住进程。
pub fn run(cwd: &Path, args: &[&str], timeout: Duration) -> Result<RunOutput, AppError> {
    let mut full: Vec<&str> = Vec::with_capacity(args.len() + 1);
    full.push("--non-interactive");
    full.extend_from_slice(args);
    run_tool("svn", cwd, &full, timeout)
}

/// 跑任意工具（`svnversion` 是独立可执行文件，不是 svn 的子命令）。
///
/// stdout / stderr 用独立线程读：只 `wait_timeout` 不读管道，输出超过管道缓冲区时
/// 子进程会阻塞在 write 上，最后表现成「svn 卡住」。
pub fn run_tool(
    tool: &str,
    cwd: &Path,
    args: &[&str],
    timeout: Duration,
) -> Result<RunOutput, AppError> {
    let mut command = Command::new(tool);
    command
        .current_dir(cwd)
        .args(args)
        .env("LC_ALL", "C.UTF-8")
        .env("LANG", "C.UTF-8")
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let mut child = command.spawn().map_err(|err| {
        if err.kind() == std::io::ErrorKind::NotFound {
            AppError::svn_missing()
        } else {
            AppError::io(err)
        }
    })?;

    let mut stdout = child.stdout.take().expect("stdout piped");
    let mut stderr = child.stderr.take().expect("stderr piped");
    let stdout_thread = std::thread::spawn(move || {
        let mut buf = Vec::new();
        let _ = stdout.read_to_end(&mut buf);
        buf
    });
    let stderr_thread = std::thread::spawn(move || {
        let mut buf = Vec::new();
        let _ = stderr.read_to_end(&mut buf);
        buf
    });

    let status = child.wait_timeout(timeout).map_err(AppError::io)?;
    let timed_out = status.is_none();
    if timed_out {
        let _ = child.kill();
        let _ = child.wait();
    }

    let stdout = String::from_utf8_lossy(&stdout_thread.join().unwrap_or_default()).to_string();
    let stderr = String::from_utf8_lossy(&stderr_thread.join().unwrap_or_default()).to_string();

    if timed_out {
        return Err(AppError::timeout(tool).with_detail(stderr));
    }

    let status = status.expect("checked");
    Ok(RunOutput {
        ok: status.success(),
        code: status.code(),
        stdout,
        stderr,
    })
}

pub fn failure(action: &str, out: &RunOutput) -> AppError {
    let detail = format!(
        "exit={:?}\n--- stderr ---\n{}\n--- stdout ---\n{}",
        out.code,
        out.stderr.trim_end(),
        out.stdout.trim_end()
    );
    AppError::new("SVN_FAILED", format!("svn {action} 失败")).with_detail(detail)
}

/// `svn --version --quiet`，失败即 None（不抛错，探测要能降级）。
pub fn version() -> Option<String> {
    let out = Command::new("svn")
        .args(["--version", "--quiet"])
        .stdin(Stdio::null())
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&out.stdout).trim().to_string();
    if text.is_empty() {
        None
    } else {
        Some(text)
    }
}
