const GRIST_BASE = "https://grist.numerique.gouv.fr";
const TABLE_ID = "T_ecoles";
const COLUMN = "Nom_court";
const COOKIE_API = "grist_api_key";
const COOKIE_DOCID = "grist_docid";
const COOKIE_DAYS = 360;
const CACHE_KEY = "ecoles_noms_cache";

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

async function fetchSchools(docid, apiKey) {
  const url = `${GRIST_BASE}/api/docs/${docid}/tables/${TABLE_ID}/records`;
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

function saveNamesCache(names) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ names, savedAt: Date.now() }));
  } catch (error) {
    /* stockage indisponible : le cache hors ligne est simplement ignoré */
  }
}

function readNamesCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed.names) ? parsed : null;
  } catch (error) {
    return null;
  }
}

function loadSchools(docid, apiKey) {
  hide(keySection);
  show(statusSection);
  hide(schoolsSection);

  const cached = readNamesCache();
  if (cached && cached.names.length > 0) {
    hide(statusSection);
    show(schoolsSection);
    renderSchools(cached.names);
    statusMessage.textContent = "Affichage des données en cache — mise à jour…";
    show(statusSection);
  } else {
    statusMessage.textContent = "Chargement des écoles…";
  }

  return fetchSchools(docid, apiKey)
    .then((names) => {
      saveNamesCache(names);
      hide(statusSection);
      show(schoolsSection);
      renderSchools(names);
    })
    .catch((error) => {
      if (cached && cached.names.length > 0) {
        const when = new Date(cached.savedAt).toLocaleString("fr-FR");
        statusMessage.textContent = `Hors ligne : affichage des données enregistrées le ${when}.`;
        show(statusSection);
      } else {
        hide(schoolsSection);
        show(statusSection);
        statusMessage.textContent = `Échec du chargement : ${error.message}`;
      }
    });
}

keyForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const sec = apiKeyInput.value.trim();
  if (!sec || !sec.includes("|")) {
    keyError.textContent = "Veuillez saisir une clé secrète valide.";
    show(keyError);
    return;
  }
  keys = sec.split("|");
  keySubmit.disabled = true;
  keyError.classList.add("hidden");
  try {
    await fetchSchools(keys[0], keys[1]);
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
  setCookie(COOKIE_DOCID, keys[0], COOKIE_DAYS);
  setCookie(COOKIE_API, keys[0], COOKIE_DAYS);
  loadSchools(keys[0], keys[1]);
});

resetKeyBtn.addEventListener("click", () => {
  deleteCookie(COOKIE_API);
  hide(schoolsSection);
  hide(statusSection);
  show(keySection);
  apiKeyInput.focus();
});

const savedKey = getCookie(COOKIE_API);
if (savedKey) {
  loadSchools(savedKey);
} else {
  show(keySection);
  apiKeyInput.focus();
}

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {
    /* sans service worker, la page reste utilisable en ligne */
  });
}
