//! 一行日志的成形与落盘：脱敏、截断、追加写。
//!
//! 脱敏不追求完美，只保证「不把本机绝对路径、邮箱、提交里的凭据写进文件」。
//! 口径分两步：
//!
//! 1. **按字符扫路径跨度**——路径里可以有空格（`C:\Program Files\…`、
//!    `\\server\My Dir\…`），所以不能先按空白切 token；遇到盘符、UNC 或
//!    Unix 绝对路径起点就一整天吞掉，直到中文、引号或行尾。
//! 2. 剩下的按 token 判邮箱，压空白，最后限长 2048 字节。

use std::fs::File;
use std::io::Write;
use std::time::SystemTime;

use super::date;

/// 单条消息的上限（字节）。超过就截断并补一个省略号。
const MAX_MESSAGE_BYTES: usize = 2048;

/// 绝对路径占位符。
const PATH_TAG: &str = "<path>";
/// 邮箱占位符。
const EMAIL_TAG: &str = "<email>";

/// 脱敏 + 单行化 + 截断。
pub(crate) fn mask(text: &str) -> String {
    let without_paths = mask_paths(text);
    let mut out = String::with_capacity(without_paths.len().min(MAX_MESSAGE_BYTES));
    for piece in without_paths.split_whitespace() {
        if !out.is_empty() {
            out.push(' ');
        }
        out.push_str(&mask_email(piece));
    }
    truncate(out)
}

/// 把每一段绝对路径整体替换成 `<path>`。
///
/// 终点：中文、中英文引号、中文标点或行尾——这四类之后的字符一定是人在说话，
/// 不是路径的一部分（`…\a.txt 打不开` 里那个「打不开」必须留下）。
/// 跨度里的空格是路径的一部分（`Program Files`），只有**尾随**空格退回给正文。
fn mask_paths(text: &str) -> String {
    let chars: Vec<char> = text.chars().collect();
    let mut out = String::with_capacity(text.len());
    let mut index = 0_usize;

    while index < chars.len() {
        if !starts_path(&chars, index) {
            out.push(chars[index]);
            index += 1;
            continue;
        }

        // 紧贴路径前面的引号是分隔符，一起吃掉：`'C:\a.txt'` → `<path>`。
        while matches!(out.chars().last(), Some('\'') | Some('"')) {
            out.pop();
        }

        let mut end = index;
        while end < chars.len() {
            let ch = chars[end];
            if ch == '\'' || ch == '"' || is_cjk(ch) || is_cjk_punct(ch) {
                break;
            }
            end += 1;
        }

        // 跨度里的尾随空白不算路径（`…a.txt 失败` 的那个空格要还给正文）。
        let mut trimmed = end;
        while trimmed > index && chars[trimmed - 1].is_whitespace() {
            trimmed -= 1;
        }

        out.push_str(PATH_TAG);
        if trimmed < end {
            out.push(' ');
        }
        index = end;
        // 紧跟的闭引号也是分隔符。
        if index < chars.len() && (chars[index] == '\'' || chars[index] == '"') {
            index += 1;
        }
    }

    out
}

/// 当前位置是不是一段绝对路径的起点。
fn starts_path(chars: &[char], index: usize) -> bool {
    let ch = chars[index];

    // Windows 盘符：`C:\` / `C:/`
    if ch.is_ascii_alphabetic()
        && chars.get(index + 1) == Some(&':')
        && matches!(chars.get(index + 2), Some('\\') | Some('/'))
    {
        // 前面紧挨着字母数字说明不是盘符（`abcC:\x` 这类）。
        return index == 0 || !chars[index - 1].is_ascii_alphanumeric();
    }

    // UNC：`\\server\share`
    if ch == '\\' && chars.get(index + 1) == Some(&'\\') {
        return true;
    }

    // 类 Unix 绝对路径：起点必须在边界上，且第一段里还有一个 '/'。
    // 后一条是为了不把 `1/2` 这种普通文本当成路径。
    if ch == '/' {
        let boundary = index == 0
            || chars[index - 1].is_whitespace()
            || matches!(
                chars[index - 1],
                '\'' | '"' | '(' | '[' | '{' | '，' | '。' | '；' | '、'
            );
        if !boundary {
            return false;
        }
        let mut probe = index + 1;
        while probe < chars.len() {
            let next = chars[probe];
            if next.is_whitespace() || is_cjk(next) || is_cjk_punct(next) {
                return false;
            }
            if next == '/' {
                return true;
            }
            probe += 1;
        }
        return false;
    }

    false
}

/// CJK 表意文字（含扩展 A 与兼容区）：日志正文几乎都是中文，用它当路径终点最可靠。
fn is_cjk(ch: char) -> bool {
    matches!(ch as u32, 0x3400..=0x4DBF | 0x4E00..=0x9FFF | 0xF900..=0xFAFF)
}

/// 中文标点：路径后面接「，打不开」时，标点同样意味着正文开始。
fn is_cjk_punct(ch: char) -> bool {
    matches!(
        ch,
        '，' | '。' | '；' | '、' | '）' | '】' | '》' | '？' | '！' | '：' | '…'
    )
}

/// 单 token 判邮箱。
fn mask_email(token: &str) -> String {
    let bare = trim_wrapping(token);
    if looks_like_email(bare) {
        return EMAIL_TAG.to_string();
    }
    token.to_string()
}

/// 去掉包裹 token 的标点（引号、括号、句号等），只用于判定，输出仍是原 token。
fn trim_wrapping(token: &str) -> &str {
    token.trim_matches(|c: char| {
        matches!(
            c,
            '\'' | '"'
                | '`'
                | '('
                | ')'
                | '['
                | ']'
                | '{'
                | '}'
                | ','
                | ';'
                | ':'
                | '.'
                | '<'
                | '>'
        )
    })
}

/// `name@host.tld`：本地部分非空、域名里有点、且不含路径分隔符。
fn looks_like_email(token: &str) -> bool {
    let Some((local, domain)) = token.split_once('@') else {
        return false;
    };
    !local.is_empty()
        && domain.contains('.')
        && !domain.contains('/')
        && !domain.contains('\\')
        && !domain.contains('@')
}

/// 按字节上限截断，且不切坏 UTF-8。
fn truncate(text: String) -> String {
    if text.len() <= MAX_MESSAGE_BYTES {
        return text;
    }
    let limit = MAX_MESSAGE_BYTES - '…'.len_utf8();
    let mut cut = limit;
    while cut > 0 && !text.is_char_boundary(cut) {
        cut -= 1;
    }
    let mut out = text[..cut].to_string();
    out.push('…');
    out
}

/// 固定 5 段的一行：`时间 [级别] [tag] 消息`。
pub(crate) fn line(now: SystemTime, level: &str, tag: &str, msg: &str) -> String {
    let tag = mask(tag);
    let message = mask(msg);
    format!(
        "{} [{}] [{}] {}\n",
        date::timestamp(now),
        level,
        tag,
        message
    )
}

/// 追加写一行并立刻 flush：不用 `BufWriter`，崩溃时不会丢最后一行。
pub(crate) fn append(file: &mut File, rendered: &str) -> std::io::Result<()> {
    file.write_all(rendered.as_bytes())?;
    file.flush()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn masks_windows_absolute_path() {
        let masked = mask("打开 C:\\Users\\x\\wc\\a.txt 失败");
        assert_eq!(masked, "打开 <path> 失败");
    }

    #[test]
    fn masks_email_and_quoted_path() {
        assert_eq!(mask("联系 dev@example.com"), "联系 <email>");
        assert_eq!(mask("'C:\\wc\\a.txt'"), "<path>");
    }

    #[test]
    fn keeps_ordinary_text() {
        assert_eq!(mask("svn update 超时 300s"), "svn update 超时 300s");
        assert_eq!(mask("比例 1/2 正常"), "比例 1/2 正常");
    }

    #[test]
    fn collapses_newlines() {
        assert_eq!(mask("第一行\n第二行\t第三行"), "第一行 第二行 第三行");
    }

    #[test]
    fn truncates_long_message() {
        let long = "a".repeat(4096);
        let masked = mask(&long);
        assert!(masked.len() <= MAX_MESSAGE_BYTES);
        assert!(masked.ends_with('…'));
    }

    #[test]
    fn masks_drive_path_with_spaces() {
        let masked = mask("打开 C:\\Program Files\\x\\wc\\a.txt 失败");
        assert_eq!(masked, "打开 <path> 失败");
        assert!(!masked.contains("Files\\"), "带空格的后半截不能漏出去");
    }

    #[test]
    fn masks_unc_path_with_spaces() {
        let masked = mask("读取 \\\\server\\share\\My Dir\\a.txt 失败");
        assert_eq!(masked, "读取 <path> 失败");
        assert!(!masked.contains("My Dir"), "UNC 里的空格段不能漏出去");
    }

    #[test]
    fn keeps_chinese_text_after_spaced_path() {
        let masked = mask("C:\\Program Files\\My Dir\\a.txt 打不开，请检查权限");
        assert!(!masked.contains("Files\\"));
        assert!(!masked.contains("My Dir"));
        assert!(
            masked.contains("打不开"),
            "路径后面的中文必须留下：{masked}"
        );
        assert!(masked.contains("请检查权限"));
    }
}
