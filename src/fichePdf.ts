import { invoke } from "@tauri-apps/api/core";
import { openPath } from "@tauri-apps/plugin-opener";
import pdfMake from "pdfmake/build/pdfmake";
import vfsFonts from "pdfmake/build/vfs_fonts";
import { buildAllFichesDocDefinition, buildFicheDocDefinition } from "./ficheDoc";
import type { Classe, Ecole } from "./ficheDoc";

pdfMake.addVirtualFileSystem(vfsFonts);

export async function generateFichePdf(ecole: Ecole, classes: Classe[]): Promise<void> {
  const pdf = pdfMake.createPdf(buildFicheDocDefinition(ecole, classes));
  const base64 = await pdf.getBase64();
  const path = await invoke<string>("write_temp_file", {
    fileName: `fiche-ecole-${ecole.id}.pdf`,
    dataBase64: base64,
  });
  await openPath(path);
}

export async function generateAllFichesPdf(
  ecoles: Ecole[],
  classesByEcole: Map<number, Classe[]>,
): Promise<void> {
  const pdf = pdfMake.createPdf(buildAllFichesDocDefinition(ecoles, classesByEcole));
  const base64 = await pdf.getBase64();
  const path = await invoke<string>("write_temp_file", {
    fileName: "fiches-ecoles.pdf",
    dataBase64: base64,
  });
  await openPath(path);
}
