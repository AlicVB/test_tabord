import { invoke } from "@tauri-apps/api/core";
import { openPath } from "@tauri-apps/plugin-opener";
import pdfMake from "pdfmake/build/pdfmake";
import vfsFonts from "pdfmake/build/vfs_fonts";
import { buildFicheDocDefinition } from "./ficheDoc";
import type { Classe, Ecole } from "./ficheDoc";

pdfMake.addVirtualFileSystem(vfsFonts);

export async function generateFichePdf(ecole: Ecole, classes: Classe[]): Promise<void> {
  const pdf = pdfMake.createPdf(buildFicheDocDefinition(ecole, classes));
  const base64 = await pdf.getBase64();
  const path = await invoke<string>("write_temp_pdf", {
    fileName: `fiche-ecole-${ecole.id}.pdf`,
    dataBase64: base64,
  });
  await openPath(path);
}
