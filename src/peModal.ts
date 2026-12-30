/**
 * Fiche modale d'un enseignant (surimpression), ouverte depuis le tableau
 * des enseignants, les lignes écoles ou la recherche.
 */

import type { Pe } from "./ficheDoc";
import { text } from "./dom";

/** Ferme la fiche modale si elle est ouverte (aucun effet sinon). */
export function hidePeModal(): void {
  document.getElementById("pe-modal-overlay")?.remove();
}

/**
 * Affiche la fiche de l'enseignant : identité + tous les champs renseignés
 * (statut, ancienneté, jours travaillés, tuteur, postes, écoles, infos).
 * Une seule fiche à la fois : l'ouverture remplace la précédente.
 * Fermeture : bouton ×, clic sur le fond, ou touche Échap (gérée dans main.ts).
 */
export function showPeModal(pe: Pe): void {
  hidePeModal();
  const fullName = [pe.prenom, pe.nom].filter(Boolean).join(" ") || "Enseignant";
  const fields: [string, string | null][] = [
    ["Statut", pe.statut],
    ["Ancienneté", pe.anciennete],
    ["Jours travaillés", pe.jours_travailles],
    ["Tuteur", pe.tuteur],
    ["Postes", pe.postes],
    ["Écoles", pe.ecoles],
    ["Infos", pe.infos],
  ];
  let fieldsHtml = "";
  if (pe.mail) {
    fieldsHtml += `<dt>Mail</dt><dd><a class="inline-link link-mail" href="mailto:${text(pe.mail)}">${text(pe.mail)}</a></dd>`;
  }
  fields.forEach(([label, value]) => {
    if (value) {
      fieldsHtml += `<dt>${label}</dt><dd>${text(value)}</dd>`;
    }
  });
  const overlay = document.createElement("div");
  overlay.className = "pe-modal-overlay";
  overlay.id = "pe-modal-overlay";
  overlay.innerHTML = `
    <div class="pe-modal" role="dialog" aria-label="Fiche enseignant">
      <button class="pe-modal-close" title="Fermer">&times;</button>
      <h2 class="pe-modal-title">${text(fullName)}</h2>
      <dl class="pe-modal-fields">${fieldsHtml}</dl>
    </div>`;
  overlay.addEventListener("click", (event) => {
    if (
      event.target === overlay ||
      (event.target as HTMLElement).closest(".pe-modal-close")
    ) {
      hidePeModal();
    }
  });
  document.body.appendChild(overlay);
}
