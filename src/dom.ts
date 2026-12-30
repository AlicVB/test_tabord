/**
 * Petits utilitaires DOM et d'échappement HTML partagés par tous les modules.
 */

/** Retourne l'élément #id ou lève une erreur explicite s'il est absent du HTML. */
export function required<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Élément manquant : #${id}`);
  }
  return element as T;
}

export function show(el: HTMLElement): void {
  el.classList.remove("hidden");
}

export function hide(el: HTMLElement): void {
  el.classList.add("hidden");
}

/** Affiche un message d'erreur dans la zone prévue (et la rend visible). */
export function showError(el: HTMLElement, message: string): void {
  el.textContent = message;
  show(el);
}

/** Efface et masque la zone d'erreur. */
export function hideError(el: HTMLElement): void {
  el.textContent = "";
  hide(el);
}

/** Affiche uniquement la vue donnée (et masque les autres vues principales). */
export function showOnly(view: HTMLElement | null, views: HTMLElement[]): void {
  views.forEach(hide);
  if (view) {
    show(view);
  }
}

/** Active/désactive un bouton, avec libellé optionnel pendant l'attente. */
export function setBusy(button: HTMLButtonElement, busy: boolean, label?: string): void {
  button.disabled = busy;
  if (label) {
    button.textContent = label;
  }
}

/**
 * Échappe une valeur pour injection dans innerHTML :
 * caractères spéciaux HTML, et retours à la ligne convertis en <br>.
 */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/\r\n|\r|\n/g, "<br>");
}

/**
 * Rend une valeur (texte, nombre ou champ Grist null/vide) prête pour innerHTML.
 * Retourne "" pour null, undefined ou chaîne vide.
 */
export function text(value: string | number | null | undefined): string {
  return value === null || value === undefined || value === "" ? "" : escapeHtml(value.toString());
}
