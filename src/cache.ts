/**
 * Cache local (localStorage) des données Grist, pour le démarrage hors ligne :
 * au lancement, on affiche le dernier jeu de données connu puis on rafraîchit en tâche de fond.
 */

import type { Classe, Ecole, Pe } from "./ficheDoc";

const CACHE_KEY = "tabord.data-cache.v1";

export interface DataCache {
  doc_id: string;
  fetched_at: string;
  ecoles: Ecole[];
  classes: Classe[];
  pe: Pe[];
}

/**
 * Retourne le cache du document demandé, ou null s'il est absent, corrompu
 * ou s'il correspond à un autre document Grist.
 */
export function loadCache(docId: string): DataCache | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as DataCache;
    if (
      parsed.doc_id !== docId ||
      !Array.isArray(parsed.ecoles) ||
      !Array.isArray(parsed.classes) ||
      !Array.isArray(parsed.pe)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Enregistre les données courantes avec l'horodatage du moment.
 * Échoue silencieusement si le stockage est indisponible (le mode hors
 * ligne ne sera simplement pas disponible).
 */
export function saveCache(docId: string, ecoles: Ecole[], classes: Classe[], pe: Pe[]): void {
  try {
    const cache: DataCache = {
      doc_id: docId,
      fetched_at: new Date().toISOString(),
      ecoles,
      classes,
      pe,
    };
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch {
    /* stockage indisponible */
  }
}
