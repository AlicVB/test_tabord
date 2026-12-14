interface Ecole {
  id: number;
  nom_court: string | null;
  ref_: string | null;
  rne: string | null;
  tel: string | null;
  nb_classes: string | null;
  dir: string | null;
  tel_dir: string | null;
  infos: string | null;
}

interface Classe {
  id: number;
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

interface Window {
  __TAURI__: {
    core: {
      invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T>;
    };
  };
}

type SortDir = "asc" | "desc";

interface SortSpec {
  key: string;
  dir: SortDir;
}

interface TablePrefs {
  widths: Record<string, number>;
  sort: SortSpec | null;
}

type TableName = "schools" | "classes";

type PrefsMap = Record<TableName, TablePrefs>;

interface ColumnDef<T> {
  key: string;
  label: string;
  raw: (row: T) => string | null;
  html: (row: T) => string;
}

interface TableConfig<T> {
  name: TableName;
  headRow: HTMLElement;
  body: HTMLElement;
  columns: ColumnDef<T>[];
  emptyMessage: string;
  activate?: (row: T) => void;
}

const PREFS_KEY = "tabord.table-prefs.v1";
const MIN_COL_WIDTH = 50;
const collator = new Intl.Collator("fr", { numeric: true, sensitivity: "base" });

const invoke = window.__TAURI__.core.invoke;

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
const schoolsHead = required<HTMLElement>("schools-head");
const schoolsBody = required<HTMLElement>("schools-body");
const schoolsError = required<HTMLElement>("schools-error");
const classesView = required<HTMLElement>("classes-view");
const classesHead = required<HTMLElement>("classes-head");
const title = required<HTMLElement>("title");
const classesBody = required<HTMLElement>("classes-body");
const classesError = required<HTMLElement>("classes-error");
const backBtn = required<HTMLButtonElement>("back-btn");
const homeBtn = required<HTMLButtonElement>("home-btn");
const reloadBtn = required<HTMLButtonElement>("reload-btn");
const settingsBtn = required<HTMLButtonElement>("settings-btn");

function defaultPrefs(): PrefsMap {
  const empty: TablePrefs = { widths: {}, sort: null };
  return { schools: { ...empty, widths: {} }, classes: { ...empty, widths: {} } };
}

function loadPrefs(): PrefsMap {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) {
      return defaultPrefs();
    }
    const parsed = JSON.parse(raw) as Partial<PrefsMap>;
    const fallback: TablePrefs = { widths: {}, sort: null };
    return {
      schools: parsed.schools ?? { ...fallback },
      classes: parsed.classes ?? { ...fallback },
    };
  } catch {
    return defaultPrefs();
  }
}

let prefs: PrefsMap = loadPrefs();

function savePrefs(): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* stockage indisponible : les préférences ne sont simplement pas conservées */
  }
}

function show(el: HTMLElement): void {
  el.classList.remove("hidden");
  // quelques réglages en plus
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
  [setupView, statusView, schoolsView, classesView].forEach(hide);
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

function text(value: string | null): string {
  return value === null || value === "" ? "—" : escapeHtml(value);
}

function schoolLabel(ecole: Ecole): string {
  return `Classes — ${ecole.nom_court || "école " + ecole.id}`;
}

function renderMails(mails: string | null): string {
  if (!mails) {
    return "—";
  }
  const addresses = mails.split(/[,;\s]+/).filter((mail) => mail.includes("@"));
  if (addresses.length === 0) {
    return escapeHtml(mails);
  }
  return addresses
    .map((mail) => `<a href="mailto:${escapeHtml(mail)}">${escapeHtml(mail)}</a>`)
    .join(", ");
}

function setBusy(button: HTMLButtonElement, busy: boolean, label?: string): void {
  button.disabled = busy;
  if (label) {
    button.textContent = label;
  }
}

function sortedValues<T>(config: TableConfig<T>, rows: T[], sort: SortSpec): T[] {
  const column = config.columns.find((col) => col.key === sort.key);
  if (!column) {
    return rows;
  }
  const factor = sort.dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const va = column.raw(a);
    const vb = column.raw(b);
    if (va === null && vb === null) return 0;
    if (va === null) return 1;
    if (vb === null) return -1;
    return factor * collator.compare(va, vb);
  });
}

function startResize(
  event: MouseEvent,
  th: HTMLElement,
  name: TableName,
  key: string,
  onChange: () => void
): void {
  event.preventDefault();
  event.stopPropagation();
  const startX = event.clientX;
  const startWidth = th.getBoundingClientRect().width;

  const onMove = (move: MouseEvent): void => {
    const width = Math.max(MIN_COL_WIDTH, startWidth + move.clientX - startX);
    th.style.width = `${Math.round(width)}px`;
  };

  const onUp = (): void => {
    document.removeEventListener("mousemove", onMove);
    document.removeEventListener("mouseup", onUp);
    prefs[name].widths[key] = Math.round(th.getBoundingClientRect().width);
    savePrefs();
    onChange();
  };

  document.addEventListener("mousemove", onMove);
  document.addEventListener("mouseup", onUp);
}

function buildHeader<T>(config: TableConfig<T>, onChange: () => void): void {
  const tablePrefs = prefs[config.name];
  config.headRow.innerHTML = "";
  config.columns.forEach((column) => {
    const th = document.createElement("th");
    th.dataset.key = column.key;
    const width = tablePrefs.widths[column.key];
    if (width) {
      th.style.width = `${width}px`;
    }
    const label = document.createElement("span");
    label.textContent = column.label;
    th.appendChild(label);
    if (tablePrefs.sort && tablePrefs.sort.key === column.key) {
      th.classList.add("sorted");
      const arrow = document.createElement("span");
      arrow.className = "sort-arrow";
      arrow.textContent = tablePrefs.sort.dir === "asc" ? "▲" : "▼";
      th.appendChild(arrow);
    }
    const handle = document.createElement("span");
    handle.className = "col-resizer";
    handle.title = "Redimensionner la colonne";
    handle.addEventListener("mousedown", (event) => {
      startResize(event, th, config.name, column.key, onChange);
    });
    th.appendChild(handle);
    th.addEventListener("click", (event) => {
      if (event.target === handle) {
        return;
      }
      const current = tablePrefs.sort;
      if (current && current.key === column.key) {
        tablePrefs.sort = { key: column.key, dir: current.dir === "asc" ? "desc" : "asc" };
      } else {
        tablePrefs.sort = { key: column.key, dir: "asc" };
      }
      savePrefs();
      buildHeader(config, onChange);
      onChange();
    });
    config.headRow.appendChild(th);
  });
}

function createTableController<T>(config: TableConfig<T>) {
  let data: T[] = [];

  const renderRows = (): void => {
    const sort = prefs[config.name].sort;
    const rows = sort ? sortedValues(config, data, sort) : data;
    config.body.innerHTML = "";
    if (rows.length === 0) {
      const emptyRow = document.createElement("tr");
      emptyRow.innerHTML = `<td colspan="${config.columns.length}" class="empty">${config.emptyMessage}</td>`;
      config.body.appendChild(emptyRow);
      return;
    }
    rows.forEach((row) => {
      const tr = document.createElement("tr");
      tr.innerHTML = config.columns
        .map((column) => `<td>${column.html(row)}</td>`)
        .join("");
      if (config.activate) {
        tr.tabIndex = 0;
        tr.addEventListener("click", () => config.activate?.(row));
        tr.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            config.activate?.(row);
          }
        });
      }
      config.body.appendChild(tr);
    });
  };

  const render = (): void => {
    buildHeader(config, renderRows);
    renderRows();
  };

  return {
    set(newData: T[]): void {
      data = newData;
      render();
    },
    refresh: render,
  };
}

const schoolsTable = createTableController<Ecole>({
  name: "schools",
  headRow: schoolsHead,
  body: schoolsBody,
  emptyMessage: "Aucune école dans la table T_ecoles.",
  activate: (ecole) => void openClasses(ecole),
  columns: [
    { key: "nom_court", label: "Nom_court", raw: (e) => e.nom_court, html: (e) => text(e.nom_court) },
    { key: "ref_", label: "Ref", raw: (e) => e.ref_, html: (e) => text(e.ref_) },
    { key: "rne", label: "RNE", raw: (e) => e.rne, html: (e) => text(e.rne) },
    { key: "tel", label: "Tel", raw: (e) => e.tel, html: (e) => text(e.tel) },
    { key: "nb_classes", label: "nb_classes", raw: (e) => e.nb_classes, html: (e) => text(e.nb_classes) },
    { key: "dir", label: "Dir", raw: (e) => e.dir, html: (e) => text(e.dir) },
    { key: "tel_dir", label: "Tel_dir", raw: (e) => e.tel_dir, html: (e) => text(e.tel_dir) },
    { key: "infos", label: "Infos", raw: (e) => e.infos, html: (e) => text(e.infos) },
  ],
});

const classesTable = createTableController<Classe>({
  name: "classes",
  headRow: classesHead,
  body: classesBody,
  emptyMessage: "Aucune classe pour cette école.",
  columns: [
    { key: "niveau", label: "Niveau", raw: (c) => c.niveau, html: (c) => text(c.niveau) },
    { key: "titulaire", label: "Titulaire", raw: (c) => c.titulaire, html: (c) => text(c.titulaire) },
    { key: "complements", label: "Compléments", raw: (c) => c.complements, html: (c) => text(c.complements) },
    { key: "infos", label: "Infos", raw: (c) => c.infos, html: (c) => text(c.infos) },
    { key: "mails", label: "Mails", raw: (c) => c.mails, html: (c) => renderMails(c.mails) },
  ],
});

async function loadSchools(): Promise<void> {
  showOnly(statusView);
  statusMessage.textContent = "Chargement des écoles…";
  hideError(schoolsError);
  try {
    const ecoles = await invoke<Ecole[]>("get_ecoles");
    schoolsTable.set(ecoles);
    title.textContent = "Liste des écoles";
    showOnly(schoolsView);
    show(header);
  } catch (error) {
    showOnly(setupView);
    showError(setupError, String(error));
  }
}

async function openClasses(ecole: Ecole): Promise<void> {
  showOnly(statusView);
  statusMessage.textContent = "Chargement des classes…";
  hideError(classesError);
  try {
    const classes = await invoke<Classe[]>("get_classes", { ecoleId: ecole.id });
    title.textContent = schoolLabel(ecole);
    classesTable.set(classes);
    showOnly(classesView);
  } catch (error) {
    showOnly(classesView);
    title.textContent = schoolLabel(ecole);
    classesTable.set([]);
    showError(classesError, String(error));
  }
}

async function init(): Promise<void> {
  try {
    const config = await invoke<GristConfig | null>("get_config");
    if (config && config.doc_id) {
      show(header);
      apiKeyInput.value = config.api_key || "";
      docIdInput.value = config.doc_id;
      await loadSchools();
      return;
    }
  } catch (error) {
    showError(setupError, String(error));
  }
  showOnly(setupView);
  apiKeyInput.focus();
}

setupForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  hideError(setupError);
  setBusy(setupSubmit, true, "Enregistrement…");
  try {
    await invoke<void>("save_config", {
      apiKey: apiKeyInput.value.trim(),
      docId: docIdInput.value.trim(),
    });
    setBusy(setupSubmit, false, "Enregistrer et charger");
    await loadSchools();
  } catch (error) {
    setBusy(setupSubmit, false, "Enregistrer et charger");
    showError(setupError, String(error));
  }
});

backBtn.addEventListener("click", () => {
  showOnly(schoolsView);
});
homeBtn.addEventListener("click", () => {
  showOnly(schoolsView);
});

reloadBtn.addEventListener("click", async () => {
  setBusy(reloadBtn, true, "…");
  await loadSchools();
  setBusy(reloadBtn, false, "Recharger");
});

settingsBtn.addEventListener("click", () => {
  hideError(setupError);
  showOnly(setupView);
  apiKeyInput.focus();
});

void init();
