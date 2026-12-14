use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use tauri::Manager;

const CONFIG_FILE: &str = "config.json";

#[derive(Serialize, Deserialize, Clone)]
pub struct Config {
    pub api_key: String,
    pub doc_id: String,
}

pub fn config_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Impossible de déterminer le dossier de données : {e}"))?;
    fs::create_dir_all(&dir)
        .map_err(|e| format!("Impossible de créer le dossier de données : {e}"))?;
    Ok(dir.join(CONFIG_FILE))
}

pub fn load_config(app: &tauri::AppHandle) -> Result<Option<Config>, String> {
    let path = config_path(app)?;
    if !path.exists() {
        return Ok(None);
    }
    let raw = fs::read_to_string(&path)
        .map_err(|e| format!("Impossible de lire la configuration : {e}"))?;
    let config: Config =
        serde_json::from_str(&raw).map_err(|e| format!("Configuration illisible : {e}"))?;
    Ok(Some(config))
}

pub fn save_config(app: &tauri::AppHandle, config: &Config) -> Result<(), String> {
    let path = config_path(app)?;
    let raw = serde_json::to_string_pretty(config)
        .map_err(|e| format!("Configuration non sérialisable : {e}"))?;
    fs::write(&path, raw)
        .map_err(|e| format!("Impossible d'enregistrer la configuration : {e}"))?;
    Ok(())
}

pub fn delete_config(app: &tauri::AppHandle) -> Result<(), String> {
    let path = config_path(app)?;
    if path.exists() {
        fs::remove_file(&path)
            .map_err(|e| format!("Impossible de supprimer la configuration : {e}"))?;
    }
    Ok(())
}
