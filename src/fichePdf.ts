import { invoke } from "@tauri-apps/api/core";
import { openPath } from "@tauri-apps/plugin-opener";
import pdfMake from "pdfmake/build/pdfmake";
import vfsFonts from "pdfmake/build/vfs_fonts";
import { buildAllFichesDocDefinition, buildFicheDocDefinition } from "./ficheDoc";
import type { Classe, Ecole } from "./ficheDoc";

/**
 * Génération des fiches écoles PDF (pdfmake) : le PDF est écrit dans un
 * fichier temporaire (commande Rust `write_temp_file`) puis ouvert avec
 * l'application par défaut du système.
 */

pdfMake.addVirtualFileSystem(vfsFonts);

/** Génère et ouvre la fiche d'une seule école. */
export async function generateFichePdf(ecole: Ecole, classes: Classe[]): Promise<void> {
  const pdf = pdfMake.createPdf(buildFicheDocDefinition(ecole, classes));
  const base64 = await pdf.getBase64();
  const path = await invoke<string>("write_temp_file", {
    fileName: `fiche-ecole-${ecole.id}.pdf`,
    dataBase64: base64,
  });
  await openPath(path);
}

/** Génère et ouvre un PDF unique contenant une fiche par école (une page chacune). */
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
