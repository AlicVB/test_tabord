
# Tableau de bord des écoles

Application de bureau (Tauri v2 + Vite + TypeScript) qui affiche les écoles et leurs
classes depuis un document GRIST hébergé sur <https://grist.numerique.gouv.fr>.

## Fonctionnement

- **Premier lancement** : l'application demande la clé API GRIST et l'ID du document,
  puis les enregistre localement (dossier de données de l'app).
- **Liste des écoles** : table `T_ecoles` (`Nom_court`, `Ref`, `RNE`, `Tel`,
  `nb_classes`, `Dir`, `Tel_dir`, `Infos`).
- **Double-clic sur une école** : classes de la table `T_classes` filtrées sur le
  champ `Ecole` (référence vers la ligne de `T_ecoles`), avec `Niveau`, `Titulaire`,
  `Compléments`, `Infos` et `Mails` (liens mailto).
- **Tableaux** (code dans `src/tables.ts`) :
  - clic sur un en-tête de colonne pour trier (ascendant puis descendant, indicateur
    ▲/▼) et poignée en bord droit d'en-tête pour redimensionner les colonnes ;
    largeurs et tris sont enregistrés localement (webview storage) et restaurés au
    lancement ;
  - sélection rectangulaire de cellules à la souris (clic-glisser), cellule ancre
    marquée, `Échap` ou clic ailleurs pour effacer ;
  - copie de la plage sélectionnée via `Ctrl+C` ou clic droit → « Copier » : format
    TSV (valeurs brutes séparées par des tabulations, une ligne par rangée), directement
    collable dans Excel ou LibreOffice Calc.
- Bouton **Paramètres** dans l'en-tête pour changer la clé API ou l'ID du document.

## API utilisée

- `GET https://grist.numerique.gouv.fr/api/docs/{docId}/tables/T_ecoles/records`
- `GET https://grist.numerique.gouv.fr/api/docs/{docId}/tables/T_classes/records?filter=%7B%22Ecole%22%3A%20%5B%5B3%5D%5D%7D`
  (filtre `{"Ecole": [[3]]}` URL-encodé : syntaxe `[[rowId]]` pour les colonnes de type référence)

Authentification par en-tête `Authorization: Bearer <clé API>`.

## Lancement

Prérequis : [Node.js](https://nodejs.org), [Rust](https://rustup.rs) et les dépendances
Tauri de votre plateforme (sur Linux : `libwebkit2gtk-4.1-dev`, `libgtk-3-dev`,
`libayatana-appindicator3-dev`, `librsvg2-dev`).

```bash
npm install
npm run dev      # frontend Vite seul
npm run tauri dev   # application complète en développement
npm run tauri build # bundle de production (deb, nsis)
```
