use serde::Serialize;
use std::fmt;

/// 前端唯一契约：错误码 + 可直接展示的中文消息 + 原始细节。
///
/// 前端不解析 svn 的 stderr 文本：stderr 会随 svn 版本与系统语言变化，
/// 分支判断只认 `code`，`detail` 只用于展开查看。
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppError {
    pub code: String,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub detail: Option<String>,
}

impl AppError {
    pub fn new(code: &str, message: impl Into<String>) -> Self {
        Self {
            code: code.to_string(),
            message: message.into(),
            detail: None,
        }
    }

    pub fn with_detail(mut self, detail: impl Into<String>) -> Self {
        let detail = detail.into();
        if !detail.trim().is_empty() {
            self.detail = Some(detail);
        }
        self
    }

    pub fn io(err: std::io::Error) -> Self {
        Self::new("IO", "读写本机文件失败").with_detail(err.to_string())
    }

    pub fn not_a_wc(path: &str) -> Self {
        Self::new(
            "NOT_A_WC",
            "这个目录不是 SVN 工作副本（没有 .svn 元数据）",
        )
        .with_detail(path.to_string())
    }

    pub fn path_missing(path: &str) -> Self {
        Self::new("PATH_MISSING", "目录不存在或不是文件夹").with_detail(path.to_string())
    }

    pub fn invalid_path(path: &str) -> Self {
        Self::new("INVALID_PATH", "路径必须是工作副本内的相对路径").with_detail(path.to_string())
    }

    pub fn svn_missing() -> Self {
        Self::new(
            "SVN_MISSING",
            "没有找到 svn 命令行，请安装 TortoiseSVN 并勾选 command line client tools",
        )
    }

    pub fn timeout(action: &str) -> Self {
        Self::new("SVN_TIMEOUT", format!("svn {action} 超时"))
    }
}

impl fmt::Display for AppError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{} ({})", self.message, self.code)
    }
}

impl std::error::Error for AppError {}

impl From<std::io::Error> for AppError {
    fn from(value: std::io::Error) -> Self {
        Self::io(value)
    }
}
