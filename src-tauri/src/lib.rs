mod config;
mod grist;

use config::Config;
use serde_json::Value;
use std::collections::HashMap;
use std::sync::LazyLock;
use tauri::AppHandle;

static CLIENT: LazyLock<reqwest::Client> = LazyLock::new(reqwest::Client::new);

const NIVEAUX: [&str; 10] = [
    "PS", "MS", "GS", "CP", "CE1", "CE2", "CM1", "CM2", "ULIS", "UEMA",
];

/// Ordre d'affichage d'un niveau (PS, MS, GS, CP, …) ; les niveaux
/// inconnus passent après tous les connus.
fn rang(niveau: &str) -> usize {
    NIVEAUX
        .iter()
        .position(|&n| n == niveau)
        .unwrap_or(NIVEAUX.len()) // niveau inconnu -> après tous les connus
}

/// Clé de tri des classes : liste des niveaux de la classe
/// (« CP-CE1 » -> [(rang CP, "CP"), (rang CE1, "CE1")]).
fn cle_niveau(classe: &grist::Classe) -> Vec<(usize, String)> {
    match &classe.niveau {
        Some(n) => n
            .split('-')
            .map(|partie| (rang(partie), partie.to_string()))
            .collect(),
        None => vec![(usize::MAX, String::new())],
    }
}

/// Charge la configuration (clé API + ID document) ou retourne une erreur
/// claire si elle n'a pas encore été enregistrée.
fn require_config(app: &AppHandle) -> Result<Config, String> {
    config::load_config(app)?.ok_or_else(|| {
        "Aucune configuration enregistrée. Renseignez la clé API et l'ID du document.".to_string()
    })
}

#[tauri::command]
fn get_config(app: AppHandle) -> Result<Option<Config>, String> {
    config::load_config(&app)
}

#[tauri::command]
fn save_config(app: AppHandle, api_key: String, doc_id: String) -> Result<(), String> {
    let api_key = api_key.trim().to_string();
    let doc_id = doc_id.trim().to_string();
    if api_key.is_empty() {
        return Err("La clé API est obligatoire.".to_string());
    }
    if doc_id.is_empty() {
        return Err("L'ID du document est obligatoire.".to_string());
    }
    config::save_config(&app, &Config { api_key, doc_id })
}

#[tauri::command]
fn forget_config(app: AppHandle) -> Result<(), String> {
    config::delete_config(&app)
}

#[tauri::command]
async fn get_ecoles(app: AppHandle) -> Result<Vec<grist::Ecole>, String> {
    let config = require_config(&app)?;
    let mut ecoles = grist::fetch_ecoles(&CLIENT, &config.api_key, &config.doc_id).await?;
    ecoles.sort_by(|a, b| (&a.commune, &a.nom_court).cmp(&(&b.commune, &b.nom_court)));
    Ok(ecoles)
}

#[tauri::command]
async fn get_classes(app: AppHandle, ecole_id: i64) -> Result<Vec<grist::Classe>, String> {
    let config = require_config(&app)?;
    grist::fetch_classes(&CLIENT, &config.api_key, &config.doc_id, ecole_id).await
}

#[tauri::command]
async fn get_all_classes(app: AppHandle) -> Result<Vec<grist::Classe>, String> {
    let config = require_config(&app)?;
    let mut classes = grist::fetch_all_classes(&CLIENT, &config.api_key, &config.doc_id).await?;
    classes.sort_by_key(cle_niveau);
    Ok(classes)
}

#[tauri::command]
async fn get_pe(app: AppHandle) -> Result<Vec<grist::Pe>, String> {
    let config = require_config(&app)?;
    let mut pe = grist::fetch_pe(&CLIENT, &config.api_key, &config.doc_id).await?;
    pe.sort_by(|a, b| (&a.nom, &a.prenom).cmp(&(&b.nom, &b.prenom)));
    Ok(pe)
}

/// Écrit un fichier temporaire (PDF ou CSV) décodé depuis du base64,
/// puis retourne son chemin ; le nom est assaini et l'extension contrôlée.
/// Champs bruts d'une ligne Grist (nom de colonne -> valeur), pour la
/// vérification de conflits avant écriture.
#[tauri::command]
async fn get_record(
    app: AppHandle,
    table_id: String,
    row_id: i64,
) -> Result<Option<grist::RawFields>, String> {
    let config = require_config(&app)?;
    grist::fetch_record_fields(&CLIENT, &config.api_key, &config.doc_id, &table_id, row_id).await
}

/// Met à jour les champs fournis d'une ligne existante.
#[tauri::command]
async fn update_record(
    app: AppHandle,
    table_id: String,
    row_id: i64,
    fields: HashMap<String, Value>,
) -> Result<(), String> {
    let config = require_config(&app)?;
    grist::update_record_fields(&CLIENT, &config.api_key, &config.doc_id, &table_id, row_id, fields)
        .await
}

/// Crée une ligne (classe ou enseignant) et retourne son rowId.
#[tauri::command]
async fn add_record(
    app: AppHandle,
    table_id: String,
    fields: HashMap<String, Value>,
) -> Result<i64, String> {
    let config = require_config(&app)?;
    grist::create_record(&CLIENT, &config.api_key, &config.doc_id, &table_id, fields).await
}

/// Supprime une ligne (classe ou enseignant).
#[tauri::command]
async fn delete_record(app: AppHandle, table_id: String, row_id: i64) -> Result<(), String> {
    let config = require_config(&app)?;
    grist::delete_record(&CLIENT, &config.api_key, &config.doc_id, &table_id, row_id).await
}

#[tauri::command]
fn write_temp_file(file_name: String, data_base64: String) -> Result<String, String> {
    use base64::Engine;
    const EXTENSIONS: [&str; 2] = [".pdf", ".csv"];
    let cleaned: String = file_name
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '.' || c == '-' || c == '_' {
                c
            } else {
                '_'
            }
        })
        .collect();
    if cleaned.is_empty() || !EXTENSIONS.iter().any(|ext| cleaned.ends_with(ext)) {
        return Err("Nom de fichier invalide (extensions autorisées : pdf, csv).".to_string());
    }
    let data = base64::engine::general_purpose::STANDARD
        .decode(data_base64)
        .map_err(|e| format!("Contenu illisible : {e}"))?;
    let path = std::env::temp_dir().join(cleaned);
    std::fs::write(&path, data).map_err(|e| format!("Impossible d'écrire le fichier : {e}"))?;
    Ok(path.to_string_lossy().to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_window_state::Builder::new().build())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            get_config,
            save_config,
            forget_config,
            get_ecoles,
            get_classes,
            get_all_classes,
            get_pe,
            get_record,
            update_record,
            add_record,
            delete_record,
            write_temp_file
        ])
        .run(tauri::generate_context!())
        .expect("erreur lors du lancement de l'application");
}

#[cfg(test)]
mod tests {
    #[test]
    fn config_roundtrip() {
        let config = crate::config::Config {
            api_key: "key".to_string(),
            doc_id: "doc".to_string(),
        };
        let raw = serde_json::to_string(&config).unwrap();
        let parsed: crate::config::Config = serde_json::from_str(&raw).unwrap();
        assert_eq!(parsed.api_key, "key");
        assert_eq!(parsed.doc_id, "doc");
    }
}
