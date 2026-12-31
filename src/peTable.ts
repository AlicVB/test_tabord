/**
 * Vue « Enseignants » : tableau triable (clic sur les en-têtes) de la table T_PE.
 * Un clic sur une ligne (ou Entrée/Espace au clavier) ouvre la fiche modale ;
 * un clic sur le mail ouvre le client mail sans ouvrir la fiche.
 * Chaque ligne a une icône ⋮ (voir rowMenu.ts) donnant accès à l'ajout,
 * la modification et la suppression dans GRIST (via recordEdit.ts).
 */

import type { Pe } from "./ficheDoc";
import { required, text } from "./dom";
import { showPeModal } from "./peModal";
import { allPe } from "./peIndex";
import { openRowMenu, type RowMenuItem } from "./rowMenu";
import { openRecordEdit, confirmDeleteRecord } from "./recordEdit";
import { PE_EDIT_FIELDS } from "./editFields";
import { notifyDataChanged } from "./appState";

/** Valeurs d'un objet (champs TS) sous forme { clé -> string } pour le formulaire. */
function baseFrom(obj: Record<string, unknown>, keys: string[]): Record<string, string> {
  const base: Record<string, string> = {};
  keys.forEach((key) => {
    const value = obj[key];
    base[key] = value === null || value === undefined ? "" : String(value);
  });
  return base;
}

function fullName(p: Pe): string {
  return [p.prenom, p.nom].filter(Boolean).join(" ") || `enseignant ${p.id}`;
}

/** Formulaire de création d'un enseignant (table T_PE). */
function addPe(): void {
  openRecordEdit({
    tableId: "T_PE",
    rowId: null,
    title: "Ajouter un enseignant",
    fields: PE_EDIT_FIELDS,
    base: {},
    onSaved: notifyDataChanged,
  });
}

/** Menu d'édition d'un enseignant existant. */
function editPe(p: Pe): void {
  openRecordEdit({
    tableId: "T_PE",
    rowId: p.id,
    title: `Modifier ${fullName(p)}`,
    fields: PE_EDIT_FIELDS,
    base: baseFrom(p as unknown as Record<string, unknown>, PE_EDIT_FIELDS.map((f) => f.key)),
    onSaved: notifyDataChanged,
  });
}

/** Suppression d'un enseignant (avec confirmation). */
function deletePe(p: Pe): void {
  confirmDeleteRecord("T_PE", p.id, `l'enseignant ${fullName(p)}`, notifyDataChanged);
}

/** Icône ⋮ d'une ligne d'enseignant : ajouter / modifier / supprimer. */
function attachPeMenu(row: HTMLTableRowElement, p: Pe): void {
  const cell = document.createElement("td");
  cell.className = "row-actions-cell no-print";
  const menuIcon = document.createElement("img");
  menuIcon.src = "src/assets/menu.svg";
  menuIcon.title = "Actions de l'enseignant";
  menuIcon.addEventListener("click", (event) => {
    event.stopPropagation();
    const items: RowMenuItem[] = [
      { label: "Ajouter un enseignant", title: "Créer une nouvelle fiche enseignant dans GRIST", action: () => addPe() },
      { label: "Modifier l'enseignant", title: "Modifier les informations dans GRIST", action: () => editPe(p) },
      { label: "Supprimer l'enseignant", title: "Supprimer définitivement cette fiche", danger: true, action: () => deletePe(p) },
    ];
    openRowMenu(menuIcon, items);
  });
  cell.append(menuIcon);
  row.append(cell);
}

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
    attachPeMenu(tr, p);
    tbody.appendChild(tr);
  });
  table.appendChild(tbody);
  peList.appendChild(table);
}
