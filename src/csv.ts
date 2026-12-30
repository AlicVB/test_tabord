import { invoke } from "@tauri-apps/api/core";
import { openPath } from "@tauri-apps/plugin-opener";

/**
 * Génération et ouverture de fichiers CSV.
 * Séparateur ";", fins de ligne CRLF et BOM UTF-8 : le fichier s'ouvre
 * directement dans Excel ou LibreOffice Calc avec les accents corrects.
 */

const SEPARATOR = ";";

/** Échappe une valeur pour une cellule CSV (guillemets, séparateur, retours à la ligne). */
function csvField(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  if (raw.includes('"') || raw.includes(SEPARATOR) || raw.includes(",") || /[\r\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

/** Assemble un CSV complet (en-têtes + lignes), prêt à écrire tel quel. */
export function buildCsv(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const lines = [headers, ...rows].map((row) => row.map(csvField).join(SEPARATOR));
  // BOM UTF-8 pour que les accents s'affichent correctement dans Excel / LibreOffice
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

/**
 * Écrit le CSV dans un fichier temporaire (commande Rust `write_temp_file`)
 * puis l'ouvre avec l'application par défaut du système.
 */
export async function openCsv(fileName: string, csv: string): Promise<void> {
  const bytes = new TextEncoder().encode(csv);
  let binary = "";
  bytes.forEach((byte) => {
    binary += String.fromCharCode(byte);
  });
  const path = await invoke<string>("write_temp_file", {
    fileName,
    dataBase64: btoa(binary),
  });
  await openPath(path);
}
