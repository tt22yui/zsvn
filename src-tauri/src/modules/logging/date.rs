//! 日期工具：只做 `SystemTime` → `YYYY-MM-DD` / `YYYY-MM-DDTHH:MM:SSZ`。
//!
//! 不引 `chrono`：日志只需要 UTC 的年月日与时分秒，标准库给的秒数足够，
//! 公历换算用 Howard Hinnant 的 `civil_from_days`（整数运算，无查表、无时区）。

use std::time::{SystemTime, UNIX_EPOCH};

const SECS_PER_DAY: i64 = 86_400;

/// UNIX 秒 → (year, month, day)。
fn civil_from_days(days: i64) -> (i64, u32, u32) {
    // 把纪元挪到 0000-03-01，让闰日落在一年末尾。
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = z - era * 146_097; // [0, 146096]
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365; // [0, 399]
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100); // [0, 365]
    let mp = (5 * doy + 2) / 153; // [0, 11]，3 月为 0
    let day = (doy - (153 * mp + 2) / 5 + 1) as u32; // [1, 31]
    let month = if mp < 10 { mp + 3 } else { mp - 9 } as u32; // [1, 12]
    (y + i64::from(month <= 2), month, day)
}

/// 距 UNIX 纪元的整秒数（早于 1970 时为负）。
fn unix_secs(at: SystemTime) -> i64 {
    match at.duration_since(UNIX_EPOCH) {
        Ok(gap) => gap.as_secs() as i64,
        Err(err) => -(err.duration().as_secs() as i64),
    }
}

/// 日志文件的日期键：`"2025-01-02"`（UTC，避免跨时区机器上文件名来回跳）。
pub(crate) fn day_key(at: SystemTime) -> String {
    let secs = unix_secs(at);
    // 向下取整：1970 之前的时间也要落到正确的一天。
    let days = secs.div_euclid(SECS_PER_DAY);
    let (year, month, day) = civil_from_days(days);
    format!("{year:04}-{month:02}-{day:02}")
}

/// 行首时间戳：`"2025-01-02T03:04:05Z"`。
pub(crate) fn timestamp(at: SystemTime) -> String {
    let secs = unix_secs(at);
    let days = secs.div_euclid(SECS_PER_DAY);
    let of_day = secs.rem_euclid(SECS_PER_DAY);
    let (year, month, day) = civil_from_days(days);
    let hour = of_day / 3_600;
    let minute = (of_day % 3_600) / 60;
    let second = of_day % 60;
    format!("{year:04}-{month:02}-{day:02}T{hour:02}:{minute:02}:{second:02}Z")
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Duration;

    fn at(secs: u64) -> SystemTime {
        UNIX_EPOCH + Duration::from_secs(secs)
    }

    #[test]
    fn epoch_is_1970_01_01() {
        assert_eq!(day_key(at(0)), "1970-01-01");
        assert_eq!(timestamp(at(0)), "1970-01-01T00:00:00Z");
    }

    #[test]
    fn leap_day_2000() {
        // 2000-02-29 00:00:00Z
        assert_eq!(day_key(at(951_782_400)), "2000-02-29");
    }

    #[test]
    fn leap_day_2024() {
        // 2024-02-29 12:34:56Z
        assert_eq!(day_key(at(1_709_210_096)), "2024-02-29");
        assert_eq!(timestamp(at(1_709_210_096)), "2024-02-29T12:34:56Z");
    }

    #[test]
    fn year_2038_rollover() {
        // i32 时间戳溢出的那一刻：2038-01-19T03:14:07Z
        assert_eq!(day_key(at(2_147_483_647)), "2038-01-19");
        assert_eq!(timestamp(at(2_147_483_647)), "2038-01-19T03:14:07Z");
    }

    #[test]
    fn before_epoch_still_maps() {
        // 1969-12-31T23:59:59Z
        let before = UNIX_EPOCH - Duration::from_secs(1);
        assert_eq!(day_key(before), "1969-12-31");
    }
}
