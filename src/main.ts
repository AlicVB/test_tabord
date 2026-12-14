import { invoke } from "@tauri-apps/api/core";
import {
  TabulatorFull as Tabulator,
  type CellComponent,
  type ColumnDefinition,
  type Options,
} from "tabulator-tables";
import "tabulator-tables/dist/css/tabulator.min.css";
import "./style.css";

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

const collator = new Intl.Collator("fr", { numeric: true, sensitivity: "base" });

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
const schoolsEl = required<HTMLDivElement>("schools-table");
const schoolsError = required<HTMLElement>("schools-error");
const classesView = required<HTMLElement>("classes-view");
const classesEl = required<HTMLDivElement>("classes-table");
const title = required<HTMLElement>("title");
const classesError = required<HTMLElement>("classes-error");
const backBtn = required<HTMLButtonElement>("back-btn");
const homeBtn = required<HTMLButtonElement>("home-btn");
const reloadBtn = required<HTMLButtonElement>("reload-btn");
const settingsBtn = required<HTMLButtonElement>("settings-btn");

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
    .replace(/\r\n|\r|\n/g, " ");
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

function frSorter(a: unknown, b: unknown): number {
  const va = a === null || a === undefined ? "" : String(a);
  const vb = b === null || b === undefined ? "" : String(b);
  if (va === "" && vb === "") return 0;
  if (va === "") return 1;
  if (vb === "") return -1;
  return collator.compare(va, vb);
}

function plainCell(cell: CellComponent): string {
  return text(cell.getValue() as string | null);
}

function mailsCell(cell: CellComponent): string {
  return renderMails(cell.getValue() as string | null);
}

function tableOptions(id: string, columns: ColumnDefinition[], placeholder: string): Options {
  return {
    index: "id",
    layout: "fitDataStretch",
    height: "100%",
    placeholder,
    persistence: { sort: true, columns: true },
    persistenceID: id,
    persistenceMode: "local",
    selectableRange: true,
    selectableRangeColumns: true,
    selectableRangeRows: true,
    rowHeader: {
      formatter: "rownum",
      hozAlign: "center",
      headerSort: false,
      resizable: false,
      frozen: true,
      width: 46,
      minWidth: 34,
    },
    columns,
  };
}

const schoolColumns: ColumnDefinition[] = [
  { title: "Nom_court", field: "nom_court", formatter: plainCell, sorter: frSorter },
  { title: "Ref", field: "ref_", formatter: plainCell, sorter: frSorter },
  { title: "RNE", field: "rne", formatter: plainCell, sorter: frSorter },
  { title: "Tel", field: "tel", formatter: plainCell, sorter: frSorter },
  {
    title: "nb_classes",
    field: "nb_classes",
    formatter: plainCell,
    sorter: frSorter,
    hozAlign: "right",
    headerHozAlign: "right",
  },
  { title: "Dir", field: "dir", formatter: plainCell, sorter: frSorter },
  { title: "Tel_dir", field: "tel_dir", formatter: plainCell, sorter: frSorter },
  { title: "Infos", field: "infos", formatter: plainCell, sorter: frSorter },
];

const classColumns: ColumnDefinition[] = [
  { title: "Niveau", field: "niveau", formatter: plainCell, sorter: frSorter },
  { title: "Titulaire", field: "titulaire", formatter: plainCell, sorter: frSorter },
  { title: "Compléments", field: "complements", formatter: plainCell, sorter: frSorter },
  { title: "Mails", field: "mails", formatter: mailsCell, sorter: frSorter },
  { title: "Infos", field: "infos", formatter: plainCell, sorter: frSorter },
];

let schoolsTable: Tabulator | null = null;
let classesTable: Tabulator | null = null;

function ensureSchoolsTable(): Tabulator {
  if (!schoolsTable) {
    schoolsTable = new Tabulator(
      schoolsEl,
      tableOptions("schools", schoolColumns, "Aucune école dans la table T_ecoles.")
    );
    schoolsTable.on("rowDblClick", (_event, row) => {
      void openClasses(row.getData() as Ecole);
    });
  }
  return schoolsTable;
}

function ensureClassesTable(): Tabulator {
  if (!classesTable) {
    classesTable = new Tabulator(
      classesEl,
      tableOptions("classes", classColumns, "Aucune classe pour cette école.")
    );
  }
  return classesTable;
}

async function loadSchools(): Promise<void> {
  showOnly(statusView);
  statusMessage.textContent = "Chargement des écoles…";
  hideError(schoolsError);
  try {
    const ecoles = await invoke<Ecole[]>("get_ecoles");
    showOnly(schoolsView);
    show(header);
    const table = ensureSchoolsTable();
    await table.setData(ecoles);
    table.redraw(true);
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
    showOnly(classesView);
    const table = ensureClassesTable();
    await table.setData(classes);
    table.redraw(true);
  } catch (error) {
    showOnly(classesView);
    title.textContent = schoolLabel(ecole);
    classesTable?.setData([]);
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
