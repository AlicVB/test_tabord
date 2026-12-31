use reqwest::{Client, StatusCode};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;

/** Client d'accès à l'API Grist : télécharge les tables et les mappe
 * vers les structures Ecole/Classe/Pe (champs Grist -> champs Rust).
 * Les noms de colonnes Grist sont parfois irréguliers (majuscules, fautes
 * d'origine) : ils sont listés tels quels dans les mappings ci-dessous. */

const GRIST_BASE: &str = "https://grist.numerique.gouv.fr/api";

#[derive(Deserialize)]
struct GristRecords {
    records: Vec<GristRecord>,
}

#[derive(Deserialize)]
struct GristRecord {
    id: i64,
    fields: HashMap<String, Value>,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct Ecole {
    pub id: i64,
    pub nom_court: Option<String>,
    pub nom_complet: Option<String>,
    pub ref_: Option<String>,
    pub rne: Option<String>,
    pub tel: Option<String>,
    pub nb_classes: Option<String>,
    pub dir: Option<String>,
    pub tel_dir: Option<String>,
    pub jours_decharge: Option<String>,
    pub infos: Option<String>,
    pub commune: Option<String>,
    pub adresse: Option<String>,
    pub college: Option<String>,
    pub site_web: Option<String>,
    pub decharge: Option<String>,
    pub adjoint: Option<String>,
    pub ref_peac: Option<String>,
    pub ref_num: Option<String>,
    pub mairie: Option<String>,
    pub maire: Option<String>,
    pub resp_scolaire: Option<String>,
    pub tel_mairie: Option<String>,
    pub mail_mairie: Option<String>,
    pub atsem: Option<String>,
    pub horaires_matin: Option<String>,
    pub horaire_am: Option<String>,
    pub recreations: Option<String>,
    pub liste_mails: Option<String>,
    /// Champs bruts éditables (les champs d'affichage dir, tel_dir,
    /// jours_decharge, college sont des formules GRIST en lecture seule).
    pub directeur: Option<i64>,
    pub college_raw: Option<String>,
    pub jours_decharge_raw: Option<String>,
    pub effectif: Option<i64>,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct Classe {
    pub id: i64,
    pub ecole: Option<i64>,
    pub effectif: Option<i64>,
    pub effectif_par_niveau: Option<String>,
    pub niveau: Option<String>,
    pub titulaire: Option<String>,
    pub titulaire_nom: Option<String>,
    pub titulaire_prenom: Option<String>,
    pub titulaire_jours: Option<String>,
    pub complements: Option<String>,
    pub complement_1_nom: Option<String>,
    pub complement_1_prenom: Option<String>,
    pub complement_1_jours: Option<String>,
    pub titulaire_mail: Option<String>,
    pub complement_1_mail: Option<String>,
    pub infos: Option<String>,
    pub mails: Option<String>,
    /// Champs bruts éditables : les noms, mails, niveau et jours affichés
    /// sont des formules GRIST ; l'édition passe par les références T_PE
    /// (rowId) et les ChoiceList brutes ("L,M").
    pub niveaux: Option<String>,
    pub titulaire2: Option<i64>,
    pub titulaire_jours_raw: Option<String>,
    pub complement_1: Option<i64>,
    pub complement_1_jours_raw: Option<String>,
    pub complement_2: Option<i64>,
    pub complement_2_jours_raw: Option<String>,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct Pe {
    pub id: i64,
    pub nom: Option<String>,
    pub prenom: Option<String>,
    pub mail: Option<String>,
    pub statut: Option<String>,
    pub anciennete: Option<String>,
    pub jours_travailles: Option<String>,
    pub infos: Option<String>,
    pub tuteur: Option<String>,
    pub postes: Option<String>,
    pub ecoles: Option<String>,
    /// Champs bruts éditables (jours_travailles d'affichage est la formule
    /// jours_travail_2 ; l'édition passe par la ChoiceList Jours_travailles).
    pub tel_perso: Option<String>,
    pub jours_travailles_raw: Option<String>,
}

/// Convertit une valeur JSON Grist en String (null/vide -> None,
/// nombres et booléens -> texte).
fn as_string(value: &Value) -> Option<String> {
    match value {
        Value::Null => None,
        Value::String(s) => {
            let trimmed = s.trim();
            if trimmed.is_empty() {
                None
            } else {
                Some(trimmed.to_string())
            }
        }
        Value::Number(n) => Some(n.to_string()),
        Value::Bool(b) => Some(b.to_string()),
        _ => None,
    }
}

/// Champ texte optionnel d'un enregistrement Grist.
fn field_string(fields: &HashMap<String, Value>, name: &str) -> Option<String> {
    fields.get(name).and_then(as_string)
}

/// Champ numérique ou référence Grist (un tableau `[rowId]` -> rowId).
fn field_i64(fields: &HashMap<String, Value>, name: &str) -> Option<i64> {
    fields.get(name).and_then(|value| match value {
        Value::Number(n) => n.as_i64(),
        Value::String(s) => s.trim().parse().ok(),
        Value::Array(t) => {
          for v in t {
            if v.is_number() {
              return v.as_i64();
            }
          }
          None
        },
        _ => None,
    })
}

/// Champ liste Grist (ChoiceList / RefList) : la valeur brute est un tableau
/// dont le premier élément "L" est un préfixe de type « liste », suivi des
/// valeurs elles-mêmes (doublons possibles) ; null si vide. Retourne les
/// valeurs uniques jointes par des virgules (ordre conservé), ou une chaîne
/// telle quelle si l'API renvoie directement du texte.
fn field_list_string(fields: &HashMap<String, Value>, name: &str) -> Option<String> {
    let value = fields.get(name)?;
    match value {
        Value::String(_) => as_string(value),
        Value::Array(items) => {
            // Le préfixe "L" n'est pas une valeur : on l'ignore s'il est présent.
            let values = match items.first() {
                Some(Value::String(s)) if s == "L" => &items[1..],
                _ => items,
            };
            let mut seen: Vec<String> = Vec::new();
            for item in values {
                if let Some(text) = as_string(item) {
                    if !seen.contains(&text) {
                        seen.push(text);
                    }
                }
            }
            if seen.is_empty() {
                None
            } else {
                Some(seen.join(","))
            }
        }
        _ => None,
    }
}

/// Encodage percent-encoding d'une valeur de paramètre d'URL
/// (le filtre JSON contient des caractères interdits dans une URL).
fn url_encode(value: &str) -> String {
    let mut encoded = String::with_capacity(value.len());
    for byte in value.as_bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'.' | b'_' | b'~' => {
                encoded.push(*byte as char)
            }
            _ => encoded.push_str(&format!("%{byte:02X}")),
        }
    }
    encoded
}

/// Télécharge une table Grist (avec filtre JSON optionnel) et retourne
/// les enregistrements bruts. Erreurs explicites pour 401/403/404.
async fn fetch_table(
    client: &Client,
    api_key: &str,
    doc_id: &str,
    table_id: &str,
    filter: Option<String>,
) -> Result<Vec<GristRecord>, String> {
    let mut url = format!("{GRIST_BASE}/docs/{doc_id}/tables/{table_id}/records");
    if let Some(filter) = filter {
        url.push_str("?filter=");
        url.push_str(&url_encode(&filter));
    }
    let request = client.get(&url).bearer_auth(api_key);

    let response = request
        .send()
        .await
        .map_err(|e| format!("Impossible de joindre GRIST : {e}"))?;

    let status = response.status();
    if status == StatusCode::UNAUTHORIZED || status == StatusCode::FORBIDDEN {
        return Err("Clé API invalide ou non autorisée.".to_string());
    }
    if status == StatusCode::NOT_FOUND {
        return Err(format!(
            "Document ou table introuvable ({table_id}). Vérifiez l'ID du document."
        ));
    }
    if !status.is_success() {
        return Err(format!(
            "Erreur GRIST {status} lors de la récupération de {table_id}."
        ));
    }

    let payload: GristRecords = response
        .json()
        .await
        .map_err(|e| format!("Réponse GRIST illisible : {e}"))?;
    Ok(payload.records)
}

pub async fn fetch_ecoles(
    client: &Client,
    api_key: &str,
    doc_id: &str,
) -> Result<Vec<Ecole>, String> {
    let records = fetch_table(client, api_key, doc_id, "T_ecoles", None).await?;
    Ok(records
        .into_iter()
        .map(|record| Ecole {
            id: record.id,
            nom_court: field_string(&record.fields, "Nom_court"),
            nom_complet: field_string(&record.fields, "Nom_complet"),
            ref_: field_string(&record.fields, "Ref"),
            rne: field_string(&record.fields, "RNE"),
            tel: field_string(&record.fields, "Tel"),
            nb_classes: field_string(&record.fields, "nb_classes"),
            dir: field_string(&record.fields, "Dir"),
            tel_dir: field_string(&record.fields, "Tel_dir"),
            jours_decharge: field_string(&record.fields, "Jours_decharge_2"),
            commune: field_string(&record.fields, "Commune"),
            infos: field_string(&record.fields, "Infos"),
            adresse: field_string(&record.fields, "Adresse"),
            college: field_string(&record.fields, "college_2"),
            site_web: field_string(&record.fields, "Site_web"),
            decharge: field_string(&record.fields, "Decharge"),
            adjoint: field_string(&record.fields, "Adjoints"),
            ref_peac: field_string(&record.fields, "Ref_PEAC"),
            ref_num: field_string(&record.fields, "Ref_Num"),
            mairie: field_string(&record.fields, "Mairie"),
            maire: field_string(&record.fields, "Maire"),
            resp_scolaire: field_string(&record.fields, "Resp_scolaire"),
            tel_mairie: field_string(&record.fields, "Tel_mairie"),
            mail_mairie: field_string(&record.fields, "mail_mairie"),
            atsem: field_string(&record.fields, "Atsem"),
            horaires_matin: field_string(&record.fields, "Horiares_matin"),
            horaire_am: field_string(&record.fields, "Horaires_am"),
            recreations: field_string(&record.fields, "recreations"),
            liste_mails: field_string(&record.fields, "Liste_mails"),
            directeur: field_i64(&record.fields, "Directeur"),
            college_raw: field_list_string(&record.fields, "College"),
            jours_decharge_raw: field_list_string(&record.fields, "Jours_decharge"),
            effectif: field_i64(&record.fields, "Effectif"),
        })
        .collect())
}

/// Filtre JSON des classes d'une école : {"Ecole": [[rowId]]}
/// (syntaxe référence de Grist, à encoder pour l'URL).
pub fn classes_filter(ecole_id: i64) -> String {
    format!("{{\"Ecole\": [[{ecole_id}]]}}")
}

/// Mapping d'un enregistrement brut T_classes vers la structure Classe.
fn classe_from_record(record: GristRecord) -> Classe {
    Classe {
        id: record.id,
        ecole: field_i64(&record.fields, "Ecole"),
        effectif: field_i64(&record.fields, "Effectif"),
        effectif_par_niveau: field_string(&record.fields, "Effectif_par_niveau"),
        niveau: field_string(&record.fields, "Niveau"),
        titulaire: field_string(&record.fields, "Titulaire"),
        titulaire_nom: field_string(&record.fields, "Titulaire_Nom"),
        titulaire_prenom: field_string(&record.fields, "Titulaire_Prenom"),
        titulaire_jours: field_string(&record.fields, "Titulaire_Jours2"),
        complements: field_string(&record.fields, "Complements"),
        complement_1_nom: field_string(&record.fields, "Complement_1_Nom"),
        complement_1_prenom: field_string(&record.fields, "Complement_1_Prenom"),
        complement_1_jours: field_string(&record.fields, "Complement_1_Jours2"),
        titulaire_mail: field_string(&record.fields, "Titulaire_Mail"),
        complement_1_mail: field_string(&record.fields, "Complement_1_Mail"),
        infos: field_string(&record.fields, "Infos"),
        mails: field_string(&record.fields, "Mails"),
        niveaux: field_list_string(&record.fields, "Niveaux"),
        titulaire2: field_i64(&record.fields, "Titulaire2"),
        titulaire_jours_raw: field_list_string(&record.fields, "Titulaire_jours"),
        complement_1: field_i64(&record.fields, "Complement_1"),
        complement_1_jours_raw: field_list_string(&record.fields, "Complement_1_jours"),
        complement_2: field_i64(&record.fields, "Complement_2"),
        complement_2_jours_raw: field_list_string(&record.fields, "Complement_2_jours"),
    }
}

pub async fn fetch_all_classes(
    client: &Client,
    api_key: &str,
    doc_id: &str,
) -> Result<Vec<Classe>, String> {
    let records = fetch_table(client, api_key, doc_id, "T_classes", None).await?;
    Ok(records.into_iter().map(classe_from_record).collect())
}

pub async fn fetch_classes(
    client: &Client,
    api_key: &str,
    doc_id: &str,
    ecole_id: i64,
) -> Result<Vec<Classe>, String> {
    let filter = Some(classes_filter(ecole_id));
    let records = fetch_table(client, api_key, doc_id, "T_classes", filter).await?;
    Ok(records.into_iter().map(classe_from_record).collect())
}

pub async fn fetch_pe(client: &Client, api_key: &str, doc_id: &str) -> Result<Vec<Pe>, String> {
    let records = fetch_table(client, api_key, doc_id, "T_PE", None).await?;
    Ok(records
        .into_iter()
        .map(|record| Pe {
            id: record.id,
            nom: field_string(&record.fields, "Nom"),
            prenom: field_string(&record.fields, "Prenom"),
            mail: field_string(&record.fields, "Mail"),
            statut: field_string(&record.fields, "Statut"),
            anciennete: field_string(&record.fields, "Anciennete"),
            jours_travailles: field_string(&record.fields, "jours_travail_2"),
            infos: field_string(&record.fields, "Infos"),
            tuteur: field_string(&record.fields, "Tuteur"),
            postes: field_string(&record.fields, "Postes"),
            ecoles: field_string(&record.fields, "Ecoles"),
            tel_perso: field_string(&record.fields, "Tel_Perso"),
            jours_travailles_raw: field_list_string(&record.fields, "Jours_travailles"),
        })
        .collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn as_string_handles_types() {
        assert_eq!(as_string(&Value::Null), None);
        assert_eq!(as_string(&serde_json::json!("  ")), None);
        assert_eq!(
            as_string(&serde_json::json!("hello")),
            Some("hello".to_string())
        );
        assert_eq!(as_string(&serde_json::json!(42)), Some("42".to_string()));
        assert_eq!(
            as_string(&serde_json::json!(true)),
            Some("true".to_string())
        );
    }

    #[test]
    fn field_i64_parses_references() {
        let fields = HashMap::from([
            ("Ecole".to_string(), serde_json::json!(12)),
            ("Texte".to_string(), serde_json::json!("34")),
            ("Nul".to_string(), serde_json::json!(null)),
        ]);
        assert_eq!(field_i64(&fields, "Ecole"), Some(12));
        assert_eq!(field_i64(&fields, "Texte"), Some(34));
        assert_eq!(field_i64(&fields, "Nul"), None);
        assert_eq!(field_i64(&fields, "Absent"), None);
    }

    #[test]
    fn classes_filter_uses_reference_syntax() {
        assert_eq!(classes_filter(3), "{\"Ecole\": [[3]]}");
    }

    #[test]
    fn field_list_string_decodes_grist_lists() {
        // Format API : ["L", préfixe de type liste, puis les valeurs
        // (doublons possibles) ; null si vide ; chaîne acceptée aussi.
        let fields = HashMap::from([
            (
                "Jours".to_string(),
                serde_json::json!(["L", "L", "M", "V"]),
            ),
            (
                "Niveaux".to_string(),
                serde_json::json!(["L", "PS", "MS", "GS"]),
            ),
            ("Vide".to_string(), serde_json::json!(null)),
            ("Texte".to_string(), serde_json::json!("CP,CE1")),
            ("RefList".to_string(), serde_json::json!(["L", 1, 2])),
        ]);
        assert_eq!(field_list_string(&fields, "Jours"), Some("L,M,V".to_string()));
        assert_eq!(
            field_list_string(&fields, "Niveaux"),
            Some("PS,MS,GS".to_string())
        );
        assert_eq!(field_list_string(&fields, "Vide"), None);
        assert_eq!(
            field_list_string(&fields, "Texte"),
            Some("CP,CE1".to_string())
        );
        assert_eq!(field_list_string(&fields, "RefList"), Some("1,2".to_string()));
        assert_eq!(field_list_string(&fields, "Absent"), None);
    }

    #[test]
    fn record_filter_uses_id_column() {
        assert_eq!(record_filter(42), "{\"id\": [42]}");
    }

    #[test]
    fn url_encode_matches_documentation() {
        assert_eq!(
            url_encode("{\"pet\": [\"cat\", \"dog\"]}"),
            "%7B%22pet%22%3A%20%5B%22cat%22%2C%20%22dog%22%5D%7D"
        );
        assert_eq!(
            url_encode(&classes_filter(3)),
            "%7B%22Ecole%22%3A%20%5B%5B3%5D%5D%7D"
        );
    }
}

/// Champs bruts d'un enregistrement (nom de colonne Grist -> valeur JSON).
pub type RawFields = HashMap<String, Value>;

/// Filtre JSON sur l'identifiant d'une ligne : {"id": [rowId]}
/// (la colonne id est une valeur simple, pas une référence).
fn record_filter(row_id: i64) -> String {
    format!("{{\"id\": [{row_id}]}}")
}

/// Erreurs explicites pour les écritures Grist.
fn check_write_status(status: StatusCode, table_id: &str) -> Result<(), String> {
    if status == StatusCode::UNAUTHORIZED || status == StatusCode::FORBIDDEN {
        return Err("Clé API invalide ou non autorisée (écriture refusée).".to_string());
    }
    if status == StatusCode::NOT_FOUND {
        return Err(format!(
            "Document ou table introuvable ({table_id}). Vérifiez l'ID du document."
        ));
    }
    if !status.is_success() {
        return Err(format!(
            "Erreur GRIST {status} lors de l'écriture dans {table_id}."
        ));
    }
    Ok(())
}

/// Récupère les champs bruts d'un enregistrement (par id). Utilisé avant une
/// écriture pour détecter les modifications concurrentes : si les valeurs
/// distantes diffèrent de celles chargées par l'application, quelqu'un
/// d'autre a modifié la ligne entre-temps.
pub async fn fetch_record_fields(
    client: &Client,
    api_key: &str,
    doc_id: &str,
    table_id: &str,
    row_id: i64,
) -> Result<Option<RawFields>, String> {
    let records = fetch_table(
        client,
        api_key,
        doc_id,
        table_id,
        Some(record_filter(row_id)),
    )
    .await?;
    Ok(records.into_iter().next().map(|record| record.fields))
}

/// Met à jour les champs d'un enregistrement existant (PATCH ; seuls les
/// champs fournis sont modifiés).
pub async fn update_record_fields(
    client: &Client,
    api_key: &str,
    doc_id: &str,
    table_id: &str,
    row_id: i64,
    fields: RawFields,
) -> Result<(), String> {
    let url = format!("{GRIST_BASE}/docs/{doc_id}/tables/{table_id}/records");
    let body = serde_json::json!({"records": [{"id": row_id, "fields": fields}]});
    let response = client
        .patch(&url)
        .bearer_auth(api_key)
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("Impossible de joindre GRIST : {e}"))?;
    check_write_status(response.status(), table_id)
}

/// Crée un enregistrement et retourne son rowId. Pour une colonne référence
/// (Reference), la valeur attendue est le rowId cible ; pour une liste de
/// références (RefList, ex. Ecole de T_classes), un tableau de rowIds.
pub async fn create_record(
    client: &Client,
    api_key: &str,
    doc_id: &str,
    table_id: &str,
    fields: RawFields,
) -> Result<i64, String> {
    let url = format!("{GRIST_BASE}/docs/{doc_id}/tables/{table_id}/records");
    let body = serde_json::json!({"records": [{"fields": fields}]});
    let response = client
        .post(&url)
        .bearer_auth(api_key)
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("Impossible de joindre GRIST : {e}"))?;
    check_write_status(response.status(), table_id)?;
    let payload: GristRecords = response
        .json()
        .await
        .map_err(|e| format!("Réponse GRIST illisible : {e}"))?;
    payload
        .records
        .first()
        .map(|record| record.id)
        .ok_or_else(|| "Réponse GRIST sans identifiant.".to_string())
}

/// Supprime un enregistrement (endpoint dédié /records/delete).
pub async fn delete_record(
    client: &Client,
    api_key: &str,
    doc_id: &str,
    table_id: &str,
    row_id: i64,
) -> Result<(), String> {
    let url = format!("{GRIST_BASE}/docs/{doc_id}/tables/{table_id}/records/delete");
    let body = serde_json::json!({"ids": [row_id]});
    let response = client
        .post(&url)
        .bearer_auth(api_key)
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("Impossible de joindre GRIST : {e}"))?;
    check_write_status(response.status(), table_id)
}
