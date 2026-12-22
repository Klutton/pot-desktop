use crate::cmd::reload_store;
use crate::config::check_service_available;
use crate::error::Error;
use crate::APP;
use dirs::config_dir;

#[tauri::command(async)]
pub async fn local(operate: &str, path: String) -> Result<String, Error> {
    let bundle_id = APP.get().unwrap().config().tauri.bundle.identifier.clone();
    let config_dir_path = match config_dir() {
        Some(v) => v.join(bundle_id),
        None => {
            return Err(Error::Error("Get Config Dir Error".into()));
        }
    };
    let config_path = config_dir_path.join("config.json");

    match operate {
        "put" => {
            let content = std::fs::read(&config_path)?;
            std::fs::write(&path, content)?;
            Ok(String::new())
        }
        "get" => {
            let raw = std::fs::read_to_string(&path)?;
            // Validate JSON before replacing local config
            let _: serde_json::Value = serde_json::from_str(&raw)?;
            std::fs::create_dir_all(&config_dir_path)?;
            std::fs::write(&config_path, raw)?;
            reload_store();
            let _ = check_service_available();
            Ok(String::new())
        }
        _ => Err(Error::Error(
            format!("Local Operate Error: {}", operate).into(),
        )),
    }
}
