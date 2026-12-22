use crate::config::{get, StoreWrapper};
use crate::error::Error;
use crate::window::{ocr_append_screenshot_window, text_translate};
use crate::StringWrapper;
use crate::APP;
use log::{error, info};
use serde_json::json;
use std::collections::HashMap;
use tauri::Manager;

#[tauri::command]
pub fn get_text(state: tauri::State<StringWrapper>) -> String {
    state.0.lock().unwrap().to_string()
}

#[tauri::command(async)]
pub async fn text_translate_cmd(text: String) {
    // Always create/show translate window off the main UI thread to prevent WebView2 deadlock on Windows
    std::thread::spawn(move || {
        text_translate(text);
    });
}

#[tauri::command]
pub fn ocr_append_screenshot(caller_label: String) {
    ocr_append_screenshot_window(caller_label);
}

#[tauri::command]
pub fn reload_store() {
    let state = APP.get().unwrap().state::<StoreWrapper>();
    let mut store = state.0.lock().unwrap();
    let _ = store.load();
}

#[tauri::command(async)]
pub async fn http_stream_post(
    window: tauri::Window,
    request_id: String,
    url: String,
    headers: HashMap<String, String>,
    body: String,
) -> Result<(), Error> {
    let event_name = format!("http-stream-{}", request_id);

    let mut client_builder = reqwest::Client::builder();
    if get("proxy_enable")
        .and_then(|v| v.as_bool())
        .unwrap_or(false)
    {
        if let Some(host) = get("proxy_host").and_then(|v| v.as_str().map(|s| s.to_string())) {
            let port_opt = get("proxy_port").and_then(|v| {
                v.as_i64()
                    .or_else(|| v.as_str().and_then(|s| s.parse::<i64>().ok()))
            });
            if !host.is_empty() {
                if let Some(port) = port_opt {
                    let proxy_url = format!("http://{}:{}", host, port);
                    if let Ok(mut proxy) = reqwest::Proxy::all(&proxy_url) {
                        if let Some(no_proxy_str) =
                            get("no_proxy").and_then(|v| v.as_str().map(|s| s.to_string()))
                        {
                            if !no_proxy_str.trim().is_empty() {
                                proxy = proxy.no_proxy(reqwest::NoProxy::from_string(&no_proxy_str));
                            }
                        }
                        client_builder = client_builder.proxy(proxy);
                    }
                }
            }
        }
    }

    let client = client_builder.build()?;
    let mut req = client.post(&url).body(body);
    for (k, v) in headers {
        req = req.header(&k, &v);
    }

    let mut res = match req.send().await {
        Ok(r) => r,
        Err(e) => {
            let _ = window.emit(
                &event_name,
                json!({ "type": "error", "message": e.to_string() }),
            );
            return Err(Error::Reqwest(e));
        }
    };

    if !res.status().is_success() {
        let status = res.status().as_u16();
        let err_body = res.text().await.unwrap_or_default();
        let msg = format!("Http Request Error\nHttp Status: {}\n{}", status, err_body);
        let _ = window.emit(&event_name, json!({ "type": "error", "message": msg }));
        return Ok(());
    }

    let mut pending: Vec<u8> = Vec::new();
    while let Some(chunk) = res.chunk().await? {
        pending.extend_from_slice(&chunk);
        match std::str::from_utf8(&pending) {
            Ok(valid) => {
                if !valid.is_empty() {
                    let _ = window.emit(&event_name, json!({ "type": "chunk", "data": valid }));
                }
                pending.clear();
            }
            Err(e) => {
                let valid_len = e.valid_up_to();
                if valid_len > 0 {
                    let valid = std::str::from_utf8(&pending[..valid_len]).unwrap_or_default();
                    let _ = window.emit(&event_name, json!({ "type": "chunk", "data": valid }));
                }
                if e.error_len().is_some() {
                    // Invalid UTF-8 sequence; emit lossy and clear
                    let lossy = String::from_utf8_lossy(&pending[valid_len..]).to_string();
                    let _ = window.emit(&event_name, json!({ "type": "chunk", "data": lossy }));
                    pending.clear();
                } else {
                    // Incomplete trailing multi-byte char; retain remaining bytes for next chunk
                    pending = pending[valid_len..].to_vec();
                }
            }
        }
    }

    if !pending.is_empty() {
        let lossy = String::from_utf8_lossy(&pending).to_string();
        let _ = window.emit(&event_name, json!({ "type": "chunk", "data": lossy }));
    }

    let _ = window.emit(&event_name, json!({ "type": "done" }));
    Ok(())
}

#[tauri::command]
pub fn cut_image(left: u32, top: u32, width: u32, height: u32, app_handle: tauri::AppHandle) {
    use dirs::cache_dir;
    use image::GenericImage;
    info!("Cut image: {}x{}+{}+{}", width, height, left, top);
    let mut app_cache_dir_path = cache_dir().expect("Get Cache Dir Failed");
    app_cache_dir_path.push(&app_handle.config().tauri.bundle.identifier);
    app_cache_dir_path.push("pot_screenshot.png");
    if !app_cache_dir_path.exists() {
        return;
    }
    let mut img = match image::open(&app_cache_dir_path) {
        Ok(v) => v,
        Err(e) => {
            error!("{:?}", e.to_string());
            return;
        }
    };
    let img2 = img.sub_image(left, top, width, height);
    app_cache_dir_path.pop();
    app_cache_dir_path.push("pot_screenshot_cut.png");
    if let Err(e) = img2.to_image().save(&app_cache_dir_path) {
        error!("{:?}", e.to_string());
    }
}

#[tauri::command]
pub fn get_base64(app_handle: tauri::AppHandle) -> String {
    use base64::{engine::general_purpose, Engine as _};
    use dirs::cache_dir;
    use std::fs::File;
    use std::io::Read;
    let mut app_cache_dir_path = cache_dir().expect("Get Cache Dir Failed");
    app_cache_dir_path.push(&app_handle.config().tauri.bundle.identifier);
    app_cache_dir_path.push("pot_screenshot_cut.png");
    if !app_cache_dir_path.exists() {
        return String::new();
    }
    let mut file = match File::open(app_cache_dir_path) {
        Ok(f) => f,
        Err(e) => {
            error!("{:?}", e.to_string());
            return String::new();
        }
    };
    let mut vec = Vec::new();
    if let Err(e) = file.read_to_end(&mut vec) {
        error!("{:?}", e.to_string());
        return String::new();
    }
    general_purpose::STANDARD.encode(&vec).replace("\r\n", "")
}

#[tauri::command]
pub fn copy_img(app_handle: tauri::AppHandle, width: usize, height: usize) -> Result<(), Error> {
    use arboard::{Clipboard, ImageData};
    use dirs::cache_dir;
    use image::ImageReader;
    use std::borrow::Cow;

    let mut app_cache_dir_path = cache_dir().expect("Get Cache Dir Failed");
    app_cache_dir_path.push(&app_handle.config().tauri.bundle.identifier);
    app_cache_dir_path.push("pot_screenshot_cut.png");
    let data = ImageReader::open(app_cache_dir_path)?.decode()?;

    let img = ImageData {
        width,
        height,
        bytes: Cow::from(data.as_bytes()),
    };
    let result = Clipboard::new()?.set_image(img)?;
    Ok(result)
}

#[tauri::command]
pub fn set_proxy() -> Result<bool, ()> {
    let host = match get("proxy_host").and_then(|v| v.as_str().map(|s| s.to_string())) {
        Some(v) if !v.is_empty() => v,
        _ => return Err(()),
    };
    let port = match get("proxy_port").and_then(|v| {
        v.as_i64()
            .or_else(|| v.as_str().and_then(|s| s.parse::<i64>().ok()))
    }) {
        Some(v) => v,
        None => return Err(()),
    };
    let no_proxy = get("no_proxy")
        .and_then(|v| v.as_str().map(|s| s.to_string()))
        .unwrap_or_else(|| "localhost,127.0.0.1".to_string());
    let proxy = format!("http://{}:{}", host, port);

    std::env::set_var("http_proxy", &proxy);
    std::env::set_var("https_proxy", &proxy);
    std::env::set_var("all_proxy", &proxy);
    std::env::set_var("no_proxy", &no_proxy);
    Ok(true)
}

#[tauri::command]
pub fn unset_proxy() -> Result<bool, ()> {
    std::env::remove_var("http_proxy");
    std::env::remove_var("https_proxy");
    std::env::remove_var("all_proxy");
    std::env::remove_var("no_proxy");
    Ok(true)
}

#[tauri::command]
pub fn open_devtools(window: tauri::Window) {
    if !window.is_devtools_open() {
        window.open_devtools();
    } else {
        window.close_devtools();
    }
}
