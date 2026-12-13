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
const schoolsBody = required<HTMLElement>("schools-body");
const schoolsError = required<HTMLElement>("schools-error");
const classesView = required<HTMLElement>("classes-view");
const classesTitle = required<HTMLElement>("classes-title");
const classesBody = required<HTMLElement>("classes-body");
const classesError = required<HTMLElement>("classes-error");
const backBtn = required<HTMLButtonElement>("back-btn");
const reloadBtn = required<HTMLButtonElement>("reload-btn");
const settingsBtn = required<HTMLButtonElement>("settings-btn");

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
    .replace(/"/g, "&quot;");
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

async function loadSchools(): Promise<void> {
  showOnly(statusView);
  statusMessage.textContent = "Chargement des écoles…";
  hideError(schoolsError);
  try {
    const ecoles = await invoke<Ecole[]>("get_ecoles");
    schoolsBody.innerHTML = "";
    ecoles.forEach((ecole) => {
      const row = document.createElement("tr");
      row.tabIndex = 0;
      row.innerHTML = [
        text(ecole.nom_court),
        text(ecole.ref_),
        text(ecole.rne),
        text(ecole.tel),
        text(ecole.nb_classes),
        text(ecole.dir),
        text(ecole.tel_dir),
        text(ecole.infos),
      ]
        .map((value) => `<td>${value}</td>`)
        .join("");
      row.addEventListener("click", () => openClasses(ecole));
      row.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          void openClasses(ecole);
        }
      });
      schoolsBody.appendChild(row);
    });
    if (ecoles.length === 0) {
      schoolsBody.innerHTML =
        '<tr><td colspan="8" class="empty">Aucune école dans la table T_ecoles.</td></tr>';
    }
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
    classesTitle.textContent = schoolLabel(ecole);
    classesBody.innerHTML = "";
    if (classes.length === 0) {
      classesBody.innerHTML =
        '<tr><td colspan="5" class="empty">Aucune classe pour cette école.</td></tr>';
    }
    classes.forEach((classe) => {
      const row = document.createElement("tr");
      row.innerHTML = [
        text(classe.niveau),
        text(classe.titulaire),
        text(classe.complements),
        text(classe.infos),
        renderMails(classe.mails),
      ]
        .map((value) => `<td>${value}</td>`)
        .join("");
      classesBody.appendChild(row);
    });
    showOnly(classesView);
  } catch (error) {
    showOnly(classesView);
    classesTitle.textContent = schoolLabel(ecole);
    classesBody.innerHTML = "";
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
