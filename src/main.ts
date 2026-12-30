/**
 * Point d'entrée : câblage général de l'application.
 * - chargement des données Grist (au démarrage : cache local puis rafraîchissement en tâche de fond)
 * - bascule entre les vues Écoles / Enseignants
 * - gestionnaires globaux : liens mail/tel, fiches PE, menu de téléchargement, Échap
 */

import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { generateAllFichesPdf } from "./fichePdf";
import type { Classe, Ecole, Pe } from "./ficheDoc";
import { openAllEcolesCsv, openAllPeCsv } from "./exports";
import { openPeSearch } from "./peSearch";
import { hideError, required, showError, show, showOnly, setBusy } from "./dom";
import { loadCache, saveCache } from "./cache";
import { allPe, indexPe, peFromId } from "./peIndex";
import { renderPe } from "./peTable";
import { renderSchools, clearExpandedSchools, groupByEcole } from "./schools";
import { hidePeModal, showPeModal } from "./peModal";
import { onDataChanged } from "./appState";

interface GristConfig {
  api_key: string;
  doc_id: string;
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
const schoolsError = required<HTMLElement>("schools-error");
const peView = required<HTMLElement>("pe-view");
const titleEcole = required<HTMLElement>("title-ecole");
const titlePe = required<HTMLElement>("title-pe");
const lastFetch = required<HTMLElement>("last-fetch");
const reloadBtn = required<HTMLButtonElement>("reload-btn");
const settingsBtn = required<HTMLButtonElement>("settings-btn");
const downloadBtn = required<HTMLImageElement>("download-btn");
const downloadMenu = required<HTMLElement>("download-menu");
const pdfAllBtn = required<HTMLElement>("pdf-all-btn");
const peAllBtn = required<HTMLElement>("pe-all-btn");
const ecoleAllBtn = required<HTMLElement>("ecole-all-btn");
const peSearchBtn = required<HTMLImageElement>("pe-search-btn");

const MAIN_VIEWS = [setupView, statusView, schoolsView, peView];
const dateFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short" });

// Après toute écriture Grist réussie (édition/ajout/suppression),
// rafraîchissement en tâche de fond : l'interface et le cache sont mis à jour
// en conservant les écoles dépliées.
onDataChanged(() => {
  if (activeDocId) {
    void refreshInBackground(activeDocId);
  }
});

type Mode = "ecoles" | "enseignants";
let currentMode: Mode = "ecoles";

let currentEcoles: Ecole[] = [];
let currentClassesByEcole = new Map<number, Classe[]>();

/** Document Grist actuellement affiché (évite les rafraîchissements croisés). */
let activeDocId: string | null = null;
/** Horodatage ISO de la dernière récupération réussie (cache ou réseau). */
let lastFetchedAt: string | null = null;
let refreshing = false;

/** Affiche la date de dernière récupération à côté du bouton recharger. */
function updateLastFetch(fetchedAt: string | null, state: "ok" | "refreshing" | "error"): void {
  lastFetch.textContent = fetchedAt
    ? `Données du ${dateFormat.format(new Date(fetchedAt))}`
    : "";
  lastFetch.classList.toggle("error", fetchedAt !== null && state === "error");
  lastFetch.classList.toggle("hidden", lastFetch.textContent === "");
}

function applyMode(): void {
  titleEcole.classList.toggle("active", currentMode === "ecoles");
  titlePe.classList.toggle("active", currentMode === "enseignants");
  if (currentMode === "ecoles") {
    showOnly(schoolsView, MAIN_VIEWS);
  } else {
    renderPe();
    showOnly(peView, MAIN_VIEWS);
  }
}

function setMode(mode: Mode): void {
  currentMode = mode;
  applyMode();
}

titleEcole.addEventListener("click", () => setMode("ecoles"));
titlePe.addEventListener("click", () => setMode("enseignants"));

/** Récupère écoles, classes et enseignants auprès du backend (Grist). */
async function fetchData(): Promise<{ ecoles: Ecole[]; classes: Classe[]; pe: Pe[] }> {
  const [ecoles, classes, pe] = await Promise.all([
    invoke<Ecole[]>("get_ecoles"),
    invoke<Classe[]>("get_all_classes"),
    invoke<Pe[]>("get_pe"),
  ]);
  return { ecoles, classes, pe };
}

/** Mets à jour les données affichées et le cache local. */
function applyData(docId: string, data: { ecoles: Ecole[]; classes: Classe[]; pe: Pe[] }): void {
  currentEcoles = data.ecoles;
  currentClassesByEcole = groupByEcole(data.classes);
  saveCache(docId, data.ecoles, data.classes, data.pe);
  lastFetchedAt = new Date().toISOString();
  indexPe(data.pe);
  renderSchools(data.ecoles, currentClassesByEcole);
  applyMode();
  updateLastFetch(lastFetchedAt, "ok");
}

/** Premier chargement complet, avec écran d'attente. */
async function loadAll(docId: string): Promise<void> {
  showOnly(statusView, MAIN_VIEWS);
  statusMessage.textContent = "Chargement des écoles, des classes et des enseignants…";
  hideError(schoolsError);
  try {
    const data = await fetchData();
    activeDocId = docId;
    applyData(docId, data);
    show(header);
  } catch (error) {
    showOnly(setupView, MAIN_VIEWS);
    showError(setupError, String(error));
  }
}

/**
 * Rafraîchissement silencieux (démarrage hors ligne ou bouton recharger
 * sur la vue écoles) : récupère de nouvelles données puis met à jour
 * l'interface en conservant les écoles dépliées.
 */
async function refreshInBackground(docId: string): Promise<void> {
  if (refreshing) {
    return;
  }
  refreshing = true;
  reloadBtn.classList.add("busy");
  updateLastFetch(lastFetchedAt, "refreshing");
  try {
    const data = await fetchData();
    if (activeDocId !== docId) {
      return;
    }
    applyData(docId, data);
  } catch {
    updateLastFetch(lastFetchedAt, "error");
  } finally {
    refreshing = false;
    reloadBtn.classList.remove("busy");
  }
}

/**
 * Démarrage : si une configuration existe, affiche d'abord le cache local
 * (données de la dernière récupération) puis rafraîchit en tâche de fond ;
 * sinon, affiche l'écran de configuration.
 */
async function init(): Promise<void> {
  try {
    const config = await invoke<GristConfig | null>("get_config");
    if (config && config.doc_id) {
      show(header);
      apiKeyInput.value = config.api_key || "";
      docIdInput.value = config.doc_id;
      activeDocId = config.doc_id;
      const cached = loadCache(config.doc_id);
      if (cached) {
        lastFetchedAt = cached.fetched_at;
        currentEcoles = cached.ecoles;
        currentClassesByEcole = groupByEcole(cached.classes);
        indexPe(cached.pe);
        renderSchools(cached.ecoles, currentClassesByEcole);
        applyMode();
        updateLastFetch(lastFetchedAt, "ok");
        void refreshInBackground(config.doc_id);
        return;
      }
      await loadAll(config.doc_id);
      return;
    }
  } catch (error) {
    showError(setupError, String(error));
  }
  showOnly(setupView, MAIN_VIEWS);
  apiKeyInput.focus();
}

/* --- Enregistrement de la configuration --- */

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
    clearExpandedSchools();
    activeDocId = docId;
    await loadAll(docId);
  } catch (error) {
    setBusy(setupSubmit, false, "Enregistrer et charger");
    showError(setupError, String(error));
  }
});

/* --- Boutons du header --- */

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
  showOnly(setupView, MAIN_VIEWS);
  apiKeyInput.focus();
});

/* --- Menu déroulant des téléchargements --- */

function hideDownloadMenu(): void {
  downloadMenu.classList.add("hidden");
}

downloadBtn.addEventListener("click", (event) => {
  event.stopPropagation();
  downloadMenu.classList.toggle("hidden");
});

downloadMenu.addEventListener("click", hideDownloadMenu);

document.addEventListener("click", (event) => {
  if (!downloadMenu.classList.contains("hidden") && !downloadMenu.contains(event.target as Node)) {
    hideDownloadMenu();
  }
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
  if (allPe().length === 0) {
    return;
  }
  hideError(schoolsError);
  peAllBtn.style.opacity = "0.4";
  void openAllPeCsv(allPe())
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
  if (allPe().length === 0) {
    return;
  }
  openPeSearch(allPe(), showPeModal);
});

/* --- Gestionnaires globaux --- */

// Liens mail/tel : la webview ne sait pas les ouvrir elle-même
// (« The URL can't be shown ») → délégation au système (capture, avant tout le monde).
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

// Liens vers une fiche enseignant (a.pe-link) : ouverture de la fiche modale.
document.addEventListener(
  "click",
  (event) => {
    const link = (event.target as HTMLElement).closest("a.pe-link");
    if (!link) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const pe = peFromId(Number(link.getAttribute("data-pe-id")));
    if (pe) {
      showPeModal(pe);
    }
  },
  true,
);

// Échap referme la fiche modale et le menu de téléchargement.
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    hidePeModal();
    hideDownloadMenu();
  }
});

void init();
