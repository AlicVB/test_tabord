/**
 * Vue « Écoles » : lignes écoles indépendantes (grille CSS), chacune
 * dépliable pour afficher le tableau de ses classes.
 * Toutes les actions (fiche PDF, CSV des enseignants, mail collectif,
 * modification, ajout/suppression de classe) sont regroupées dans un menu
 * ouvert par une icône unique ⋮ en fin de ligne (voir rowMenu.ts).
 * Les écritures Grist passent par recordEdit.ts (bouton « Enregistrer »
 * explicite + détection de conflits) puis déclenchent un rafraîchissement
 * via appState.notifyDataChanged().
 */

import type { Classe, Ecole } from "./ficheDoc";
import { required, showError, text } from "./dom";
import { generateFichePdf } from "./fichePdf";
import { openEcoleCsv } from "./exports";
import { formatTel, peLink, schoolMailto } from "./links";
import { allPe, peFromDirName, peFromMail } from "./peIndex";
import { openRowMenu, type RowMenuItem } from "./rowMenu";
import { openRecordEdit, confirmDeleteRecord } from "./recordEdit";
import { CLASSE_EDIT_FIELDS, ECOLE_EDIT_FIELDS } from "./editFields";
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

/** Menu d'édition d'une école (formulaire avec tous les champs modifiables). */
function editEcole(ecole: Ecole): void {
  openRecordEdit({
    tableId: "T_ecoles",
    rowId: ecole.id,
    title: `Modifier l'école ${ecole.nom_court ?? ecole.id}`,
    fields: ECOLE_EDIT_FIELDS,
    base: baseFrom(ecole as unknown as Record<string, unknown>, ECOLE_EDIT_FIELDS.map((f) => f.key)),
    onSaved: notifyDataChanged,
  });
}

/** Formulaire de création d'une classe rattachée à l'école (référence Ecole). */
function addClasse(ecole: Ecole): void {
  openRecordEdit({
    tableId: "T_classes",
    rowId: null,
    title: `Ajouter une classe à ${ecole.nom_court ?? ecole.id}`,
    fields: CLASSE_EDIT_FIELDS,
    base: {},
    // Ecole est une RefList dans GRIST : l'API exige le format encodé
    // ["L", rowId...] (le "L" est le préfixe de type liste).
    extraFields: { Ecole: ["L", ecole.id] },
    onSaved: notifyDataChanged,
  });
}

/** Suppression d'une classe (avec confirmation). */
function deleteClasse(classe: Classe): void {
  confirmDeleteRecord("T_classes", classe.id, `la classe ${classe.niveau ?? classe.id}`, notifyDataChanged);
}

/** Icône ⋮ d'une ligne de classe : menu modifier / supprimer. */
function attachClasseMenu(row: HTMLTableRowElement, classe: Classe): void {
  const cell = document.createElement("td");
  cell.className = "row-actions-cell no-print";
  const menuIcon = document.createElement("img");
  menuIcon.src = "src/assets/menu.svg";
  menuIcon.title = "Actions de la classe";
  menuIcon.addEventListener("click", (event) => {
    event.stopPropagation();
    const items: RowMenuItem[] = [
      { label: "Modifier la classe", title: "Modifier les informations de la classe dans GRIST", action: () => editClasse(classe) },
      { label: "Supprimer la classe", title: "Supprimer définitivement cette classe", danger: true, action: () => deleteClasse(classe) },
    ];
    openRowMenu(menuIcon, items);
  });
  cell.append(menuIcon);
  row.append(cell);
}

/** Menu d'édition d'une classe existante. */
function editClasse(classe: Classe): void {
  openRecordEdit({
    tableId: "T_classes",
    rowId: classe.id,
    title: `Modifier la classe ${classe.niveau ?? classe.id}`,
    fields: CLASSE_EDIT_FIELDS,
    base: baseFrom(classe as unknown as Record<string, unknown>, CLASSE_EDIT_FIELDS.map((f) => f.key)),
    onSaved: notifyDataChanged,
  });
}

const schoolsList = required<HTMLElement>("schools-list");
const schoolsError = required<HTMLElement>("schools-error");

/** Écoles actuellement dépliées, pour conserver l'état entre deux rendus. */
const expandedSchools = new Set<number>();

/** Réinitialise l'état déplié (changement de document Grist). */
export function clearExpandedSchools(): void {
  expandedSchools.clear();
}

/** Groupe les classes par identifiant d'école (référence Grist). */
export function groupByEcole(classes: Classe[]): Map<number, Classe[]> {
  const classesByEcole = new Map<number, Classe[]>();
  classes.forEach((classe) => {
    if (classe.ecole === null) {
      return;
    }
    const existing = classesByEcole.get(classe.ecole);
    if (existing) {
      existing.push(classe);
    } else {
      classesByEcole.set(classe.ecole, [classe]);
    }
  });
  return classesByEcole;
}

/** Construit le tableau HTML des classes d'une école (niveau, effectifs, PE). */
function buildClassesPanel(classes: Classe[]): HTMLDivElement {
  const panel = document.createElement("div");
  panel.className = "school-classes hidden";
  const table = document.createElement("table");
  table.className = "data-table";
  table.innerHTML = "<tbody></tbody>";
  panel.appendChild(table);

  const body = table.querySelector("tbody");
  if (!body) {
    throw new Error("Table de classes mal initialisée");
  }
  let html = "";
  classes.forEach((classe) => {
    html += "<tr><td>" + text(classe.niveau) + "<td>";
    const effectifDetail = text(classe.effectif_par_niveau);
    const titulairePe = classe.titulaire_mail
      ? peFromMail(classe.titulaire_mail)
      : undefined;
    let peHtml = titulairePe ? peLink(titulairePe, classe.titulaire ?? "") : text(classe.titulaire);
    if (text(classe.complements) !== "") {
      const complementPe = classe.complement_1_mail
        ? peFromMail(classe.complement_1_mail)
        : undefined;
      peHtml += "<br><span class=\"pe-complement\">";
      peHtml += complementPe
        ? peLink(complementPe, classe.complements ?? "")
        : text(classe.complements);
      peHtml += "</span>";
    }
    const effSuffix = effectifDetail !== "" ? " (" + effectifDetail + ")" : "";
    html += "<td>" + text(classe.effectif) + effSuffix + "<td>";
    html += "<td>" + peHtml + "<td>";
    html += "<td class=\"cell-max\">" + text(classe.infos) + "<td>";
  });
  body.innerHTML = html;
  // Icône d'actions ⋮ en fin de chaque ligne de classe
  Array.from(body.rows).forEach((row, index) => {
    const classe = classes[index];
    if (classe) {
      attachClasseMenu(row, classe);
    }
  });
  return panel;
}

/**
 * Cellule d'actions en fin de ligne école : une icône ⋮ ouvrant le menu
 * regroupant fiche PDF, CSV, mail collectif, modification de l'école
 * et ajout d'une classe.
 */
function buildActionButtons(
  ecole: Ecole,
  classes: Classe[],
  cellClass: string,
): HTMLDivElement {
  const actions = document.createElement("div");
  actions.className = cellClass + " school-cell-btn no-print";
  const menuIcon = document.createElement("img");
  menuIcon.src = "src/assets/menu.svg";
  menuIcon.title = "Actions de l'école";
  menuIcon.addEventListener("click", (event) => {
    event.stopPropagation();
    const items: RowMenuItem[] = [
      {
        label: "Fiche école PDF",
        title: "Créer et ouvrir la fiche de l'école en PDF",
        action: () => {
          void generateFichePdf(ecole, classes).catch((error) => {
            showError(schoolsError, `Échec de génération du PDF : ${String(error)}`);
          });
        },
      },
      {
        label: "CSV des enseignants",
        title: "Créer et ouvrir un CSV des enseignants de l'école avec leurs affectations",
        action: () => {
          void openEcoleCsv(ecole, classes, allPe()).catch((error) => {
            showError(schoolsError, `Échec de génération du CSV : ${String(error)}`);
          });
        },
      },
      {
        label: "Mail à tous les enseignants",
        title: "Ouvrir le client mail avec la liste de diffusion de l'école en copie",
        action: () => openMailto(schoolMailto(ecole)),
      },
      { label: "Modifier l'école", title: "Modifier les informations de l'école dans GRIST", action: () => editEcole(ecole) },
      { label: "Ajouter une classe", title: "Créer une nouvelle classe dans cette école", action: () => addClasse(ecole) },
    ];
    openRowMenu(menuIcon, items);
  });
  actions.append(menuIcon);
  return actions;
}

/** Ouvre un lien mailto via un clic programmatique (intercepté par main.ts). */
function openMailto(href: string | null): void {
  if (!href) {
    return;
  }
  const link = document.createElement("a");
  link.href = href;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

/**
 * Rend la liste des écoles. Chaque école est une ligne de cellules
 * (mêmes largeurs via la grille CSS) ; un clic plie/déplie les classes.
 * `classesByEcole` : classes déjà groupées par école (voir groupByEcole).
 */
export function renderSchools(ecoles: Ecole[], classesByEcole: Map<number, Classe[]>): void {
  schoolsList.innerHTML = "";
  if (ecoles.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-list";
    empty.textContent = "Aucune école dans la table T_ecoles.";
    schoolsList.appendChild(empty);
    return;
  }
  let lastCommune = "";
  ecoles.forEach((ecole) => {
    const classes = classesByEcole.get(ecole.id) ?? [];

    const section = document.createElement("div");
    section.className = "school";

    const name =
      ecole.nom_court === null || ecole.nom_court === "" ? `École ${ecole.id}` : ecole.nom_court;
    const nbClasses =
      ecole.nb_classes === null || ecole.nb_classes === "" ? String(classes.length) : ecole.nb_classes;
    const dirPe = peFromDirName(ecole.dir);
    const dirHtml = dirPe ? peLink(dirPe, ecole.dir ?? "") : text(ecole.dir);
    const rneLink =
      ecole.rne === null || ecole.rne === ""
        ? ""
        : `<a class="inline-link link-mail" href="mailto:ce.${text(ecole.rne)}@ac-lyon.fr">${text(ecole.rne)}</a>`;
    const cellsHtml: (string | null)[] = [
      text(name),
      text(ecole.ref_),
      rneLink,
      formatTel(ecole.tel),
      text(nbClasses),
      dirHtml,
      text(ecole.jours_decharge),
      formatTel(ecole.tel_dir),
      text(ecole.infos),
    ];

    const panel = buildClassesPanel(classes);

    const toggle = (): void => {
      const open = section.classList.toggle("open");
      panel.classList.toggle("hidden", !open);
      if (open) {
        expandedSchools.add(ecole.id);
      } else {
        expandedSchools.delete(ecole.id);
      }
    };

    if (expandedSchools.has(ecole.id)) {
      section.classList.add("open");
      panel.classList.remove("hidden");
    }

    const cellClass =
      lastCommune === text(ecole.commune) ? "school-cell school-cell-same" : "school-cell";
    const cells = cellsHtml.map((value) => {
      const cell = document.createElement("div");
      cell.className = cellClass;
      cell.innerHTML = value ?? "";
      cell.addEventListener("click", toggle);
      return cell;
    });
    lastCommune = text(ecole.commune);
    cells[0].tabIndex = 0;
    cells[0].addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggle();
      }
    });

    const actions = buildActionButtons(ecole, classes, cellClass);

    section.append(...cells, actions, panel);
    schoolsList.appendChild(section);
  });
}
