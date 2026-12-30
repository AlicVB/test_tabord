/**
 * Menu contextuel d'une ligne (icône ⋮) : regroupe toutes les actions de la
 * ligne (PDF, CSV, mail, modifier, ajouter, supprimer) à la façon du menu
 * « download » du header. Un seul menu ouvert à la fois ; fermeture au clic
 * extérieur, à Échap ou après une action.
 */

export interface RowMenuItem {
  label: string;
  /** Tooltip détaillé (optionnel). */
  title?: string;
  /** Action destructrice : affichée en rouge. */
  danger?: boolean;
  action: () => void;
}

const MENU_ID = "row-action-menu";

/** Ferme le menu de ligne s'il est ouvert. */
export function closeRowMenu(): void {
  document.getElementById(MENU_ID)?.remove();
  currentAnchor = null;
}

/** Ancre du menu actuellement ouvert (pour basculer fermeture/ouverture). */
let currentAnchor: HTMLElement | null = null;

/**
 * Ouvre le menu ancré sous `anchor` (recréé à chaque ouverture).
 * Un nouveau clic sur la même ancre referme le menu (bascule).
 */
export function openRowMenu(anchor: HTMLElement, items: RowMenuItem[]): void {
  const existing = document.getElementById(MENU_ID);
  if (existing) {
    const sameAnchor = currentAnchor === anchor;
    closeRowMenu();
    if (sameAnchor) {
      return;
    }
  }
  currentAnchor = anchor;
  const menu = document.createElement("div");
  menu.className = "row-menu no-print";
  menu.id = MENU_ID;
  const rect = anchor.getBoundingClientRect();
  menu.style.left = `${Math.max(8, rect.right - 220)}px`;
  menu.style.top = `${rect.bottom + 4}px`;
  items.forEach((item) => {
    const entry = document.createElement("div");
    entry.className = item.danger ? "row-menu-item danger" : "row-menu-item";
    entry.textContent = item.label;
    if (item.title) {
      entry.title = item.title;
    }
    entry.addEventListener("click", (event) => {
      event.stopPropagation();
      closeRowMenu();
      item.action();
    });
    menu.appendChild(entry);
  });
  document.body.appendChild(menu);
}

// Fermeture au clic extérieur et à Échap (en capture, comme les autres menus).
// Un clic sur l'ancre elle-même n'est pas fermé ici : son gestionnaire bascule.
document.addEventListener(
  "click",
  (event) => {
    const menu = document.getElementById(MENU_ID);
    if (
      menu &&
      !menu.contains(event.target as Node) &&
      !(currentAnchor && currentAnchor.contains(event.target as Node))
    ) {
      closeRowMenu();
    }
  },
  true,
);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeRowMenu();
  }
});
