import type { Classe, Ecole, Pe } from "./ficheDoc";
import { buildCsv, openCsv } from "./csv";

function normalizeMail(mail: string): string {
  return mail.trim().toLowerCase();
}

export async function openEcoleCsv(ecole: Ecole, classes: Classe[], pe: Pe[]): Promise<void> {
  const peByMail = new Map<string, Pe>();
  for (const p of pe) {
    if (p.mail) {
      peByMail.set(normalizeMail(p.mail), p);
    }
  }
  const ecoleLabel = [ecole.commune, ecole.nom_complet].filter(Boolean).join(" - ");
  const rows: (string | number | null | undefined)[][] = [];
  for (const classe of classes) {
    const nomTitulaire = (classe.titulaire_nom ?? "").trim() || (classe.titulaire ?? "").trim();
    const affectations = [
      {
        nom: nomTitulaire || null,
        prenom: classe.titulaire_prenom,
        mail: classe.titulaire_mail,
        jours: classe.titulaire_jours,
      },
      {
        nom: classe.complement_1_nom,
        prenom: classe.complement_1_prenom,
        mail: classe.complement_1_mail,
        jours: classe.complement_1_jours,
      },
    ];
    for (const aff of affectations) {
      const nom = (aff.nom ?? "").trim();
      if (!nom) {
        continue;
      }
      const matched = aff.mail ? peByMail.get(normalizeMail(aff.mail)) : undefined;
      rows.push([
        (aff.mail ?? "").trim(),
        nom,
        (aff.prenom ?? "").trim(),
        ecoleLabel,
        classe.niveau,
        (aff.jours ?? "").trim(),
        classe.effectif,
        classe.infos,
        matched?.statut ?? "",
        matched?.anciennete ?? "",
        matched?.tuteur ?? "",
        matched?.infos ?? "",
      ]);
    }
  }
  const csv = buildCsv(
    [
      "Mail",
      "Nom",
      "Prénom",
      "École",
      "Niveau",
      "Jours",
      "Effectif",
      "Infos classe",
      "Statut",
      "Ancienneté",
      "Tuteur",
      "Infos PE",
    ],
    rows,
  );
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
