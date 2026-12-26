import { invoke } from "@tauri-apps/api/core";
import { openPath } from "@tauri-apps/plugin-opener";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";

interface Ecole {
  id: number;
  nom_court: string | null;
  nom_complet: string | null;
  ref_: string | null;
  rne: string | null;
  tel: string | null;
  nb_classes: string | null;
  dir: string | null;
  tel_dir: string | null;
  jours_decharge: string | null;
  infos: string | null;
  commune: string | null;
  adresse: string | null;
  college: string | null;
  site_web: string | null;
  decharge: string | null;
  adjoint: string | null;
  ref_peac: string | null;
  ref_num: string | null;
  mairie: string | null;
  maire: string | null;
  resp_scolaire: string | null;
  tel_mairie: string | null;
  mail_mairie: string | null;
  atsem: string | null;
  horaires_matin: string | null;
  horaire_am: string | null;
  recreations: string | null;
}

interface Classe {
  id: number;
  ecole: number | null;
  effectif: number | null;
  effectif_par_niveau: string | null;
  niveau: string | null;
  titulaire: string | null;
  complements: string | null;
  infos: string | null;
  mails: string | null;
}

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
function format_mail(value: string | null): string {
  if (typeof value === 'undefined' || value === null || value === "" || value === "?") return "";
  let v = text(value).toLowerCase();
  return "<a href=\"mailto:" + v + "\">" + v + "</a>";
}

function setBusy(button: HTMLButtonElement, busy: boolean, label?: string): void {
  button.disabled = busy;
  if (label) {
    button.textContent = label;
  }
}

function renderSchools(ecoles: Ecole[], classesByEcole: Map<number, Classe[]>): void {
  schoolsList.innerHTML = "";
  if (ecoles.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-list";
    empty.textContent = "Aucune école dans la table T_ecoles.";
    schoolsList.appendChild(empty);
    return;
  }
  ecoles.forEach((ecole) => {
    const classes = classesByEcole.get(ecole.id) ?? [];

    const section = document.createElement("div");
    section.className = "school";

    const name =
      ecole.nom_court === null || ecole.nom_court === "" ? `École ${ecole.id}` : ecole.nom_court;
    const nb =
      ecole.nb_classes === null || ecole.nb_classes === "" ? String(classes.length) : ecole.nb_classes;
    const commune =
      ecole.commune === null ? "--" : ecole.commune.toUpperCase().substring(0,2);
    const values: (string | null)[] = [
      commune,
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
      if (eff != "") eff = " (" + eff + ")";
      t += "<td>" + text(classe.effectif) + eff + "<td>";
      t += "<td>" + text(classe.titulaire) + "<td>";
      t += "<td>" + text(classe.complements) + "<td>";
      t += "<td>" + text(classe.infos) + "<td>";
      t += "<td>" + "mails" + "<td></tr>";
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

    const cells = values.map((value) => {
      const cell = document.createElement("div");
      cell.className = "school-cell";
      cell.innerHTML = value === null ? "" : value;
      cell.addEventListener("click", toggle);
      return cell;
    });
    cells[0].tabIndex = 0;
    cells[0].addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggle();
      }
    });

    const ficheBtn = document.createElement("div");
    ficheBtn.className = "school-cell no-print";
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

    section.append(...cells, ficheBtn, panel);
    schoolsList.appendChild(section);
  });
}

function detailRow(label: string, value: string): string {
  if (!value) return "";
  return `<div class="detail-row"><span class="detail-label">${label}</span><span class="detail-value">${value}</span></div>`;
}

function detailSection(title: string, rows: string, cardClass = ""): string {
  if (!rows) return "";
  return `<div class="detail-section ${cardClass}"><h3>${title}</h3>${rows}</div>`;
}

function buildFicheHtml(ecole: Ecole, classes: Classe[]): string {
  const nom = (ecole.commune || "") + " - " + (ecole.nom_complet || ecole.nom_court || `École ${ecole.id}`);
  const today = new Date().toLocaleDateString("fr-FR");

  const pills = [
    ecole.tel ? `<span class="pill pill-tel"><b>${format_tel(ecole.tel)}</b></span>` : "",
    "<div>",
    ecole.rne ? `<span class="pill">RNE <b>${text(ecole.rne)}</b></span>` : "",    
    `<span class="pill">Classes <b>${text(ecole.nb_classes) || classes.length}</b></span>`,
    "</div>"
    //`<span class="pill">Mis à jour le <b>${today}</b></span>`,
  ].filter(Boolean).join("");

  const coords = [
    detailRow("Mail", format_mail("ce." + ecole.rne + "@ac-lyon.fr")),
    detailRow("Adresse", text(ecole.adresse)),
    detailRow("Collège", text(ecole.college)),
    detailRow("Site web", text(ecole.site_web)),
  ].join("");

  const dirNom = ecole.dir
    ? text(ecole.dir) + (ecole.jours_decharge
        ? ` (${text(ecole.jours_decharge).replace(/,\s*/g, "-")})`
        : "")
    : "";
  const direction = [
    detailRow("Nom", dirNom),
    detailRow("Tél", format_tel(ecole.tel_dir)),
    detailRow("Adjoint(e)", text(ecole.adjoint)),
    detailRow("Réf. EAC / Num", text(ecole.ref_peac) + " / " + text(ecole.ref_num)),
  ].join("");

  const mairie = [
    detailRow("Maire", text(ecole.maire)),
    detailRow("Resp. scolaire", text(ecole.resp_scolaire)),
    detailRow("Tél / mail", format_tel(ecole.tel_mairie) + " / " + format_mail(ecole.mail_mairie)),
    detailRow("ATSEM", text(ecole.atsem)),
  ].join("");

  const horaires = [
    detailRow("Matin", text(ecole.horaires_matin)),
    detailRow("Après-midi", text(ecole.horaire_am)),
    detailRow("Récréations", text(ecole.recreations)),
  ].join("");

  let classesRows = "";
  classes.forEach((classe) => {
    const eff = text(classe.effectif);
    const effParNiv = text(classe.effectif_par_niveau);
    const effectif = effParNiv ? `${eff} (${effParNiv})` : eff;
    let pe = text(classe.titulaire) + (classe.complements ? "<br><i>" + text(classe.complements) + "</i>" : "");
    classesRows += `<tr>
      <td>${text(classe.niveau)}</td>
      <td>${effectif}</td>
      <td>${pe}</td>
      <td>${text(classe.infos)}</td>
    </tr>`;
  });

  const classesTable = classes.length > 0 ? `
    <div class="detail-section fiche-classes">
      <table class="fiche-classes-table">
        <thead><tr><th>Niveau</th><th>Effectif</th><th>Titulaire</th><th>Infos</th></tr></thead>
        <tbody>${classesRows}</tbody>
      </table>
    </div>` : "";

  return `
    <div class="fiche-a4">
      <header>
        <div class="fiche-header">
          <h1>${text(nom)}</h1>
          <div class="pills">${pills}</div>
        </div>
        <div class="fiche-date">Mise à jour<br>${today}</div>
      </header>
      <div class="fiche-columns">
        ${detailSection("École", coords, "card-ecole")}
        ${detailSection("Horaires", horaires, "card-horaires")}
        ${detailSection("Direction", direction, "card-direction")}
        ${detailSection("Mairie", mairie, "card-mairie")}
      </div>
      ${classesTable}
    </div>`;
}

async function generateFichePdf(ecole: Ecole, classes: Classe[]): Promise<void> {
  hideError(schoolsError);
  const container = document.createElement("div");
  container.style.position = "absolute";
  container.style.left = "-10000px";
  container.style.top = "0";
  container.innerHTML = buildFicheHtml(ecole, classes);
  document.body.appendChild(container);
  try {
    const ficheEl = container.querySelector<HTMLElement>(".fiche-a4");
    if (!ficheEl) {
      throw new Error("Fiche introuvable dans le document");
    }
    const ficheRect = ficheEl.getBoundingClientRect();
    const links: { x: number; y: number; w: number; h: number; url: string }[] = [];
    container.querySelectorAll<HTMLAnchorElement>("a[href]").forEach((anchor) => {
      const href = anchor.getAttribute("href");
      if (!href) {
        return;
      }
      Array.from(anchor.getClientRects()).forEach((r) => {
        links.push({
          x: r.left - ficheRect.left,
          y: r.top - ficheRect.top,
          w: r.width,
          h: r.height,
          url: href,
        });
      });
    });
    const canvas = await html2canvas(ficheEl, { scale: 3, backgroundColor: "#ffffff" });
    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageWidth = 210;
    const pageHeight = 297;
    const imgWidth = pageWidth;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;
    const imgData = canvas.toDataURL("image/jpeg", 0.95);
    let heightLeft = imgHeight;
    let position = 0;
    pdf.addImage(imgData, "JPEG", 0, position, imgWidth, imgHeight);
    heightLeft -= pageHeight;
    while (heightLeft > 0) {
      position = heightLeft - imgHeight;
      pdf.addPage();
      pdf.addImage(imgData, "JPEG", 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;
    }
    const mmPerPx = imgWidth / ficheRect.width;
    links.forEach((link) => {
      const x = link.x * mmPerPx;
      const y = link.y * mmPerPx;
      const pageIndex = Math.floor(y / pageHeight);
      if (pageIndex > 0) {
        pdf.setPage(pageIndex + 1);
      }
      pdf.link(x, y - pageIndex * pageHeight, link.w * mmPerPx, link.h * mmPerPx, {
        url: link.url,
      });
    });
    const bytes = new Uint8Array(pdf.output("arraybuffer"));
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    const path = await invoke<string>("write_temp_pdf", {
      fileName: `fiche-ecole-${ecole.id}.pdf`,
      dataBase64: btoa(binary),
    });
    await openPath(path);
  } finally {
    container.remove();
  }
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

void init();
