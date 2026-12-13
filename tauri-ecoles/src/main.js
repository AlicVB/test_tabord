const { invoke } = window.__TAURI__.core;

const header = document.getElementById("app-header");
const setupView = document.getElementById("setup-view");
const setupForm = document.getElementById("setup-form");
const apiKeyInput = document.getElementById("api-key");
const docIdInput = document.getElementById("doc-id");
const setupSubmit = document.getElementById("setup-submit");
const setupError = document.getElementById("setup-error");
const statusView = document.getElementById("status-view");
const statusMessage = document.getElementById("status-message");
const schoolsView = document.getElementById("schools-view");
const schoolsBody = document.getElementById("schools-body");
const schoolsError = document.getElementById("schools-error");
const classesView = document.getElementById("classes-view");
const classesTitle = document.getElementById("classes-title");
const classesBody = document.getElementById("classes-body");
const classesError = document.getElementById("classes-error");
const backBtn = document.getElementById("back-btn");
const reloadBtn = document.getElementById("reload-btn");
const settingsBtn = document.getElementById("settings-btn");

let currentSchool = null;

function show(el) {
  el.classList.remove("hidden");
}

function hide(el) {
  el.classList.add("hidden");
}

function showError(el, message) {
  el.textContent = message;
  show(el);
}

function hideError(el) {
  el.textContent = "";
  hide(el);
}

function showOnly(view) {
  [setupView, statusView, schoolsView, classesView].forEach(hide);
  if (view) {
    show(view);
  }
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function text(value) {
  return value === null || value === undefined || value === "" ? "—" : escapeHtml(value);
}

function setBusy(button, busy, label) {
  button.disabled = busy;
  if (label) {
    button.textContent = label;
  }
}

async function loadSchools() {
  showOnly(statusView);
  statusMessage.textContent = "Chargement des écoles…";
  hideError(schoolsError);
  try {
    const ecoles = await invoke("get_ecoles");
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
          openClasses(ecole);
        }
      });
      schoolsBody.appendChild(row);
    });
    showOnly(schoolsView);
    show(header);
    if (ecoles.length === 0) {
      schoolsBody.innerHTML =
        '<tr><td colspan="8" class="empty">Aucune école dans la table T_ecoles.</td></tr>';
    }
  } catch (error) {
    showOnly(setupView);
    showError(setupError, String(error));
  }
}

async function openClasses(ecole) {
  currentSchool = ecole;
  showOnly(statusView);
  statusMessage.textContent = "Chargement des classes…";
  hideError(classesError);
  try {
    const classes = await invoke("get_classes", { ecoleId: ecole.id });
    classesTitle.textContent = `Classes — ${ecole.nom_court || "école " + ecole.id}`;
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
    classesTitle.textContent = `Classes — ${ecole.nom_court || "école " + ecole.id}`;
    classesBody.innerHTML = "";
    showError(classesError, String(error));
  }
}

function renderMails(mails) {
  if (!mails) {
    return "—";
  }
  const addresses = mails.split(/[,;\s]+/).filter((mail) => mail.includes("@"));
  if (addresses.length === 0) {
    return escapeHtml(mails);
  }
  return addresses
    .map(
      (mail) =>
        `<a href="mailto:${escapeHtml(mail)}">${escapeHtml(mail)}</a>`
    )
    .join(", ");
}

async function init() {
  try {
    const config = await invoke("get_config");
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
    await invoke("save_config", {
      apiKey: apiKeyInput.value.trim(),
      docId: docIdInput.value.trim(),
    });
    setupSubmit.textContent = "Enregistrer et charger";
    setupSubmit.disabled = false;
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
  reloadBtn.disabled = false;
  reloadBtn.textContent = "Recharger";
});

settingsBtn.addEventListener("click", () => {
  hideError(setupError);
  showOnly(setupView);
  apiKeyInput.focus();
});
