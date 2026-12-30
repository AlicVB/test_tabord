import type { Classe, Ecole, Pe } from "./ficheDoc";
import { buildCsv, openCsv } from "./csv";

function dedupeKey(nom: string, prenom: string): string {
  return `${nom.trim().toLowerCase()}|${prenom.trim().toLowerCase()}`;
}

interface Affectation {
  nom: string;
  prenom: string;
  mail: string;
  lignes: { niveau: string; jours: string; effectif: string }[];
}

function addAffectation(
  map: Map<string, Affectation>,
  order: string[],
  nom: string | null,
  prenom: string | null,
  mail: string | null,
  jours: string | null,
  classe: Classe,
): void {
  const nomPropre = (nom ?? "").trim();
  if (!nomPropre) {
    return;
  }
  const key = dedupeKey(nomPropre, prenom ?? "");
  let entry = map.get(key);
  if (!entry) {
    entry = { nom: nomPropre, prenom: (prenom ?? "").trim(), mail: (mail ?? "").trim(), lignes: [] };
    map.set(key, entry);
    order.push(key);
  }
  entry.lignes.push({
    niveau: classe.niveau ?? "",
    jours: (jours ?? "").trim(),
    effectif: classe.effectif === null ? "" : String(classe.effectif),
  });
}

export async function openEcoleCsv(ecole: Ecole, classes: Classe[]): Promise<void> {
  const map = new Map<string, Affectation>();
  const order: string[] = [];
  for (const classe of classes) {
    const nomTitulaire = (classe.titulaire_nom ?? "").trim() || (classe.titulaire ?? "").trim();
    addAffectation(
      map,
      order,
      nomTitulaire || null,
      classe.titulaire_prenom,
      classe.titulaire_mail,
      classe.titulaire_jours,
      classe,
    );
    addAffectation(
      map,
      order,
      classe.complement_1_nom,
      classe.complement_1_prenom,
      classe.complement_1_mail,
      classe.complement_1_jours,
      classe,
    );
  }
  const rows = order.map((key) => {
    const entry = map.get(key)!;
    return [
      entry.nom,
      entry.prenom,
      entry.mail,
      entry.lignes.map((l) => (l.jours ? `${l.niveau} (${l.jours})` : l.niveau)).join("\n"),
      entry.lignes.map((l) => l.effectif).join("\n"),
    ];
  });
  const csv = buildCsv(["Nom", "Prénom", "Mail", "Niveaux", "Effectifs"], rows);
  const base = (ecole.nom_court ?? `ecole_${ecole.id}`).replace(/[^\w-]+/g, "_");
  await openCsv(`enseignants_${base}.csv`, csv);
}

export async function openAllPeCsv(pe: Pe[]): Promise<void> {
  const rows = pe.map((p) => [
    p.id,
    p.nom,
    p.prenom,
    p.mail,
    p.statut,
    p.anciennete,
    p.jours_travailles,
    p.infos,
    p.tuteur,
    p.postes,
    p.ecoles,
  ]);
  const csv = buildCsv(
    ["Id", "Nom", "Prénom", "Mail", "Statut", "Ancienneté", "Jours travaillés", "Infos", "Tuteur", "Postes", "Écoles"],
    rows,
  );
  await openCsv("liste_enseignants.csv", csv);
}

export async function openAllEcolesCsv(ecoles: Ecole[]): Promise<void> {
  const rows = ecoles.map((e) => [
    e.commune,
    e.nom_court,
    e.ref_,
    e.rne,
    e.tel,
    e.nb_classes,
    e.dir,
    e.tel_dir,
    e.infos,
    e.college,
  ]);
  const csv = buildCsv(
    ["Commune", "Nom court", "Ref", "RNE", "Tél", "Nb classes", "Dir", "Tél Dir", "Infos", "Collège"],
    rows,
  );
  await openCsv("liste_ecoles.csv", csv);
}
