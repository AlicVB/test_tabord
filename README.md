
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
  `Compléments`, `Mails` et `Infos`.
- **Tableaux [Tabulator](https://www.tabulator.info)** :
  - tri par clic sur l'en-tête et redimensionnement des colonnes, persistés en local
    (module persistence de Tabulator, mode `local`) ;
  - sélection par plages de cellules, lignes entières (via l'en-tête de ligne) ou
    colonnes entières (voir [la doc des ranges](https://www.tabulator.info/docs/6.x/range)) ;
  - colonnes ajustées à leur contenu sur une seule ligne, la colonne `Infos`
    prenant l'espace restant.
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
