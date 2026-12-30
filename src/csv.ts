import { invoke } from "@tauri-apps/api/core";
import { openPath } from "@tauri-apps/plugin-opener";

const SEPARATOR = ";";

function csvField(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  if (raw.includes('"') || raw.includes(SEPARATOR) || raw.includes(",") || /[\r\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

export function buildCsv(headers: string[], rows: (string | number | null | undefined)[][]): string {
  const lines = [headers, ...rows].map((row) => row.map(csvField).join(SEPARATOR));
  // BOM UTF-8 pour que les accents s'affichent correctement dans Excel / LibreOffice
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}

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
