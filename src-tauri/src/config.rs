use crate::{error::Error, APP};
use dirs::config_dir;
use log::{info, warn};
use serde_json::{json, Value};
use std::sync::Mutex;
use tauri::{Manager, Wry};
use tauri_plugin_store::{Store, StoreBuilder};

pub struct StoreWrapper(pub Mutex<Store<Wry>>);

pub fn init_config(app: &mut tauri::App) {
    let config_path = config_dir().unwrap();
    let config_path = config_path.join(app.config().tauri.bundle.identifier.clone());
    let config_path = config_path.join("config.json");
    info!("Load config from: {:?}", config_path);
    let mut store = StoreBuilder::new(app.handle(), config_path).build();

    match store.load() {
        Ok(_) => info!("Config loaded"),
        Err(e) => {
            warn!("Config load error: {:?}", e);
            info!("Config not found, creating new config");
        }
    }
    app.manage(StoreWrapper(Mutex::new(store)));
    let _ = check_service_available();
    migrate_merged_screenshot_hotkey();
}

// Smoothly migrate old separate `hotkey_ocr_recognize` into unified `hotkey_ocr_translate`
fn migrate_merged_screenshot_hotkey() {
    let current_ocr_translate = get("hotkey_ocr_translate")
        .and_then(|v| v.as_str().map(|s| s.to_string()))
        .unwrap_or_default();
    let old_ocr_recognize = get("hotkey_ocr_recognize")
        .and_then(|v| v.as_str().map(|s| s.to_string()))
        .unwrap_or_default();
    if current_ocr_translate.is_empty() && !old_ocr_recognize.is_empty() {
        info!(
            "Migrating hotkey_ocr_recognize ({}) -> hotkey_ocr_translate",
            old_ocr_recognize
        );
        set("hotkey_ocr_translate", old_ocr_recognize);
        set("hotkey_ocr_recognize", "");
    }
}

fn check_available(list: Vec<String>, builtin: Vec<&str>, fallback: Vec<&str>, key: &str) {
    let origin_length = list.len();
    let mut new_list: Vec<String> = list
        .into_iter()
        .filter(|service| {
            let name = service.split('@').next().unwrap_or("");
            builtin.contains(&name)
        })
        .collect();

    if new_list.is_empty() && !fallback.is_empty() {
        new_list = fallback.into_iter().map(|s| s.to_string()).collect();
    }

    if new_list.len() != origin_length {
        set(key, new_list);
    }
}

pub fn check_service_available() -> Result<(), Error> {
    // Offline system OCR is always built-in; recognize_service_list now holds optional Vision LLM services
    let builtin_recognize_list: Vec<&str> = vec!["openai_vision"];
    let builtin_translate_list: Vec<&str> = vec!["openai", "google", "deepl", "tencent"];
    let builtin_collection_list: Vec<&str> = vec!["anki", "eudic"];

    if let Some(recognize_service_list) = get("recognize_service_list") {
        let recognize_service_list: Vec<String> = serde_json::from_value(recognize_service_list)?;
        check_available(
            recognize_service_list,
            builtin_recognize_list,
            vec![],
            "recognize_service_list",
        );
    }
    if let Some(translate_service_list) = get("translate_service_list") {
        let translate_service_list: Vec<String> = serde_json::from_value(translate_service_list)?;
        check_available(
            translate_service_list,
            builtin_translate_list,
            vec!["openai", "google"],
            "translate_service_list",
        );
    }
    if let Some(collection_service_list) = get("collection_service_list") {
        let collection_service_list: Vec<String> = serde_json::from_value(collection_service_list)?;
        check_available(
            collection_service_list,
            builtin_collection_list,
            vec![],
            "collection_service_list",
        );
    }
    Ok(())
}

pub fn get(key: &str) -> Option<Value> {
    let state = APP.get().unwrap().state::<StoreWrapper>();
    let store = state.0.lock().unwrap();
    store.get(key).cloned()
}

pub fn set<T: serde::ser::Serialize>(key: &str, value: T) {
    let state = APP.get().unwrap().state::<StoreWrapper>();
    let mut store = state.0.lock().unwrap();
    store.insert(key.to_string(), json!(value)).unwrap();
    store.save().unwrap();
}

pub fn is_first_run() -> bool {
    let state = APP.get().unwrap().state::<StoreWrapper>();
    let store = state.0.lock().unwrap();
    store.is_empty()
}
