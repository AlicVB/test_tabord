# Écoles GRIST (Tauri)

Application de bureau (Tauri v2) qui affiche les écoles et leurs classes depuis un
document GRIST hébergé sur <https://grist.numerique.gouv.fr>.

## Fonctionnement

- **Premier lancement** : l'application demande la clé API GRIST et l'ID du document,
  puis les enregistre localement (`app_data_dir/config.json`, hors du dépôt).
- **Page principale** : liste des écoles de la table `T_ecoles` avec les champs
  `Nom_court`, `Ref`, `RNE`, `Tel`, `nb_classes`, `Dir`, `Tel_dir`, `Infos`.
- **Clic sur une école** : liste des classes de la table `T_classes` filtrées sur le
  champ `Ecole` (référence vers la ligne de `T_ecoles`), avec les champs `Niveau`,
  `Titulaire`, `Compléments`, `Infos` et `Mails` (liens mailto).
- **Tableaux** : clic sur un en-tête de colonne pour trier (ascendant puis descendant,
  indicateur ▲/▼) et poignée en bord droit d'en-tête pour redimensionner les colonnes.
  Largeurs et tris sont enregistrés localement (webview storage) et restaurés au lancement.
- Bouton **Paramètres** dans l'en-tête pour changer la clé API ou l'ID du document.

## API utilisée

- `GET https://grist.numerique.gouv.fr/api/docs/{docId}/tables/T_ecoles/records`
- `GET https://grist.numerique.gouv.fr/api/docs/{docId}/tables/T_classes/records?filter={"Ecole":[rowId]}`

Authentification par en-tête `Authorization: Bearer <clé API>`.

## Lancement

Prérequis : [Node.js](https://nodejs.org), [Rust](https://rustup.rs) et les dépendances Tauri de votre plateforme
(sur Linux : `libwebkit2gtk-4.1-dev`, `libgtk-3-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`).

Le frontend est écrit en TypeScript (`src/main.ts`) et compilé par `tsc` vers `dist/`,
avec copie de `index.html` et `style.css` (script `scripts/build-frontend.mjs`).
Les commandes Tauri (`dev`, `build`) lancent automatiquement `npm run frontend:build`
via `beforeDevCommand` / `beforeBuildCommand`.

```bash
npm install
npm run dev      # développement (compile le frontend puis lance Tauri)
npm run build    # bundle de production
npm run frontend:build  # compile uniquement le frontend TS -> dist/
```
