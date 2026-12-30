/**
 * Vue « Écoles » : lignes écoles indépendantes (grille CSS), chacune
 * dépliable pour afficher le tableau de ses classes, avec boutons d'action
 * (fiche PDF, CSV des enseignants, mail à tous les enseignants).
 */

import type { Classe, Ecole } from "./ficheDoc";
import { required, showError, text } from "./dom";
import { generateFichePdf } from "./fichePdf";
import { openEcoleCsv } from "./exports";
import { formatTel, peLink, schoolMailto } from "./links";
import { allPe, peFromDirName, peFromMail } from "./peIndex";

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
  return panel;
}

/** Ajoute les boutons d'action (PDF, CSV, mail collectif) en fin de ligne école. */
function buildActionButtons(
  ecole: Ecole,
  classes: Classe[],
  cellClass: string,
): HTMLDivElement {
  const actions = document.createElement("div");
  actions.className = cellClass + " school-cell-btn no-print";

  const pdfIcon = document.createElement("img");
  pdfIcon.title = "Télécharger la fiche école en PDF";
  pdfIcon.src = "src/assets/application-pdf.svg";
  pdfIcon.addEventListener("click", (event) => {
    event.stopPropagation();
    pdfIcon.style.opacity = "0.4";
    void generateFichePdf(ecole, classes)
      .catch((error) => {
        showError(schoolsError, `Échec de génération du PDF : ${String(error)}`);
      })
      .finally(() => {
        pdfIcon.style.opacity = "";
      });
  });
  actions.append(pdfIcon);

  const csvIcon = document.createElement("img");
  csvIcon.title = "Télécharger la liste des enseignants de l'école";
  csvIcon.src = "src/assets/csv.svg";
  csvIcon.addEventListener("click", (event) => {
    event.stopPropagation();
    csvIcon.style.opacity = "0.4";
    void openEcoleCsv(ecole, classes, allPe())
      .catch((error) => {
        showError(schoolsError, `Échec de génération du CSV : ${String(error)}`);
      })
      .finally(() => {
        csvIcon.style.opacity = "";
      });
  });
  actions.append(csvIcon);

  const mailto = schoolMailto(ecole);
  if (mailto) {
    const mailIcon = document.createElement("a");
    mailIcon.href = mailto;
    mailIcon.title = "Envoyer un mail à tous les enseignants de l'école";
    mailIcon.innerHTML = "<img src=\"src/assets/mail-copy.svg\"/>";
    actions.append(mailIcon);
  }
  return actions;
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
