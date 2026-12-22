#[cfg(target_os = "macos")]
use std::fs;

use crate::config::get;
use crate::config::set;
use crate::StringWrapper;
use crate::APP;
#[cfg(target_os = "macos")]
use dirs::cache_dir;
use log::{info, warn};
use tauri::Manager;
use tauri::Monitor;
use tauri::Window;
use tauri::WindowBuilder;
#[cfg(any(target_os = "macos", target_os = "windows"))]
use window_shadows::set_shadow;

// Get daemon window instance
fn get_daemon_window() -> Window {
    let app_handle = APP.get().unwrap();
    match app_handle.get_window("daemon") {
        Some(v) => v,
        None => {
            warn!("Daemon window not found, create new daemon window!");
            WindowBuilder::new(
                app_handle,
                "daemon",
                tauri::WindowUrl::App("daemon.html".into()),
            )
            .title("Daemon")
            .additional_browser_args("--disable-web-security")
            .visible(false)
            .build()
            .unwrap()
        }
    }
}

// Get monitor where the mouse is currently located
fn get_current_monitor(x: i32, y: i32) -> Monitor {
    info!("Mouse position: {}, {}", x, y);
    let daemon_window = get_daemon_window();
    let monitors = daemon_window.available_monitors().unwrap();

    for m in monitors {
        let size = m.size();
        let position = m.position();

        if x >= position.x
            && x <= (position.x + size.width as i32)
            && y >= position.y
            && y <= (position.y + size.height as i32)
        {
            info!("Current Monitor: {:?}", m);
            return m;
        }
    }
    warn!("Current Monitor not found, using primary monitor");
    daemon_window.primary_monitor().unwrap().unwrap()
}

// Creating a window on the mouse monitor
fn build_window(label: &str, title: &str) -> (Window, bool) {
    use mouse_position::mouse_position::{Mouse, Position};

    let mouse_position = match Mouse::get_mouse_position() {
        Mouse::Position { x, y } => Position { x, y },
        Mouse::Error => {
            warn!("Mouse position not found, using (0, 0) as default");
            Position { x: 0, y: 0 }
        }
    };
    let current_monitor = get_current_monitor(mouse_position.x, mouse_position.y);
    let position = current_monitor.position();

    let app_handle = APP.get().unwrap();
    match app_handle.get_window(label) {
        Some(v) => {
            info!("Window existence: {}", label);
            let _ = v.set_focus();
            (v, true)
        }
        None => {
            info!("Window not existence, Creating new window: {}", label);
            let mut builder = tauri::WindowBuilder::new(
                app_handle,
                label,
                tauri::WindowUrl::App("index.html".into()),
            )
            .position(position.x.into(), position.y.into())
            .additional_browser_args("--disable-web-security")
            .focused(true)
            .title(title)
            .visible(false);

            #[cfg(target_os = "macos")]
            {
                builder = builder
                    .title_bar_style(tauri::TitleBarStyle::Overlay)
                    .hidden_title(true);
            }
            #[cfg(not(target_os = "macos"))]
            {
                builder = builder.transparent(true).decorations(false);
            }
            let window = builder.build().unwrap();

            if label != "screenshot" {
                #[cfg(not(target_os = "linux"))]
                set_shadow(&window, true).unwrap_or_default();
            }
            let _ = window.current_monitor();
            (window, false)
        }
    }
}

pub fn config_window() {
    let (window, _exists) = build_window("config", "Config");
    let _ = window.set_min_size(Some(tauri::LogicalSize::new(800, 400)));
    let _ = window.set_size(tauri::LogicalSize::new(800, 600));
    let _ = window.center();
}

fn translate_window() -> Window {
    use mouse_position::mouse_position::{Mouse, Position};
    let mut mouse_position = match Mouse::get_mouse_position() {
        Mouse::Position { x, y } => Position { x, y },
        Mouse::Error => {
            warn!("Mouse position not found, using (0, 0) as default");
            Position { x: 0, y: 0 }
        }
    };
    let (window, exists) = build_window("translate", "Translate");
    if exists {
        return window;
    }
    let _ = window.set_skip_taskbar(true);
    let width = match get("translate_window_width") {
        Some(v) => v.as_i64().unwrap_or(380),
        None => {
            set("translate_window_width", 380);
            380
        }
    };
    let height = match get("translate_window_height") {
        Some(v) => v.as_i64().unwrap_or(460),
        None => {
            set("translate_window_height", 460);
            460
        }
    };

    let monitor = window.current_monitor().unwrap().unwrap();
    let dpi = monitor.scale_factor();

    let _ = window.set_size(tauri::PhysicalSize::new(
        (width as f64) * dpi,
        (height as f64) * dpi,
    ));

    let position_type = match get("translate_window_position") {
        Some(v) => v.as_str().unwrap_or("mouse").to_string(),
        None => "mouse".to_string(),
    };

    match position_type.as_str() {
        "mouse" => {
            let monitor_size = monitor.size();
            let monitor_size_width = monitor_size.width as f64;
            let monitor_size_height = monitor_size.height as f64;
            let monitor_position = monitor.position();
            let monitor_position_x = monitor_position.x as f64;
            let monitor_position_y = monitor_position.y as f64;

            if mouse_position.x as f64 + width as f64 * dpi
                > monitor_position_x + monitor_size_width
            {
                mouse_position.x -= (width as f64 * dpi) as i32;
                if (mouse_position.x as f64) < monitor_position_x {
                    mouse_position.x = monitor_position_x as i32;
                }
            }
            if mouse_position.y as f64 + height as f64 * dpi
                > monitor_position_y + monitor_size_height
            {
                mouse_position.y -= (height as f64 * dpi) as i32;
                if (mouse_position.y as f64) < monitor_position_y {
                    mouse_position.y = monitor_position_y as i32;
                }
            }

            let _ = window.set_position(tauri::PhysicalPosition::new(
                mouse_position.x,
                mouse_position.y,
            ));
        }
        _ => {
            let position_x = get("translate_window_position_x")
                .and_then(|v| v.as_i64())
                .unwrap_or(0);
            let position_y = get("translate_window_position_y")
                .and_then(|v| v.as_i64())
                .unwrap_or(0);
            let _ = window.set_position(tauri::PhysicalPosition::new(
                (position_x as f64) * dpi,
                (position_y as f64) * dpi,
            ));
        }
    }

    window
}

pub fn selection_translate() {
    use selection::get_text;
    let text = get_text();
    if !text.trim().is_empty() {
        let app_handle = APP.get().unwrap();
        let state: tauri::State<StringWrapper> = app_handle.state();
        state.0.lock().unwrap().replace_range(.., &text);
    }

    let window = translate_window();
    let _ = window.emit("new_text", text);
}

pub fn input_translate() {
    let app_handle = APP.get().unwrap();
    let state: tauri::State<StringWrapper> = app_handle.state();
    state
        .0
        .lock()
        .unwrap()
        .replace_range(.., "[INPUT_TRANSLATE]");
    let window = translate_window();
    let position_type = get("translate_window_position")
        .and_then(|v| v.as_str().map(|s| s.to_string()))
        .unwrap_or_else(|| "mouse".to_string());
    if position_type == "mouse" {
        let _ = window.center();
    }

    let _ = window.emit("new_text", "[INPUT_TRANSLATE]");
}

pub fn text_translate(text: String) {
    let app_handle = APP.get().unwrap();
    let state: tauri::State<StringWrapper> = app_handle.state();
    state.0.lock().unwrap().replace_range(.., &text);
    let window = translate_window();
    let _ = window.emit("new_text", text);
}

pub fn image_translate() {
    let app_handle = APP.get().unwrap();
    let state: tauri::State<StringWrapper> = app_handle.state();
    state
        .0
        .lock()
        .unwrap()
        .replace_range(.., "[IMAGE_TRANSLATE]");
    let window = translate_window();
    let _ = window.emit("new_text", "[IMAGE_TRANSLATE]");
}

#[cfg(not(target_os = "macos"))]
fn screenshot_window() -> (Window, bool) {
    let (window, exists) = build_window("screenshot", "Screenshot");
    if exists {
        return (window, true);
    }

    let _ = window.set_skip_taskbar(true);
    let _ = window.set_fullscreen(true);
    let _ = window.set_always_on_top(true);
    (window, false)
}

#[cfg(not(target_os = "macos"))]
pub fn ocr_append_screenshot_window(caller_label: String) {
    use std::sync::{
        atomic::{AtomicBool, Ordering},
        Arc,
    };

    let app_handle = APP.get().unwrap().clone();
    std::thread::spawn(move || {
        if app_handle.get_window("screenshot").is_some() {
            return;
        }
        if let Some(caller) = app_handle.get_window(&caller_label) {
            let _ = caller.hide();
        }
        // Wait briefly so the caller window disappears before grabbing the desktop screenshot
        std::thread::sleep(std::time::Duration::from_millis(160));

        let succeeded = Arc::new(AtomicBool::new(false));
        let succeeded_ok = succeeded.clone();
        let succeeded_destroy = succeeded.clone();
        let app_ok = app_handle.clone();
        let app_destroy = app_handle.clone();
        let label_ok = caller_label.clone();
        let label_destroy = caller_label.clone();

        let (window, exists) = screenshot_window();
        if exists {
            return;
        }
        window.once("success", move |_event| {
            succeeded_ok.store(true, Ordering::SeqCst);
            if let Some(caller) = app_ok.get_window(&label_ok) {
                let _ = caller.show();
                let _ = caller.set_focus();
                let _ = caller.emit("append_image_translate", "");
            }
        });

        window.on_window_event(move |event| {
            if let tauri::WindowEvent::Destroyed = event {
                if !succeeded_destroy.load(Ordering::SeqCst) {
                    if let Some(caller) = app_destroy.get_window(&label_destroy) {
                        let _ = caller.show();
                        let _ = caller.set_focus();
                    }
                }
            }
        });
    });
}

#[cfg(target_os = "macos")]
pub fn ocr_append_screenshot_window(caller_label: String) {
    let app_handle = APP.get().unwrap().clone();
    std::thread::spawn(move || {
        if let Some(caller) = app_handle.get_window(&caller_label) {
            let _ = caller.hide();
        }
        std::thread::sleep(std::time::Duration::from_millis(160));

        let mut app_cache_dir_path = cache_dir().expect("Get Cache Dir Failed");
        app_cache_dir_path.push(&app_handle.config().tauri.bundle.identifier);
        if !app_cache_dir_path.exists() {
            let _ = fs::create_dir_all(&app_cache_dir_path);
        }
        app_cache_dir_path.push("pot_screenshot_cut.png");
        let path = app_cache_dir_path.to_string_lossy().replace("\\\\?\\", "");

        let ok = std::process::Command::new("/usr/sbin/screencapture")
            .arg("-i")
            .arg("-r")
            .arg(path)
            .status()
            .map(|s| s.success())
            .unwrap_or(false);

        if let Some(caller) = app_handle.get_window(&caller_label) {
            let _ = caller.show();
            let _ = caller.set_focus();
            if ok {
                let _ = caller.emit("append_image_translate", "");
            }
        }
    });
}

// Unified screenshot OCR / translate entry:
// - If the translate window is already open, seamlessly hides it and appends the next screenshot.
// - Otherwise starts a fresh screenshot session in the translate window.
pub fn ocr_translate() {
    let app_handle = APP.get().unwrap();
    if app_handle.get_window("translate").is_some() {
        ocr_append_screenshot_window("translate".to_string());
        return;
    }

    #[cfg(target_os = "macos")]
    {
        let mut app_cache_dir_path = cache_dir().expect("Get Cache Dir Failed");
        app_cache_dir_path.push(&app_handle.config().tauri.bundle.identifier);
        if !app_cache_dir_path.exists() {
            let _ = fs::create_dir_all(&app_cache_dir_path);
        }
        app_cache_dir_path.push("pot_screenshot_cut.png");
        let path = app_cache_dir_path.to_string_lossy().replace("\\\\?\\", "");
        if let Ok(status) = std::process::Command::new("/usr/sbin/screencapture")
            .arg("-i")
            .arg("-r")
            .arg(path)
            .status()
        {
            if status.success() {
                image_translate();
            }
        }
    }
    #[cfg(not(target_os = "macos"))]
    {
        let (window, exists) = screenshot_window();
        if exists {
            return;
        }
        window.once("success", move |_event| {
            // Spawn off the event handler thread to avoid any WebView2 window-creation reentrancy
            std::thread::spawn(|| {
                image_translate();
            });
        });
    }
}
