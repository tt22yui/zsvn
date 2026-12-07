//! 前后端共享契约层。
//!
//! 只放"两边都要认识"的东西：错误码（`error`）、DTO（`dto`）、阻塞原语（`run`）。
//! 这一层不依赖任何 feature 模块，所以 `svn/` 与 `modules/` 都能放心引用它。

mod dto;
mod error;
pub mod run;

pub use dto::*;
pub use error::AppError;
pub use run::blocking;
