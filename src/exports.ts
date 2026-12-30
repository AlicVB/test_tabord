/**
 * Exports CSV du menu « téléchargements » :
 * - liste de tous les enseignants (tous les champs de T_PE)
 * - liste de toutes les écoles (colonnes du tableau + commune et collège)
 * - enseignants d'une école avec leur affectation et les infos PE correspondantes
 */

import type { Classe, Ecole, Pe } from "./ficheDoc";
import { buildCsv, openCsv } from "./csv";

/** Mail normalisé pour rapprocher un enseignant d'une affectation de classe. */
function normalizeMail(mail: string): string {
  return mail.trim().toLowerCase();
}

/**
 * CSV des enseignants d'une école : une ligne par affectation (titulaire ou
 * complément d'une classe), sans dédoublonnage. Colonnes Statut/Ancienneté/
 * Tuteur/Infos PE remplies depuis T_PE via correspondance du mail.
 */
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

/** CSV de tous les enseignants, avec tous les champs de la table T_PE. */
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

/** CSV de toutes les écoles : commune en première colonne, collège en dernière. */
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
