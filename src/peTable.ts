/**
 * Vue « Enseignants » : tableau triable (clic sur les en-têtes) de la table T_PE.
 * Un clic sur une ligne (ou Entrée/Espace au clavier) ouvre la fiche modale ;
 * un clic sur le mail ouvre le client mail sans ouvrir la fiche.
 */

import type { Pe } from "./ficheDoc";
import { required, text } from "./dom";
import { showPeModal } from "./peModal";
import { allPe } from "./peIndex";

const peList = required<HTMLElement>("pe-list");

type PeSortKey =
  | "nom"
  | "mail"
  | "anciennete"
  | "jours_travailles"
  | "tuteur"
  | "postes"
  | "infos";

const PE_COLUMNS: { key: PeSortKey; label: string }[] = [
  { key: "nom", label: "Nom prénom" },
  { key: "mail", label: "Mail" },
  { key: "postes", label: "Postes" },
  { key: "jours_travailles", label: "J. travail" },
  { key: "anciennete", label: "Anc." },
  { key: "tuteur", label: "Tuteur" },
  { key: "infos", label: "Infos" },
];

let peSortKey: PeSortKey = "nom";
let peSortDir: 1 | -1 = 1;

/** Comparaison insensible à la casse/accents, ordre français. */
function comparePe(a: Pe, b: Pe, key: PeSortKey): number {
  return (a[key] ?? "").localeCompare(b[key] ?? "", "fr", { sensitivity: "base" });
}

/**
 * Liste triée selon la colonne et le sens choisis ; à égalité,
 * tri secondaire nom puis prénom pour un ordre stable.
 */
function sortedPe(): Pe[] {
  return [...allPe()].sort((a, b) => {
    const primary = comparePe(a, b, peSortKey);
    if (primary !== 0) {
      return primary * peSortDir;
    }
    const byNom = comparePe(a, b, "nom");
    if (byNom !== 0) {
      return byNom;
    }
    return (a.prenom ?? "").localeCompare(b.prenom ?? "", "fr", { sensitivity: "base" });
  });
}

/** Rend le tableau complet des enseignants (recréé à chaque appel). */
export function renderPe(): void {
  peList.innerHTML = "";
  if (allPe().length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-list";
    empty.textContent = "Aucun enseignant dans la table T_PE.";
    peList.appendChild(empty);
    return;
  }
  const table = document.createElement("table");
  table.className = "data-table pe-table";
  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  PE_COLUMNS.forEach(({ key, label }) => {
    const th = document.createElement("th");
    th.className = "pe-sortable";
    const active = peSortKey === key;
    if (active) {
      th.classList.add("sorted");
    }
    const indicator = active ? (peSortDir === 1 ? "▲" : "▼") : "";
    th.innerHTML = `${text(label)} <span class="pe-sort-indicator">${indicator}</span>`;
    th.addEventListener("click", () => {
      if (peSortKey === key) {
        peSortDir = peSortDir === 1 ? -1 : 1;
      } else {
        peSortKey = key;
        peSortDir = 1;
      }
      renderPe();
    });
    headRow.appendChild(th);
  });
  thead.appendChild(headRow);
  table.appendChild(thead);
  const tbody = document.createElement("tbody");
  sortedPe().forEach((p) => {
    const tr = document.createElement("tr");
    tr.tabIndex = 0;
    PE_COLUMNS.forEach(({ key }) => {
      const td = document.createElement("td");
      if (key === "nom") {
        td.textContent = [p.nom, p.prenom].filter(Boolean).join(" ");
      } else if (key === "mail") {
        const mail = p.mail ?? "";
        td.innerHTML = mail
          ? `<a class="inline-link link-mail" href="mailto:${text(mail)}">${text(mail)}</a>`
          : "";
      } else {
        td.innerHTML = text(p[key]);
      }
      tr.appendChild(td);
    });
    tr.addEventListener("click", (event) => {
      if ((event.target as HTMLElement).closest("a[href^='mailto:']")) {
        return;
      }
      showPeModal(p);
    });
    tr.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        showPeModal(p);
      }
    });
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  peList.appendChild(table);
}
