import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { generateAllFichesPdf, generateFichePdf } from "./fichePdf";
import type { Classe, Ecole, Pe } from "./ficheDoc";
import { openAllEcolesCsv, openAllPeCsv, openEcoleCsv } from "./exports";
import { openPeSearch } from "./peSearch";

interface GristConfig {
  api_key: string;
  doc_id: string;
}

function required<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Élément manquant : #${id}`);
  }
  return element as T;
}

const header = required<HTMLElement>("app-header");
const setupView = required<HTMLElement>("setup-view");
const setupForm = required<HTMLFormElement>("setup-form");
const apiKeyInput = required<HTMLInputElement>("api-key");
const docIdInput = required<HTMLInputElement>("doc-id");
const setupSubmit = required<HTMLButtonElement>("setup-submit");
const setupError = required<HTMLElement>("setup-error");
const statusView = required<HTMLElement>("status-view");
const statusMessage = required<HTMLElement>("status-message");
const schoolsView = required<HTMLElement>("schools-view");
const schoolsList = required<HTMLElement>("schools-list");
const schoolsError = required<HTMLElement>("schools-error");
const peView = required<HTMLElement>("pe-view");
const peList = required<HTMLElement>("pe-list");
const title_ecole = required<HTMLElement>("title-ecole");
const title_pe = required<HTMLElement>("title-pe");
const lastFetch = required<HTMLElement>("last-fetch");
const reloadBtn = required<HTMLButtonElement>("reload-btn");
const settingsBtn = required<HTMLButtonElement>("settings-btn");
const downloadBtn = required<HTMLImageElement>("download-btn");
const downloadMenu = required<HTMLElement>("download-menu");
const pdfAllBtn = required<HTMLElement>("pdf-all-btn");
const peAllBtn = required<HTMLElement>("pe-all-btn");
const ecoleAllBtn = required<HTMLElement>("ecole-all-btn");
const peSearchBtn = required<HTMLImageElement>("pe-search-btn");

let currentEcoles: Ecole[] = [];
let currentClassesByEcole = new Map<number, Classe[]>();
let currentPe: Pe[] = [];
let peById = new Map<number, Pe>();
let peByMail = new Map<string, Pe>();
let peByName = new Map<string, Pe>();

type Mode = "ecoles" | "enseignants";
let currentMode: Mode = "ecoles";

const CACHE_KEY = "tabord.data-cache.v1";
const dateFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short" });

interface DataCache {
  doc_id: string;
  fetched_at: string;
  ecoles: Ecole[];
  classes: Classe[];
  pe: Pe[];
}

const expandedSchools = new Set<number>();
let activeDocId: string | null = null;
let cachedFetchedAt: string | null = null;
let refreshing = false;

function loadCache(docId: string): DataCache | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as DataCache;
    if (
      parsed.doc_id !== docId ||
      !Array.isArray(parsed.ecoles) ||
      !Array.isArray(parsed.classes) ||
      !Array.isArray(parsed.pe)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function saveCache(docId: string, ecoles: Ecole[], classes: Classe[], pe: Pe[]): void {
  try {
    const cache: DataCache = {
      doc_id: docId,
      fetched_at: new Date().toISOString(),
      ecoles,
      classes,
      pe,
    };
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    /* stockage indisponible : le mode hors ligne ne sera simplement pas disponible */
  }
}

function updateLastFetch(fetchedAt: string | null, state: "ok" | "refreshing" | "error"): void {
  if (fetchedAt) {
    lastFetch.textContent = `Données du ${dateFormat.format(new Date(fetchedAt))}`;
    lastFetch.classList.toggle("error", state === "error");
  } else {
    lastFetch.textContent = "";
  }
  lastFetch.classList.toggle("hidden", lastFetch.textContent === "");
}

function show(el: HTMLElement): void {
  el.classList.remove("hidden");
}

function hide(el: HTMLElement): void {
  el.classList.add("hidden");
}

function showError(el: HTMLElement, message: string): void {
  el.textContent = message;
  show(el);
}

function hideError(el: HTMLElement): void {
  el.textContent = "";
  hide(el);
}

function showOnly(view: HTMLElement | null): void {
  [setupView, statusView, schoolsView, peView].forEach(hide);
  if (view) {
    show(view);
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/\r\n|\r|\n/g, "<br>");
}

function text(value: string | number | null): string {
  return typeof value === 'undefined' || value === null || value === "" ? "" : escapeHtml(value.toString());
}
function format_tel(value: string | null): string {
  if (typeof value === 'undefined' || value === null || value === "" || value === "?") return "";
  let tt = text(value).split("<br>").join(",").split(",");
  let rep = "";
  tt.forEach((val) => {
    let v = val.replaceAll(" ", ".");
    rep += "<a class=\"inline-link link-tel\" href=\"tel:" + v + "\">" + v + "</a>";
  });
  return rep;
}
function setBusy(button: HTMLButtonElement, busy: boolean, label?: string): void {
  button.disabled = busy;
  if (label) {
    button.textContent = label;
  }
}

function renderSchools(ecoles: Ecole[], classesByEcole: Map<number, Classe[]>): void {
  currentEcoles = ecoles;
  currentClassesByEcole = classesByEcole;
  schoolsList.innerHTML = "";
  if (ecoles.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-list";
    empty.textContent = "Aucune école dans la table T_ecoles.";
    schoolsList.appendChild(empty);
    return;
  }
  let last_commune = "";
  ecoles.forEach((ecole) => {
    const classes = classesByEcole.get(ecole.id) ?? [];

    const section = document.createElement("div");
    section.className = "school";

    const name =
      ecole.nom_court === null || ecole.nom_court === "" ? `École ${ecole.id}` : ecole.nom_court;
    const nb =
      ecole.nb_classes === null || ecole.nb_classes === "" ? String(classes.length) : ecole.nb_classes;
    const dirPe = findPeByDir(ecole.dir);
    const dirHtml = dirPe ? peLink(dirPe, ecole.dir ?? "") : text(ecole.dir);
    const rne_link = ecole.rne === null  || ecole.rne === "" ? "" : "<a class=\"inline-link link-mail\" href=\"mailto:ce." + text(ecole.rne) + "@ac-lyon.fr\">" + text(ecole.rne) + "</a>";
    const values: (string | null)[] = [
      name,
      ecole.ref_,
      rne_link,
      format_tel(ecole.tel),
      nb,
      dirHtml,
      ecole.jours_decharge,
      format_tel(ecole.tel_dir),
      ecole.infos,
    ];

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
    let t = "";
    classes.forEach((classe) => {
      t += "<tr><td>" + text(classe.niveau) + "<td>";
      let eff = text(classe.effectif_par_niveau);
      const titulairePe = classe.titulaire_mail
        ? peByMail.get(normalizeMail(classe.titulaire_mail))
        : undefined;
      let pe = titulairePe ? peLink(titulairePe, classe.titulaire ?? "") : text(classe.titulaire);
      if (text(classe.complements) != "") {
        const complementPe = classe.complement_1_mail
          ? peByMail.get(normalizeMail(classe.complement_1_mail))
          : undefined;
        pe += "<br><span class=\"pe-complement\">";
        pe += complementPe
          ? peLink(complementPe, classe.complements ?? "")
          : text(classe.complements);
        pe += "</span>";
      }
      if (eff != "") eff = " (" + eff + ")";
      t += "<td>" + text(classe.effectif) + eff + "<td>";
      t += "<td>" + pe + "<td>";
      t += "<td class=\"cell-max\">" + text(classe.infos) + "<td>";
    });
    body.innerHTML = t;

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

    const cell_cl = (last_commune == text(ecole.commune)) ? "school-cell school-cell-same" : "school-cell";
    const cells = values.map((value) => {
      const cell = document.createElement("div");
      cell.className = cell_cl;
      cell.innerHTML = value === null ? "" : value;
      cell.addEventListener("click", toggle);
      return cell;
    });
    last_commune = text(ecole.commune);
    cells[0].tabIndex = 0;
    cells[0].addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggle();
      }
    });

    const ficheBtn = document.createElement("div");
    ficheBtn.className = cell_cl + " school-cell-btn no-print";
    const ficheBtni = document.createElement("img");
    ficheBtni.title = "Télécharger la fiche école en PDF";
    ficheBtni.src = "src/assets/application-pdf.svg";
    ficheBtni.addEventListener("click", (event) => {
      event.stopPropagation();
      ficheBtni.style.opacity = "0.4";
      void generateFichePdf(ecole, classes)
        .catch((error) => {
          showError(schoolsError, `Échec de génération du PDF : ${String(error)}`);
        })
        .finally(() => {
          ficheBtni.style.opacity = "";
        });
    });
    ficheBtn.append(ficheBtni);
    const ficheBtnCSVAll = document.createElement("img");
    ficheBtnCSVAll.title = "Télécharger la liste des enseignants de l'école"
    ficheBtnCSVAll.src = "src/assets/csv.svg"
    ficheBtnCSVAll.addEventListener("click", (event) => {
      event.stopPropagation();
      ficheBtnCSVAll.style.opacity = "0.4";
      void openEcoleCsv(ecole, classes, currentPe)
        .catch((error) => {
          showError(schoolsError, `Échec de génération du CSV : ${String(error)}`);
        })
        .finally(() => {
          ficheBtnCSVAll.style.opacity = "";
        });
    });
    ficheBtn.append(ficheBtnCSVAll);
    const ficheBtnMailAll = document.createElement("a");
    ficheBtnMailAll.href = "mailto:ce." + ecole.rne + "ac-lyon.fr?cc=" + ecole.liste_mails;
    ficheBtnMailAll.title = "Envoyer un mail à tous les enseignants de l'école"
    ficheBtnMailAll.innerHTML = "<img src=\"src/assets/mail-copy.svg\"/>"
    ficheBtn.append(ficheBtnMailAll);

    section.append(...cells, ficheBtn, panel);
    schoolsList.appendChild(section);
  });
}

function hidePeModal(): void {
  document.getElementById("pe-modal-overlay")?.remove();
}

function showPeModal(pe: Pe): void {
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
  console.log(fields);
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

document.addEventListener(
  "click",
  (event) => {
    const link = (event.target as HTMLElement).closest(
      'a[href^="mailto:"], a[href^="tel:"]',
    );
    if (!link) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const href = link.getAttribute("href");
    if (!href) {
      return;
    }
    void openUrl(href).catch((error) => {
      showError(schoolsError, `Impossible d'ouvrir le lien ${href.split(":")[0]} : ${String(error)}`);
    });
  },
  true,
);

document.addEventListener(
  "click",
  (event) => {
    const link = (event.target as HTMLElement).closest("a.pe-link");
    if (!link) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const pe = peById.get(Number(link.getAttribute("data-pe-id")));
    if (pe) {
      showPeModal(pe);
    }
  },
  true,
);

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    hidePeModal();
    downloadMenu.classList.add("hidden");
  }
});

downloadBtn.addEventListener("click", (event) => {
  event.stopPropagation();
  downloadMenu.classList.toggle("hidden");
});

downloadMenu.addEventListener("click", () => {
  downloadMenu.classList.add("hidden");
});

document.addEventListener("click", (event) => {
  if (
    !downloadMenu.classList.contains("hidden") &&
    !downloadMenu.contains(event.target as Node)
  ) {
    downloadMenu.classList.add("hidden");
  }
});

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

function comparePe(a: Pe, b: Pe, key: PeSortKey): number {
  return (a[key] ?? "").localeCompare(b[key] ?? "", "fr", { sensitivity: "base" });
}

function sortedPe(): Pe[] {
  return [...currentPe].sort((a, b) => {
    const primary = comparePe(a, b, peSortKey);
    if (primary !== 0) {
      return primary * peSortDir;
    }
    const byNom = comparePe(a, b, "nom");
    if (byNom !== 0) {
      return byNom;
    }
    return 0;
  });
}

function renderPe(): void {
  peList.innerHTML = "";
  if (currentPe.length === 0) {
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
        td.innerHTML = [p.nom, p.prenom].filter(Boolean).join(" ");
      } else if (key === "mail") {
        const mail = p.mail ?? "";
        td.innerHTML = mail ? `<a class="inline-link link-mail" href="mailto:${escapeHtml(mail)}">${text(mail)}</a>` : "";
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

function applyMode(): void {
  title_ecole.classList.toggle("active", currentMode === "ecoles");
  title_pe.classList.toggle("active", currentMode === "enseignants");
  if (currentMode === "ecoles") {
    showOnly(schoolsView);
  } else {
    renderPe();
    showOnly(peView);
  }
}

function setMode(mode: Mode): void {
  currentMode = mode;
  applyMode();
}

title_ecole.addEventListener("click", () => setMode("ecoles"));
title_pe.addEventListener("click", () => setMode("enseignants"));

function normalizeMail(mail: string): string {
  return mail.trim().toLowerCase();
}

function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(m|mme|mlle|mr|dr)\.?\b/g, " ")
    .replace(/[^a-zàâäéèêëîïôöùûüç]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function indexPe(pe: Pe[]): void {
  currentPe = pe;
  peById = new Map();
  peByMail = new Map();
  peByName = new Map();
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

function findPeByDir(dir: string | null): Pe | null {
  if (!dir) {
    return null;
  }
  return peByName.get(normalizeName(dir)) ?? null;
}

function peLink(pe: Pe, label: string, className = ""): string {
  const cls = className ? `pe-link ${className}` : "pe-link";
  return `<a href="#" class="${cls} inline-link link-pe" data-pe-id="${pe.id}">${text(label)}</a>`;
}

function groupByEcole(classes: Classe[]): Map<number, Classe[]> {  const classesByEcole = new Map<number, Classe[]>();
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

async function fetchData(): Promise<{ ecoles: Ecole[]; classes: Classe[]; pe: Pe[] }> {
  const [ecoles, classes, pe] = await Promise.all([
    invoke<Ecole[]>("get_ecoles"),
    invoke<Classe[]>("get_all_classes"),
    invoke<Pe[]>("get_pe"),
  ]);
  console.log(ecoles);
  return { ecoles, classes, pe };
}

async function loadAll(docId: string): Promise<void> {
  showOnly(statusView);
  statusMessage.textContent = "Chargement des écoles, des classes et des enseignants…";
  hideError(schoolsError);
  try {
    const { ecoles, classes, pe } = await fetchData();
    activeDocId = docId;
    saveCache(docId, ecoles, classes, pe);
    cachedFetchedAt = new Date().toISOString();
    indexPe(pe);
    renderSchools(ecoles, groupByEcole(classes));
    applyMode();
    updateLastFetch(cachedFetchedAt, "ok");
    show(header);
  } catch (error) {
    showOnly(setupView);
    showError(setupError, String(error));
  }
}

async function refreshInBackground(docId: string): Promise<void> {
  if (refreshing) {
    return;
  }
  refreshing = true;
  reloadBtn.classList.add("busy");
  updateLastFetch(cachedFetchedAt, "refreshing");
  try {
    const { ecoles, classes, pe } = await fetchData();
    if (activeDocId !== docId) {
      return;
    }
    saveCache(docId, ecoles, classes, pe);
    cachedFetchedAt = new Date().toISOString();
    indexPe(pe);
    renderSchools(ecoles, groupByEcole(classes));
    applyMode();
    updateLastFetch(cachedFetchedAt, "ok");
  } catch {
    updateLastFetch(cachedFetchedAt, "error");
  } finally {
    refreshing = false;
    reloadBtn.classList.remove("busy");
  }
}

async function init(): Promise<void> {
  //try {
    const config = await invoke<GristConfig | null>("get_config");
    if (config && config.doc_id) {
      show(header);
      apiKeyInput.value = config.api_key || "";
      docIdInput.value = config.doc_id;
      activeDocId = config.doc_id;
      const cached = loadCache(config.doc_id);
      if (cached) {
        cachedFetchedAt = cached.fetched_at;
        indexPe(cached.pe);
        renderSchools(cached.ecoles, groupByEcole(cached.classes));
        applyMode();
        updateLastFetch(cachedFetchedAt, "ok");
        void refreshInBackground(config.doc_id);
        return;
      }
      await loadAll(config.doc_id);
      return;
    }
  /*} catch (error) {
    showError(setupError, String(error));
  }*/
  showOnly(setupView);
  apiKeyInput.focus();
}

setupForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  hideError(setupError);
  setBusy(setupSubmit, true, "Enregistrement…");
  const docId = docIdInput.value.trim();
  try {
    await invoke<void>("save_config", {
      apiKey: apiKeyInput.value.trim(),
      docId,
    });
    setBusy(setupSubmit, false, "Enregistrer et charger");
    expandedSchools.clear();
    activeDocId = docId;
    await loadAll(docId);
  } catch (error) {
    setBusy(setupSubmit, false, "Enregistrer et charger");
    showError(setupError, String(error));
  }
});

reloadBtn.addEventListener("click", () => {
  if (!activeDocId) {
    return;
  }
  if (schoolsView.classList.contains("hidden")) {
    void loadAll(activeDocId);
  } else {
    void refreshInBackground(activeDocId);
  }
});

settingsBtn.addEventListener("click", () => {
  hideError(setupError);
  showOnly(setupView);
  apiKeyInput.focus();
});

pdfAllBtn.addEventListener("click", () => {
  if (currentEcoles.length === 0) {
    return;
  }
  hideError(schoolsError);
  pdfAllBtn.style.opacity = "0.4";
  void generateAllFichesPdf(currentEcoles, currentClassesByEcole)
    .catch((error) => {
      showError(schoolsError, `Échec de génération du PDF : ${String(error)}`);
    })
    .finally(() => {
      pdfAllBtn.style.opacity = "";
    });
});

peAllBtn.addEventListener("click", () => {
  if (currentPe.length === 0) {
    return;
  }
  hideError(schoolsError);
  peAllBtn.style.opacity = "0.4";
  void openAllPeCsv(currentPe)
    .catch((error) => {
      showError(schoolsError, `Échec de génération du CSV : ${String(error)}`);
    })
    .finally(() => {
      peAllBtn.style.opacity = "";
    });
});

ecoleAllBtn.addEventListener("click", () => {
  if (currentEcoles.length === 0) {
    return;
  }
  hideError(schoolsError);
  ecoleAllBtn.style.opacity = "0.4";
  void openAllEcolesCsv(currentEcoles)
    .catch((error) => {
      showError(schoolsError, `Échec de génération du CSV : ${String(error)}`);
    })
    .finally(() => {
      ecoleAllBtn.style.opacity = "";
    });
});

peSearchBtn.addEventListener("click", () => {
  if (currentPe.length === 0) {
    return;
  }
  openPeSearch(currentPe, showPeModal);
});

void init();
