const GRIST_BASE = "https://grist.numerique.gouv.fr/o/docs";
const GRIST_DOC_ID = "qJAXFtCfZfUw";
const TABLE_ID = "T_ecoles";
const COLUMN = "Nom_court";
const COOKIE_NAME = "grist_api_key";
const COOKIE_DAYS = 30;

const keySection = document.getElementById("key-section");
const keyForm = document.getElementById("key-form");
const apiKeyInput = document.getElementById("api-key");
const keyError = document.getElementById("key-error");
const keySubmit = document.getElementById("key-submit");
const statusSection = document.getElementById("status-section");
const statusMessage = document.getElementById("status-message");
const resetKeyBtn = document.getElementById("reset-key");
const schoolsSection = document.getElementById("schools-section");
const schoolsGrid = document.getElementById("schools-grid");

function setCookie(name, value, days) {
  const expires = new Date(Date.now() + days * 86400000).toUTCString();
  document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax`;
}

function getCookie(name) {
  const match = document.cookie.match(new RegExp("(?:^|;\\s*)" + name + "=([^;]*)"));
  return match ? decodeURIComponent(match[1]) : null;
}

function deleteCookie(name) {
  document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
}

function show(element) {
  element.classList.remove("hidden");
}

function hide(element) {
  element.classList.add("hidden");
}

async function fetchSchools(apiKey) {
  const url = `${GRIST_BASE}/api/docs/${GRIST_DOC_ID}/tables/${TABLE_ID}/records`;
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${apiKey}` }
  });
  if (response.status === 401) {
    throw new Error("Clé API invalide ou non autorisée.");
  }
  if (!response.ok) {
    throw new Error(`Erreur GRIST ${response.status} lors de la récupération des écoles.`);
  }
  const payload = await response.json();
  const names = payload.records
    .map((record) => record.fields && record.fields[COLUMN])
    .filter((name) => typeof name === "string" && name.trim() !== "");
  return [...new Set(names)].sort((a, b) => a.localeCompare(b, "fr"));
}

function renderSchools(names) {
  schoolsGrid.innerHTML = "";
  names.forEach((name) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    schoolsGrid.appendChild(button);
  });
}

async function loadSchools(apiKey) {
  hide(keySection);
  show(statusSection);
  hide(schoolsSection);
  statusMessage.textContent = "Chargement des écoles…";
  try {
    const names = await fetchSchools(apiKey);
    hide(statusSection);
    show(schoolsSection);
    renderSchools(names);
  } catch (error) {
    statusMessage.textContent = `Échec du chargement : ${error.message}`;
  }
}

keyForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const apiKey = apiKeyInput.value.trim();
  if (!apiKey) {
    keyError.textContent = "Veuillez saisir une clé API.";
    show(keyError);
    return;
  }
  keySubmit.disabled = true;
  keyError.classList.add("hidden");
  try {
    await fetchSchools(apiKey);
  } catch (error) {
    keySubmit.disabled = false;
    keyError.textContent =
      error.message === "Failed to fetch"
        ? "Impossible de joindre GRIST (réseau ou CORS)."
        : error.message;
    show(keyError);
    return;
  }
  keySubmit.disabled = false;
  apiKeyInput.value = "";
  setCookie(COOKIE_NAME, apiKey, COOKIE_DAYS);
  loadSchools(apiKey);
});

resetKeyBtn.addEventListener("click", () => {
  deleteCookie(COOKIE_NAME);
  hide(schoolsSection);
  hide(statusSection);
  show(keySection);
  apiKeyInput.focus();
});

const savedKey = getCookie(COOKIE_NAME);
if (savedKey) {
  loadSchools(savedKey);
} else {
  show(keySection);
  apiKeyInput.focus();
}
