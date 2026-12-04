//! Windows 窗口外观与命中测试补丁。
//!
//! 两件事，都只影响 Windows：
//!
//! 1. Win11 会用系统强调色给无边框窗口画 1px 边，CSS 盖不住 → 显式把 DWM 边框色设为「无」。
//! 2. 无边框窗口的四角会先落进原生「角部缩放」热区，鼠标事件到不了 WebView，
//!    圆角外那一圈就没法拖窗口（实测 0,0 / 2,2 处拖动是改宽度而不是移动）。
//!
//! 第 2 点不去抢 `WM_NCHITTEST`：Tauri 的窗口层（tao）也在处理它，子类化顺序不可靠，
//! 而且 WebView 子窗口未必覆盖最外那几像素。改成拦 `WM_NCLBUTTONDOWN`：
//! 系统已经把四角判成 `HTTOPLEFT` 之类，我们在按下这一刻把它改写成 `SC_MOVE`，
//! 走的就是标题栏拖动那条原生路径，体验与前端 `startDragging()` 完全一致。
//! 只改写四个角；四边中段仍保留系统原生缩放。

#[cfg(target_os = "windows")]
mod imp {
    use std::ffi::c_void;
    use std::sync::atomic::{AtomicIsize, Ordering};

    use tauri::WebviewWindow;

    #[repr(C)]
    #[derive(Default)]
    struct Point {
        x: i32,
        y: i32,
    }

    #[repr(C)]
    #[derive(Default)]
    struct Rect {
        left: i32,
        top: i32,
        right: i32,
        bottom: i32,
    }

    #[link(name = "user32")]
    extern "system" {
        fn SetWindowLongPtrW(hwnd: isize, index: i32, value: isize) -> isize;
        fn CallWindowProcW(prev: isize, hwnd: isize, msg: u32, wparam: usize, lparam: isize)
            -> isize;
        fn GetClientRect(hwnd: isize, rect: *mut Rect) -> i32;
        fn GetDpiForWindow(hwnd: isize) -> u32;
        fn GetCursorPos(point: *mut Point) -> i32;
        fn ScreenToClient(hwnd: isize, point: *mut Point) -> i32;
        fn ReleaseCapture() -> i32;
        fn SendMessageW(hwnd: isize, msg: u32, wparam: usize, lparam: isize) -> isize;
    }

    #[link(name = "dwmapi")]
    extern "system" {
        fn DwmSetWindowAttribute(hwnd: isize, attr: u32, value: *const c_void, size: u32) -> i32;
    }

    const GWLP_WNDPROC: i32 = -4;

    const WM_NCLBUTTONDOWN: u32 = 0x00A1;
    const WM_SYSCOMMAND: u32 = 0x0112;

    const HTLEFT: usize = 10;
    const HTRIGHT: usize = 11;
    const HTTOP: usize = 12;
    const HTTOPLEFT: usize = 13;
    const HTTOPRIGHT: usize = 14;
    const HTBOTTOM: usize = 15;
    const HTBOTTOMLEFT: usize = 16;
    const HTBOTTOMRIGHT: usize = 17;
    const HTCAPTION: usize = 2;
    const SC_MOVE: usize = 0xF010;

    const DWMWA_BORDER_COLOR: u32 = 34;
    const DWMWA_COLOR_NONE: u32 = 0xFFFF_FFFE;

    /// 外壳圆角半径，与 `styles.css` 的 `.app { border-radius: 10px }` 保持一致。
    const CORNER_CSS: f32 = 10.0;

    static PREV_WNDPROC: AtomicIsize = AtomicIsize::new(0);

    unsafe extern "system" fn wndproc(
        hwnd: isize,
        msg: u32,
        wparam: usize,
        lparam: isize,
    ) -> isize {
        if msg == WM_NCLBUTTONDOWN && is_resize(wparam) && cursor_in_corner(hwnd) {
            // 角上按下：把「缩放」改写成「移动」，走原生 move loop（和标题栏一致）。
            // 必须同步 SendMessage：PostMessage 要等消息循环，那时鼠标可能已经松开。
            ReleaseCapture();
            SendMessageW(hwnd, WM_SYSCOMMAND, SC_MOVE | HTCAPTION, 0);
            return 0;
        }
        let prev = PREV_WNDPROC.load(Ordering::Relaxed);
        if prev == 0 {
            return 0;
        }
        CallWindowProcW(prev, hwnd, msg, wparam, lparam)
    }

    /// 任意方向的原生缩放手柄。四角一定会命中，靠边太近时系统也可能判成单边（如`HTTOP`）。
    fn is_resize(hit: usize) -> bool {
        matches!(
            hit,
            HTLEFT | HTRIGHT | HTTOP | HTTOPLEFT | HTTOPRIGHT | HTBOTTOM | HTBOTTOMLEFT | HTBOTTOMRIGHT
        )
    }

    /// 当前光标是否落在四角圆角方形内。
    ///
    /// 不用 `WM_NCLBUTTONDOWN` 的 lParam：实测在 125% 缩放下它偶尔不是可靠的客户区坐标。
    /// 直接问系统的光标位置再换算，最稳。
    unsafe fn cursor_in_corner(hwnd: isize) -> bool {
        let mut point = Point::default();
        if GetCursorPos(&mut point) == 0 || ScreenToClient(hwnd, &mut point) == 0 {
            return false;
        }
        let (x, y) = (point.x, point.y);

        let mut rect = Rect::default();
        if GetClientRect(hwnd, &mut rect) == 0 || rect.right <= 0 || rect.bottom <= 0 {
            return false;
        }

        let dpi = GetDpiForWindow(hwnd);
        let scale = if dpi == 0 { 1.0 } else { dpi as f32 / 96.0 };
        let edge = (CORNER_CSS * scale).round().max(6.0) as i32 + 1;
        if rect.right <= edge * 2 || rect.bottom <= edge * 2 {
            return false;
        }

        let near_x = x < edge || x >= rect.right - edge;
        let near_y = y < edge || y >= rect.bottom - edge;
        near_x && near_y
    }

    pub fn install(window: &WebviewWindow) {
        let Ok(hwnd) = window.hwnd() else {
            return;
        };
        let raw = hwnd.0 as isize;
        if raw == 0 {
            return;
        }
        unsafe {
            // Win11：显式关闭系统强调色的 1px 边框。Win10 返回 E_INVALIDARG，忽略即可。
            let none = DWMWA_COLOR_NONE;
            let _ = DwmSetWindowAttribute(
                raw,
                DWMWA_BORDER_COLOR,
                &none as *const u32 as *const c_void,
                std::mem::size_of::<u32>() as u32,
            );

            if PREV_WNDPROC.load(Ordering::Relaxed) == 0 {
                let prev = SetWindowLongPtrW(raw, GWLP_WNDPROC, wndproc as *const () as isize);
                if prev != 0 {
                    PREV_WNDPROC.store(prev, Ordering::Relaxed);
                }
            }
        }
    }
}

#[cfg(target_os = "windows")]
pub use imp::install;

#[cfg(not(target_os = "windows"))]
pub fn install(_window: &tauri::WebviewWindow) {}
