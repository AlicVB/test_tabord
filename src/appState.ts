/**
 * Notification centralisée « les données Grist ont changé » :
 * les modules d'édition (schools, peTable) déclenchent le rafraîchissement
 * sans dépendre de main.ts (pas d'import circulaire).
 */

type Listener = () => void;

let listener: Listener | null = null;

/** Enregistre le callback appelé après toute écriture Grist réussie. */
export function onDataChanged(fn: Listener): void {
  listener = fn;
}

/** À appeler après une création/modification/suppression réussie. */
export function notifyDataChanged(): void {
  listener?.();
}
