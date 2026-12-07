//! 日志保留策略：按天分文件，只按「7 天」与「10MB」两个口径删旧的。
//!
//! 调用时机：`init`、跨天第一次写、以及累计写满 256 KiB（见 `core.rs`）。
//! 硬约束：**正在写的那个文件永不参与清理**（`keep` 参数），否则一个超过 10MB 的
//! 当天文件会被自己删掉，后续写入全部落进已删除的句柄。

use std::fs;
use std::path::Path;
use std::time::{Duration, SystemTime};

use super::core::{FILE_PREFIX, FILE_SUFFIX};

/// 保留天数（按 mtime）。
const MAX_AGE: Duration = Duration::from_secs(7 * 24 * 60 * 60);
/// 全部日志文件的总量上限（含正在写的那个文件）。
const MAX_TOTAL_BYTES: u64 = 10 * 1024 * 1024;

struct Entry {
    path: std::path::PathBuf,
    modified: SystemTime,
    size: u64,
}

/// 清理过期与超量日志。任何错误都静默忽略：清理失败不该影响业务。
///
/// `keep` 是当前正在写入的文件：它不删、不算进「可被删的旧文件」，
/// 但它的体积仍然计入总量——这样「今天已经写了 12MB」时会先清光更旧的，然后停手。
pub(crate) fn enforce(dir: &Path, now: SystemTime, keep: Option<&Path>) {
    let Ok(reader) = fs::read_dir(dir) else {
        return;
    };

    let mut entries: Vec<Entry> = Vec::new();
    let mut keep_size: u64 = 0;
    for item in reader.flatten() {
        let path = item.path();
        let Ok(meta) = item.metadata() else {
            continue;
        };
        if !meta.is_file() {
            continue;
        }
        if keep.is_some_and(|keep| keep == path.as_path()) {
            keep_size = keep_size.saturating_add(meta.len());
            continue;
        }
        let Some(name) = path.file_name().and_then(|name| name.to_str()) else {
            continue;
        };
        if !name.starts_with(FILE_PREFIX) || !name.ends_with(FILE_SUFFIX) {
            continue;
        }
        let modified = meta.modified().unwrap_or(now);
        entries.push(Entry {
            path,
            modified,
            size: meta.len(),
        });
    }

    // 第一轮：超过 7 天的直接删。
    let mut kept: Vec<Entry> = Vec::with_capacity(entries.len());
    for entry in entries {
        let expired = now
            .duration_since(entry.modified)
            .map(|age| age > MAX_AGE)
            .unwrap_or(false);
        if expired {
            let _ = fs::remove_file(&entry.path);
        } else {
            kept.push(entry);
        }
    }

    // 第二轮：总量（含正在写的文件）超过 10MB 就从最旧的开始删，直到不超。
    // 如果正在写的文件自己就超过 10MB，删光旧文件后停手，绝不删它。
    let mut total: u64 = kept.iter().map(|entry| entry.size).sum::<u64>() + keep_size;
    if total <= MAX_TOTAL_BYTES {
        return;
    }
    kept.sort_by_key(|entry| entry.modified);
    for entry in kept {
        if total <= MAX_TOTAL_BYTES {
            break;
        }
        if fs::remove_file(&entry.path).is_ok() {
            total = total.saturating_sub(entry.size);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;

    fn temp_dir(tag: &str) -> std::path::PathBuf {
        let dir =
            std::env::temp_dir().join(format!("zsvn-retention-{}-{}", tag, std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).expect("create temp");
        dir
    }

    fn make(dir: &Path, name: &str, bytes: usize) -> std::path::PathBuf {
        let path = dir.join(name);
        let mut file = fs::File::create(&path).expect("create log");
        file.write_all(&vec![b'x'; bytes]).expect("write log");
        path
    }

    #[test]
    fn drops_everything_older_than_seven_days() {
        let dir = temp_dir("age");
        let old = make(&dir, "zsvn-2024-01-01.log", 32);
        let foreign = make(&dir, "other.log", 32);

        // 把「现在」推到 10 天后：这样两个文件都超过 7 天，不需要改 mtime（也就零依赖）。
        let later = SystemTime::now() + Duration::from_secs(10 * 24 * 60 * 60);
        enforce(&dir, later, None);

        assert!(!old.exists(), "过期的 zsvn-*.log 应被删掉");
        assert!(foreign.exists(), "不是本项目的文件不该被碰");

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn trims_total_size_down_to_ten_megabytes() {
        let dir = temp_dir("size");
        for index in 0..9 {
            make(&dir, &format!("zsvn-2024-12-0{index}.log"), 2 * 1024 * 1024);
        }

        enforce(&dir, SystemTime::now(), None);

        let mut count = 0_usize;
        let mut total = 0_u64;
        for item in fs::read_dir(&dir).expect("read dir").flatten() {
            total += item.metadata().map(|meta| meta.len()).unwrap_or(0);
            count += 1;
        }
        assert!(total <= MAX_TOTAL_BYTES, "清理后总量 {total} 应 <= 10MB");
        assert!(count < 9, "至少要删掉一个文件，实际剩 {count} 个");

        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn never_deletes_the_file_being_written() {
        let dir = temp_dir("keep");
        for index in 0..7 {
            make(&dir, &format!("zsvn-2024-11-0{index}.log"), 2 * 1024 * 1024);
        }
        // 当天文件自己就 12MB：单靠「先删最旧的」救不回来，必须靠 keep 保住它。
        let today = make(&dir, "zsvn-2026-01-02.log", 12 * 1024 * 1024);

        enforce(&dir, SystemTime::now(), Some(&today));

        assert!(today.exists(), "正在写的当天文件绝不能删");
        let remaining = fs::read_dir(&dir).expect("read dir").flatten().count();
        assert_eq!(remaining, 1, "7 个旧文件都应被清掉，实际剩 {remaining} 个");

        let _ = fs::remove_dir_all(&dir);
    }
}
