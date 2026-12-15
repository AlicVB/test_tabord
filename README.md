
# Tableau de bord des écoles

Application de bureau (Tauri v2 + Vite + TypeScript) qui affiche les écoles et leurs
classes depuis un document GRIST hébergé sur <https://grist.numerique.gouv.fr>.

## Fonctionnement

- **Premier lancement** : l'application demande la clé API GRIST et l'ID du document,
  puis les enregistre localement (dossier de données de l'app).
- **Écoles et classes chargées au démarrage** : un appel par table
  (`T_ecoles` et `T_classes` en entier), puis regroupement des classes par école
  côté interface — le dépliage est instantané.
- **Lignes écoles** : chaque école est une ligne d'une seule tenue, sans en-tête de
  colonnes — une grille CSS de 8 colonnes (`Nom_court`, `Ref`, `RNE`, `Tel`,
  `nb_classes`, `Dir`, `Tel_dir`, `Infos`) aligne toutes les écoles sur les mêmes
  largeurs de champs ; le tableau des classes occupe une rangée fusionnée sur les
  8 colonnes. **Un clic plie/déplie** la liste de classes ; le bouton accueil replie
  toutes les écoles.
- **Liste des classes** : tableau `Niveau`, `Titulaire`, `Compléments`, `Infos`,
  `Mails` (liens mailto), avec :
  - tri par clic sur l'en-tête de colonne et poignée en bord droit pour redimensionner ;
    largeurs et tris enregistrés localement (webview storage) et restaurés au lancement ;
  - sélection rectangulaire de cellules à la souris (clic-glisser), `Échap` ou clic
    ailleurs pour effacer ;
  - copie de la plage sélectionnée via `Ctrl+C` ou clic droit → « Copier » : format
    TSV directement collable dans Excel ou LibreOffice Calc.
- Bouton **Paramètres** dans l'en-tête pour changer la clé API ou l'ID du document.

La gestion des tableaux (tri, largeurs, sélection, copie) est isolée dans `src/tables.ts`.

## API utilisée

- `GET https://grist.numerique.gouv.fr/api/docs/{docId}/tables/T_ecoles/records`
- `GET https://grist.numerique.gouv.fr/api/docs/{docId}/tables/T_classes/records`
  (chargement complet au démarrage ; le champ `Ecole`, référence vers `T_ecoles`,
  renvoie le rowId utilisé pour regrouper les classes)
- `GET .../tables/T_classes/records?filter=%7B%22Ecole%22%3A%20%5B%5B3%5D%5D%7D`
  (filtre `{"Ecole": [[3]]}` URL-encodé : syntaxe `[[rowId]]` pour les colonnes de
  type référence, disponible via la commande `get_classes`)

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
