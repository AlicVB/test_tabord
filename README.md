
# Tableau de bord des écoles

Application de bureau (Tauri v2 + Vite + TypeScript) qui affiche les écoles et leurs
classes depuis un document GRIST hébergé sur <https://grist.numerique.gouv.fr>.

## Fonctionnement

- **Premier lancement** : l'application demande la clé API GRIST et l'ID du document,
  puis les enregistre localement (dossier de données de l'app).
- **Lignes écoles** : chaque école est une ligne d'une seule tenue, sans en-tête de
  colonnes — une grille CSS de 8 colonnes (`Nom_court`, `Ref`, `RNE`, `Tel`,
  `nb_classes`, `Dir`, `Tel_dir`, `Infos`) aligne toutes les écoles sur les mêmes
  largeurs de champs ; le tableau des classes occupe une rangée fusionnée sur les
  8 colonnes. **Un clic plie/déplie** la liste de classes ; le bouton accueil replie
  toutes les écoles.
- **Mode hors ligne** : chaque chargement réussi est mémorisé localement (webview
  storage, clé `tabord.data-cache.v1`, rattaché à l'ID du document). Au démarrage,
  les données en mémoire sont affichées immédiatement, puis une mise à jour est
  tentée en arrière-plan ; l'interface est ensuite rafraîchie à l'identique
  (écoles dépliées conservées). Le bandeau indique la date de la dernière
  récupération à côté de l'icône de rechargement (« Mise à jour… » pendant un
  chargement, mention d'échec si le réseau est indisponible — les données en
  cache restent affichées).
- **Bouton de rechargement** : déclenche la même mise à jour en arrière-plan et
  rafraîchit l'interface sans effacer l'affichage courant.
- Bouton **Paramètres** dans l'en-tête pour changer la clé API ou l'ID du document.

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
