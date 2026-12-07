//! 日志写入内核：一个按天切分的追加写句柄。
//!
//! 句柄本身不关心开关与并发（那是 `mod.rs` 的状态机的事），只负责：
//! 「今天写哪个文件」「跨天时换文件」「写完立刻 flush」「写够一定量就清一次旧文件」。

use std::fs::{File, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

use super::date;
use super::retention;
use super::writer;

/// 文件名前缀与后缀，`retention` 用同一组常量筛选。
pub(crate) const FILE_PREFIX: &str = "zsvn-";
pub(crate) const FILE_SUFFIX: &str = ".log";

/// 每写满这么多字节就跑一次保留策略。
///
/// 只靠 `init` 与跨天清理的话，一个开着不关的进程可以一天之内把日志写爆 10MB 上限；
/// 256 KiB 的间隔让清理足够及时，又不会每行都遍历目录。
const ENFORCE_EVERY_BYTES: u64 = 256 * 1024;

/// 当前打开的日志文件。
pub(crate) struct Sink {
    file: File,
    day: String,
    path: PathBuf,
    /// 距上次清理累计写入的字节数。
    pending: u64,
}

impl Sink {
    /// 打开「今天」的文件，顺带跑一次保留策略。
    pub(crate) fn open(dir: &Path) -> std::io::Result<Self> {
        Self::open_for_day(dir, date::day_key(SystemTime::now()))
    }

    fn open_for_day(dir: &Path, day: String) -> std::io::Result<Self> {
        std::fs::create_dir_all(dir)?;
        let path = dir.join(format!("{FILE_PREFIX}{day}{FILE_SUFFIX}"));
        // append + create：进程重启不会覆盖昨天的内容。
        let file = OpenOptions::new().create(true).append(true).open(&path)?;
        // 传 `Some(&path)`：正在写的这个文件永远不参与清理，哪怕它自己已经超过 10MB。
        retention::enforce(dir, SystemTime::now(), Some(&path));
        Ok(Self {
            file,
            day,
            path,
            pending: 0,
        })
    }

    pub(crate) fn path(&self) -> &Path {
        &self.path
    }

    /// 写一行。跨天时自动换文件；累计写入够 256 KiB 时清一次旧文件。
    pub(crate) fn write(&mut self, level: &str, tag: &str, msg: &str) -> std::io::Result<()> {
        let now = SystemTime::now();
        let today = date::day_key(now);
        if today != self.day {
            let dir = self.dir();
            *self = Self::open_for_day(&dir, today)?;
        }

        let rendered = writer::line(now, level, tag, msg);
        writer::append(&mut self.file, &rendered)?;

        self.pending = self.pending.saturating_add(rendered.len() as u64);
        if self.pending >= ENFORCE_EVERY_BYTES {
            self.pending = 0;
            let dir = self.dir();
            retention::enforce(&dir, SystemTime::now(), Some(&self.path));
        }
        Ok(())
    }

    /// 句柄内部没有缓冲，这里只是把「立刻可见」这件事写明。
    pub(crate) fn flush(&mut self) {
        let _ = self.file.flush();
    }

    fn dir(&self) -> PathBuf {
        self.path
            .parent()
            .map(Path::to_path_buf)
            .unwrap_or_else(|| PathBuf::from("."))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn writes_one_line_per_call_and_appends() {
        let dir = std::env::temp_dir().join(format!("zsvn-sink-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);

        let mut sink = Sink::open(&dir).expect("open sink");
        let path = sink.path().to_path_buf();
        sink.write("ERROR", "boot", "第一行").expect("write 1");
        sink.write("WARN", "window", "第二行").expect("write 2");
        sink.flush();

        let text = std::fs::read_to_string(&path).expect("read log");
        let lines: Vec<&str> = text.lines().collect();
        assert_eq!(lines.len(), 2, "每次 write 恰好一行");
        assert!(lines[0].contains("[ERROR] [boot] 第一行"), "行格式为 5 段");
        assert!(lines[1].contains("[WARN] [window] 第二行"));
        assert!(path
            .file_name()
            .and_then(|name| name.to_str())
            .map(|name| name.starts_with(FILE_PREFIX) && name.ends_with(FILE_SUFFIX))
            .unwrap_or(false));

        let _ = std::fs::remove_dir_all(&dir);
    }
}
