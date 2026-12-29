import { invoke } from "@tauri-apps/api/core";
import { generateAllFichesPdf, generateFichePdf } from "./fichePdf";
import type { Classe, Ecole } from "./ficheDoc";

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
const title = required<HTMLElement>("title");
const lastFetch = required<HTMLElement>("last-fetch");
const homeBtn = required<HTMLButtonElement>("home-btn");
const reloadBtn = required<HTMLButtonElement>("reload-btn");
const settingsBtn = required<HTMLButtonElement>("settings-btn");
const pdfAllBtn = required<HTMLImageElement>("pdf-all-btn");

let currentEcoles: Ecole[] = [];
let currentClassesByEcole = new Map<number, Classe[]>();

const CACHE_KEY = "tabord.data-cache.v1";
const dateFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short" });

interface DataCache {
  doc_id: string;
  fetched_at: string;
  ecoles: Ecole[];
  classes: Classe[];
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
    if (parsed.doc_id !== docId || !Array.isArray(parsed.ecoles) || !Array.isArray(parsed.classes)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function saveCache(docId: string, ecoles: Ecole[], classes: Classe[]): void {
  try {
    const cache: DataCache = {
      doc_id: docId,
      fetched_at: new Date().toISOString(),
      ecoles,
      classes,
    };
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    /* stockage indisponible : le mode hors ligne ne sera simplement pas disponible */
  }
}

function updateLastFetch(fetchedAt: string | null, state: "ok" | "refreshing" | "error"): void {
  if (state === "refreshing") {
    lastFetch.textContent = "Mise à jour…";
    lastFetch.classList.remove("error");
  } else if (fetchedAt) {
    lastFetch.textContent =
      `Données du ${dateFormat.format(new Date(fetchedAt))}` +
      (state === "error" ? " (échec de mise à jour)" : "");
    lastFetch.classList.toggle("error", state === "error");
  } else {
    lastFetch.textContent = "";
  }
  lastFetch.classList.toggle("hidden", lastFetch.textContent === "");
}

function show(el: HTMLElement): void {
  el.classList.remove("hidden");
  if (el === schoolsView) {
    title.textContent = "Liste des écoles";
  }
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
  [setupView, statusView, schoolsView].forEach(hide);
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
    rep += "<a href=\"tel:" + v + "\">" + v + "</a>";    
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
    const values: (string | null)[] = [
      name,
      ecole.ref_,
      ecole.rne,
      format_tel(ecole.tel),
      nb,
      ecole.dir,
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
      let pe = text(classe.titulaire);
      if (text(classe.complements) != "") {
        pe += "<br><span class=\"pe-complement\">";
        pe += text(classe.complements) + "</span>";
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
    ficheBtn.className = cell_cl + " no-print";
    const ficheBtni = document.createElement("img");
    ficheBtni.title = "Télécharger la fiche école en PDF";
    ficheBtni.src = "src/assets/application-pdf.svg";
    ficheBtni.addEventListener("click", (event) => {
      event.stopPropagation();
      ficheBtni.style.opacity = "0.4";
      void generateFichePdf(ecole, classes)
        /*.catch((error) => {
          showError(schoolsError, `Échec de génération du PDF : ${String(error)}`);
        })*/
        .finally(() => {
          ficheBtni.style.opacity = "";
        });
    });
    ficheBtn.append(ficheBtni);

    section.append(...cells, ficheBtn, panel);
    schoolsList.appendChild(section);
  });
}

function groupByEcole(classes: Classe[]): Map<number, Classe[]> {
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

async function fetchData(): Promise<{ ecoles: Ecole[]; classes: Classe[] }> {
  const [ecoles, classes] = await Promise.all([
    invoke<Ecole[]>("get_ecoles"),
    invoke<Classe[]>("get_all_classes"),
  ]);
  console.log(ecoles);
  return { ecoles, classes };
}

async function loadAll(docId: string): Promise<void> {
  showOnly(statusView);
  statusMessage.textContent = "Chargement des écoles et des classes…";
  hideError(schoolsError);
  try {
    const { ecoles, classes } = await fetchData();
    activeDocId = docId;
    saveCache(docId, ecoles, classes);
    cachedFetchedAt = new Date().toISOString();
    renderSchools(ecoles, groupByEcole(classes));
    updateLastFetch(cachedFetchedAt, "ok");
    showOnly(schoolsView);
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
    const { ecoles, classes } = await fetchData();
    if (activeDocId !== docId) {
      return;
    }
    saveCache(docId, ecoles, classes);
    cachedFetchedAt = new Date().toISOString();
    renderSchools(ecoles, groupByEcole(classes));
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
        renderSchools(cached.ecoles, groupByEcole(cached.classes));
        updateLastFetch(cachedFetchedAt, "ok");
        showOnly(schoolsView);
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

homeBtn.addEventListener("click", () => {
  expandedSchools.clear();
  schoolsList.querySelectorAll(".school.open").forEach((section) => {
    section.classList.remove("open");
    section.querySelector(".school-classes")?.classList.add("hidden");
  });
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

void init();
