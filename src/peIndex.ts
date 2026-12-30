/**
 * Index des enseignants (table T_PE) : liste courante + accès rapides
 * par identifiant, mail ou nom, utilisés pour relier écoles, classes et fiches.
 */

import type { Pe } from "./ficheDoc";

let peList: Pe[] = [];
const peById = new Map<number, Pe>();
const peByMail = new Map<string, Pe>();
const peByName = new Map<string, Pe>();

/** Mail en minuscules et sans espaces de bord, pour les correspondances. */
export function normalizeMail(mail: string): string {
  return mail.trim().toLowerCase();
}

/**
 * Nom normalisé pour la recherche par nom : minuscules, titres (M., Mme…)
 * retirés, accents et ponctuation neutralisés.
 */
export function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(m|mme|mlle|mr|dr)\.?\b/g, " ")
    .replace(/[^a-zàâäéèêëîïôöùûüç]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Remplace l'index par la liste donnée (triée côté backend).
 * Remplit les trois index : par id, par mail normalisé et par nom
 * (« prénom nom » et « nom prénom »).
 */
export function indexPe(pe: Pe[]): void {
  peList = pe;
  peById.clear();
  peByMail.clear();
  peByName.clear();
  pe.forEach((p) => {
    peById.set(p.id, p);
    if (p.mail) {
      peByMail.set(normalizeMail(p.mail), p);
    }
    const prenom = normalizeName(p.prenom ?? "");
    const nom = normalizeName(p.nom ?? "");
    if (prenom && nom) {
      peByName.set(`${prenom} ${nom}`, p);
      peByName.set(`${nom} ${prenom}`, p);
    }
  });
}

/** Liste complète des enseignants courants (non copiée : ne pas modifier). */
export function allPe(): Pe[] {
  return peList;
}

/** Enseignant par identifiant Grist (liens data-pe-id), ou undefined. */
export function peFromId(id: number): Pe | undefined {
  return peById.get(id);
}

/** Enseignant par mail (correspondance titulaire/complement des classes), ou undefined. */
export function peFromMail(mail: string): Pe | undefined {
  return peByMail.get(normalizeMail(mail));
}

/** Enseignant retrouvé à partir du champ « Dir » d'une école, ou null. */
export function peFromDirName(dir: string | null): Pe | null {
  if (!dir) {
    return null;
  }
  return peByName.get(normalizeName(dir)) ?? null;
}
