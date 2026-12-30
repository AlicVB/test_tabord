/**
 * Fenêtre de recherche d'un enseignant (bouton loupe du header) :
 * - champ de recherche sur nom, prénom et mail, insensible à la casse et aux accents
 * - suggestions façon complétion d'éditeur (flèches ↑/↓, Entrée, Échap, surlignage)
 * - un seul résultat : ouverture directe de la fiche ; plusieurs : liste à choisir
 */

import type { Pe } from "./ficheDoc";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Normalise une chaîne (minuscules, accents retirés) en gardant la
 * correspondance vers les indices de la chaîne d'origine, pour pouvoir
 * surligner la partie correspondante sans décalage.
 */
function normalizeWithMap(value: string): { norm: string; map: number[] } {
  const chars: string[] = [];
  const map: number[] = [];
  const decomposed = value.normalize("NFD").toLowerCase();
  for (let i = 0; i < decomposed.length; i++) {
    const ch = decomposed[i];
    if (ch >= "\u0300" && ch <= "\u036f") {
      continue;
    }
    chars.push(ch);
    map.push(i);
  }
  return { norm: chars.join(""), map };
}

/** Échappe le texte en surlignant (``<mark>``) la partie correspondant à la requête. */
function highlight(display: string, query: string): string {
  if (!query) {
    return escapeHtml(display);
  }
  const { norm, map } = normalizeWithMap(display);
  const index = norm.indexOf(query);
  if (index < 0) {
    return escapeHtml(display);
  }
  const start = map[index];
  const end = index + query.length <= map.length ? map[index + query.length - 1] + 1 : display.length;
  return (
    escapeHtml(display.slice(0, start)) +
    "<mark>" +
    escapeHtml(display.slice(start, end)) +
    "</mark>" +
    escapeHtml(display.slice(end))
  );
}

interface Match {
  pe: Pe;
  label: string;
  mail: string;
  score: number;
}

/** « Prénom Nom » tel qu'affiché dans les suggestions. */
function fullName(pe: Pe): string {
  return [pe.prenom, pe.nom]
    .filter(Boolean)
    .map((part) => part!.trim())
    .join(" ");
}

/**
 * Recherche les enseignants correspondant à la requête (sous-chaque du nom
 * ou du mail). Les résultats sont triés par pertinence : préfixe du nom,
 * puis préfixe du mail, puis inclusion.
 */
function searchPe(peList: Pe[], query: string): Match[] {
  const q = normalizeWithMap(query.trim()).norm;
  if (!q) {
    return [];
  }
  const matches: Match[] = [];
  for (const pe of peList) {
    const label = fullName(pe) || "(sans nom)";
    const mail = pe.mail ?? "";
    const nameNorm = normalizeWithMap(label).norm;
    const mailNorm = normalizeWithMap(mail).norm;
    let score = -1;
    if (nameNorm.startsWith(q)) {
      score = 0;
    } else if (mailNorm.startsWith(q)) {
      score = 1;
    } else if (nameNorm.includes(q)) {
      score = 2;
    } else if (mailNorm.includes(q)) {
      score = 3;
    }
    if (score >= 0) {
      matches.push({ pe, label, mail, score });
    }
  }
  matches.sort((a, b) => a.score - b.score || a.label.localeCompare(b.label, "fr"));
  return matches;
}

/**
 * Ouvre la fenêtre de recherche (une seule à la fois).
 * `peList` : enseignants dans lesquels chercher ; `showFiche` : callback
 * appelé à la sélection d'un résultat (ouverture de la fiche modale).
 */
export function openPeSearch(peList: Pe[], showFiche: (pe: Pe) => void): void {
  document.getElementById("pe-search-overlay")?.remove();

  const overlay = document.createElement("div");
  overlay.className = "pe-search-overlay";
  overlay.id = "pe-search-overlay";
  overlay.innerHTML = `
    <div class="pe-search" role="dialog" aria-label="Rechercher un enseignant">
      <div class="pe-search-bar">
        <input id="pe-search-input" type="text" autocomplete="off" spellcheck="false"
               placeholder="Nom, prénom ou mail…" />
        <button id="pe-search-go" type="button">Rechercher</button>
        <button id="pe-search-close" type="button" title="Fermer">&times;</button>
      </div>
      <div id="pe-search-hint" class="pe-search-hint"></div>
      <ul id="pe-search-results" class="pe-search-results"></ul>
    </div>`;
  document.body.appendChild(overlay);

  const input = overlay.querySelector<HTMLInputElement>("#pe-search-input")!;
  const goBtn = overlay.querySelector<HTMLButtonElement>("#pe-search-go")!;
  const closeBtn = overlay.querySelector<HTMLButtonElement>("#pe-search-close")!;
  const hint = overlay.querySelector<HTMLElement>("#pe-search-hint")!;
  const results = overlay.querySelector<HTMLUListElement>("#pe-search-results")!;

  let matches: Match[] = [];
  let activeIndex = -1;

  function close(): void {
    document.removeEventListener("keydown", onGlobalKey, true);
    overlay.remove();
  }

  function onGlobalKey(event: KeyboardEvent): void {
    if (!overlay.isConnected) {
      document.removeEventListener("keydown", onGlobalKey, true);
      return;
    }
    if (event.key === "Escape") {
      event.stopPropagation();
      close();
    }
  }
  document.addEventListener("keydown", onGlobalKey, true);

  function openFiche(match: Match): void {
    close();
    showFiche(match.pe);
  }

  function render(): void {
    if (matches.length === 0) {
      results.innerHTML = input.value.trim()
        ? '<li class="pe-search-empty">Aucun résultat</li>'
        : "";
      hint.textContent = "";
      return;
    }
    const q = normalizeWithMap(input.value.trim()).norm;
    results.innerHTML = matches
      .map((match, index) => {
        const mailHtml = match.mail ? `<span class="pe-search-mail">${highlight(match.mail, q)}</span>` : "";
        return `<li class="pe-search-item${index === activeIndex ? " active" : ""}" data-index="${index}">
            <span class="pe-search-name">${highlight(match.label, q)}</span>${mailHtml}
          </li>`;
      })
      .join("");
    const active = results.querySelector(".pe-search-item.active");
    active?.scrollIntoView({ block: "nearest" });
  }

  function setMatches(list: Match[], hintText: string): void {
    matches = list;
    activeIndex = list.length > 0 ? 0 : -1;
    hint.textContent = hintText;
    render();
  }

  function onQueryChanged(): void {
    const list = searchPe(peList, input.value);
    setMatches(list.slice(0, 12), list.length > 12 ? `${list.length} résultats` : "");
  }

  function submit(): void {
    const query = input.value.trim();
    if (!query) {
      return;
    }
    const list = searchPe(peList, query);
    if (list.length === 1) {
      openFiche(list[0]);
      return;
    }
    if (list.length === 0) {
      setMatches([], "Aucun résultat");
      return;
    }
    setMatches(list.slice(0, 12), `${list.length} résultats, affinez la recherche ou cliquez sur un nom :`);
  }

  input.addEventListener("input", onQueryChanged);
  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (matches.length > 0) {
        activeIndex = (activeIndex + 1) % matches.length;
        render();
      }
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (matches.length > 0) {
        activeIndex = (activeIndex - 1 + matches.length) % matches.length;
        render();
      }
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (activeIndex >= 0 && matches[activeIndex]) {
        openFiche(matches[activeIndex]);
      } else {
        submit();
      }
    } else if (event.key === "Escape") {
      event.stopPropagation();
      close();
    }
  });
  results.addEventListener("click", (event) => {
    const item = (event.target as HTMLElement).closest(".pe-search-item");
    if (!item) {
      return;
    }
    const match = matches[Number(item.getAttribute("data-index"))];
    if (match) {
      openFiche(match);
    }
  });
  goBtn.addEventListener("click", submit);
  closeBtn.addEventListener("click", close);
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) {
      close();
    }
  });

  input.focus();
}
