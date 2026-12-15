import { invoke } from "@tauri-apps/api/core";
import { createTableController, type ColumnDef } from "./tables";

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
  ecole: number | null;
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
const schoolsList = required<HTMLElement>("schools-list");
const schoolsError = required<HTMLElement>("schools-error");
const title = required<HTMLElement>("title");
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

function text(value: string | null): string {
  return value === null || value === "" ? "—" : escapeHtml(value);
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

const classColumns: ColumnDef<Classe>[] = [
  { key: "niveau", label: "Niveau", raw: (c) => c.niveau, html: (c) => text(c.niveau) },
  { key: "titulaire", label: "Titulaire", raw: (c) => c.titulaire, html: (c) => text(c.titulaire) },
  { key: "complements", label: "Compléments", raw: (c) => c.complements, html: (c) => text(c.complements) },
  { key: "infos", label: "Infos", raw: (c) => c.infos, html: (c) => text(c.infos) },
  { key: "mails", label: "Mails", raw: (c) => c.mails, html: (c) => renderMails(c.mails) },
];

function sortedSchools(ecoles: Ecole[]): Ecole[] {
  return [...ecoles].sort((a, b) => {
    const va = a.nom_court ?? "";
    const vb = b.nom_court ?? "";
    if (va === "" && vb === "") return 0;
    if (va === "") return 1;
    if (vb === "") return -1;
    return collator.compare(va, vb);
  });
}

function schoolRowHtml(ecole: Ecole, classCount: number): string {
  const fields: string[] = [];
  const addField = (label: string, value: string | null): void => {
    if (value !== null && value !== "") {
      fields.push(`<span class="field"><span class="field-label">${label}</span>${escapeHtml(value)}</span>`);
    }
  };
  addField("Ref", ecole.ref_);
  addField("RNE", ecole.rne);
  addField("Tel", ecole.tel);
  addField("Dir", ecole.dir);
  addField("Tel_dir", ecole.tel_dir);

  const name = ecole.nom_court === null || ecole.nom_court === "" ? `École ${ecole.id}` : escapeHtml(ecole.nom_court);
  const nb = ecole.nb_classes === null || ecole.nb_classes === "" ? String(classCount) : escapeHtml(ecole.nb_classes);
  const infos =
    ecole.infos === null || ecole.infos === ""
      ? ""
      : `<div class="school-infos">${escapeHtml(ecole.infos)}</div>`;

  return `
    <span class="chevron">▸</span>
    <div class="school-main">
      <div class="school-title">${name}<span class="pill">${nb} classe${nb === "1" ? "" : "s"}</span></div>
      <div class="school-fields">${fields.join("")}</div>
      ${infos}
    </div>
  `;
}

function renderSchools(ecoles: Ecole[], classesByEcole: Map<number, Classe[]>): void {
  schoolsList.innerHTML = "";
  const sorted = sortedSchools(ecoles);
  if (sorted.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-list";
    empty.textContent = "Aucune école dans la table T_ecoles.";
    schoolsList.appendChild(empty);
    return;
  }
  sorted.forEach((ecole) => {
    const classes = classesByEcole.get(ecole.id) ?? [];

    const section = document.createElement("section");
    section.className = "school";

    const row = document.createElement("div");
    row.className = "school-row";
    row.tabIndex = 0;
    row.innerHTML = schoolRowHtml(ecole, classes.length);

    const panel = document.createElement("div");
    panel.className = "school-classes hidden";
    const table = document.createElement("table");
    table.className = "data-table";
    table.innerHTML = "<thead><tr></tr></thead><tbody></tbody>";
    panel.appendChild(table);

    const headRow = table.querySelector("tr");
    const body = table.querySelector("tbody");
    if (!headRow || !body) {
      throw new Error("Table de classes mal initialisée");
    }
    createTableController<Classe>({
      name: `classes-${ecole.id}`,
      headRow,
      body,
      emptyMessage: "Aucune classe pour cette école.",
      columns: classColumns,
    }).set(classes);

    const toggle = (): void => {
      const open = section.classList.toggle("open");
      panel.classList.toggle("hidden", !open);
    };
    row.addEventListener("click", toggle);
    row.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggle();
      }
    });

    section.appendChild(row);
    section.appendChild(panel);
    schoolsList.appendChild(section);
  });
}

async function loadAll(): Promise<void> {
  showOnly(statusView);
  statusMessage.textContent = "Chargement des écoles et des classes…";
  hideError(schoolsError);
  try {
    const [ecoles, classes] = await Promise.all([
      invoke<Ecole[]>("get_ecoles"),
      invoke<Classe[]>("get_all_classes"),
    ]);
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
    renderSchools(ecoles, classesByEcole);
    showOnly(schoolsView);
    show(header);
  } catch (error) {
    showOnly(setupView);
    showError(setupError, String(error));
  }
}

async function init(): Promise<void> {
  try {
    const config = await invoke<GristConfig | null>("get_config");
    if (config && config.doc_id) {
      show(header);
      apiKeyInput.value = config.api_key || "";
      docIdInput.value = config.doc_id;
      await loadAll();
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
    await loadAll();
  } catch (error) {
    setBusy(setupSubmit, false, "Enregistrer et charger");
    showError(setupError, String(error));
  }
});

homeBtn.addEventListener("click", () => {
  schoolsList.querySelectorAll(".school.open").forEach((section) => {
    section.classList.remove("open");
    section.querySelector(".school-classes")?.classList.add("hidden");
  });
});

reloadBtn.addEventListener("click", () => {
  void loadAll();
});

settingsBtn.addEventListener("click", () => {
  hideError(setupError);
  showOnly(setupView);
  apiKeyInput.focus();
});

void init();
