/**
 * Génération du HTML des liens insérés dans les cellules (injection via innerHTML).
 * Tous les liens portent la classe `inline-link` (rendu discret + icône de type,
 * voir style.css) : `link-pe` fiche enseignant, `link-mail` mail, `link-tel` téléphone.
 */

import type { Ecole, Pe } from "./ficheDoc";
import { text } from "./dom";

/**
 * Lien vers la fiche d'un enseignant (ouvert par le gestionnaire global
 * `a.pe-link` de main.ts via peFromId). `className` permet une classe
 * supplémentaire, ex. "pe-complement".
 */
export function peLink(pe: Pe, label: string, className = ""): string {
  const cls = className ? `pe-link ${className}` : "pe-link";
  return `<a href="#" class="${cls} inline-link link-pe" data-pe-id="${pe.id}">${text(label)}</a>`;
}

/**
 * Met en forme une liste de téléphones (« 06 12 34 56 78, 04 … ») en liens
 * `tel:` séparés par des virgules, espaces remplacés par des points.
 * Retourne "" pour une valeur vide ou inconnue (« ? »).
 */
export function formatTel(value: string | null): string {
  if (value === null || value === undefined || value === "" || value === "?") {
    return "";
  }
  const parts = text(value).split(",");
  return parts
    .map((part) => {
      const display = part.replaceAll(" ", ".");
      return `<a class="inline-link link-tel" href="tel:${display}">${display}</a>`;
    })
    .join("");
}

/**
 * Adresse mail générique d'une école : `ce.<RNE>@ac-lyon.fr`,
 * avec copie éventuelle de la liste de diffusion (`cc=`).
 * Retourne null si le RNE est absent (pas d'adresse exploitable).
 */
export function schoolMailto(ecole: Pick<Ecole, "rne" | "liste_mails">): string | null {
  if (!ecole.rne) {
    return null;
  }
  const to = `ce.${text(ecole.rne)}@ac-lyon.fr`;
  const cc = ecole.liste_mails ? `?cc=${encodeURIComponent(ecole.liste_mails)}` : "";
  return `mailto:${to}${cc}`;
}
