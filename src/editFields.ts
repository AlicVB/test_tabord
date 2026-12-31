/**
 * Définition des champs modifiables via les formulaires d'édition Grist.
 * Seules les colonnes NON-formule peuvent être écrites via l'API : les listes
 * ci-dessous reprennent exactement les colonnes éditables du schéma Grist
 * (T_ecoles, T_classes, T_PE). Les champs affichés dans l'interface mais
 * calculés par Grist (Dir, Tel_dir, Niveau, Titulaire, Tuteur, Postes,
 * Liste_mails…) n'y figurent donc pas : ils se mettent à jour tout seuls
 * après le rafraîchissement qui suit l'enregistrement.
 *
 * `grist` est le nom exact de la colonne dans la table Grist (noms parfois
 * irréguliers : Horiares_matin…) ; `key` est le champ correspondant dans les
 * interfaces Ecole / Classe / Pe (les champs bruts ajoutés pour l'édition
 * sont suffixés `_raw` quand un champ d'affichage du même nom existe déjà).
 */

export interface EditFieldDef {
  /** Nom exact de la colonne Grist (colonne éditable, jamais une formule). */
  grist: string;
  /** Champ TS correspondant (interface Ecole / Classe / Pe). */
  key: string;
  /** Libellé affiché dans le formulaire. */
  label: string;
  /** Rendu du champ : texte par défaut, sinon nombre, zone de texte,
   *  liste déroulante (choix unique), groupe de cases à cocher (choix
   *  multiples, ChoiceList) ou menu d'enseignants (référence vers T_PE). */
  type?: "number" | "textarea" | "select" | "choices" | "peRef";
  /** Valeurs proposées pour select / choices. */
  choices?: string[];
  /** Aide affichée sous le champ. */
  hint?: string;
}

/** Jours de travail (ChoiceList commune aux tables). */
const JOURS = ["L", "M", "J", "V"];

export const ECOLE_EDIT_FIELDS: EditFieldDef[] = [
  { grist: "Nom_court", key: "nom_court", label: "Nom court" },
  { grist: "Nom_complet", key: "nom_complet", label: "Nom complet" },
  { grist: "Commune", key: "commune", label: "Commune" },
  {
    grist: "Ref",
    key: "ref_",
    label: "Référent",
    type: "select",
    choices: ["Aldric", "Anne-Sophie", "Bénédicte", "Nathalie", "Nicolas"],
  },
  { grist: "RNE", key: "rne", label: "RNE" },
  { grist: "Tel", key: "tel", label: "Tél" },
  { grist: "nb_classes", key: "nb_classes", label: "Nb classes" },
  { grist: "Effectif", key: "effectif", label: "Effectif", type: "number" },
  { grist: "Directeur", key: "directeur", label: "Directeur(trice)", type: "peRef" },
  { grist: "Decharge", key: "decharge", label: "Décharge (jours)", type: "number" },
  {
    grist: "Jours_decharge",
    key: "jours_decharge_raw",
    label: "Jours de décharge",
    type: "choices",
    choices: JOURS,
  },
  { grist: "Adresse", key: "adresse", label: "Adresse", type: "textarea" },
  {
    grist: "College",
    key: "college_raw",
    label: "Collège",
    type: "choices",
    choices: ["Péron", "St-Genis", "Prevessin", "Ferney", "Ornex", "Gex", "Louis Dumont", "St-Exupery"],
  },
  { grist: "Site_web", key: "site_web", label: "Site web" },
  { grist: "Adjoints", key: "adjoint", label: "Adjoint(e)(s)" },
  { grist: "Ref_PEAC", key: "ref_peac", label: "Réf. PEAC" },
  { grist: "Ref_Num", key: "ref_num", label: "Réf. Num" },
  { grist: "Maire", key: "maire", label: "Maire" },
  { grist: "Resp_scolaire", key: "resp_scolaire", label: "Resp. scolaire" },
  { grist: "Tel_mairie", key: "tel_mairie", label: "Tél mairie" },
  { grist: "mail_mairie", key: "mail_mairie", label: "Mail mairie" },
  { grist: "Atsem", key: "atsem", label: "ATSEM" },
  { grist: "Horiares_matin", key: "horaires_matin", label: "Horaires matin" },
  { grist: "Horaires_am", key: "horaire_am", label: "Horaires après-midi" },
  { grist: "recreations", key: "recreations", label: "Récréations" },
  { grist: "Infos", key: "infos", label: "Infos", type: "textarea" },
];

export const CLASSE_EDIT_FIELDS: EditFieldDef[] = [
  {
    grist: "Niveaux",
    key: "niveaux",
    label: "Niveaux",
    type: "choices",
    choices: ["PS", "MS", "GS", "CP", "CE1", "CE2", "CM1", "CM2", "ULIS", "UEMA", "DIR", "PEMF", "UPE2A"],
    hint: "Plusieurs niveaux possibles",
  },
  { grist: "Effectif", key: "effectif", label: "Effectif", type: "number" },
  { grist: "Effectif_par_niveau", key: "effectif_par_niveau", label: "Effectif par niveau" },
  { grist: "Titulaire2", key: "titulaire2", label: "Titulaire", type: "peRef" },
  {
    grist: "Titulaire_jours",
    key: "titulaire_jours_raw",
    label: "Titulaire - jours",
    type: "choices",
    choices: JOURS,
  },
  { grist: "Complement_1", key: "complement1", label: "Complément 1", type: "peRef" },
  {
    grist: "Complement_1_jours",
    key: "complement1_jours_raw",
    label: "Complément 1 - jours",
    type: "choices",
    choices: JOURS,
  },
  { grist: "Complement_2", key: "complement2", label: "Complément 2", type: "peRef" },
  {
    grist: "Complement_2_jours",
    key: "complement2_jours_raw",
    label: "Complément 2 - jours",
    type: "choices",
    choices: JOURS,
  },
  { grist: "Infos", key: "infos", label: "Infos", type: "textarea" },
];

export const PE_EDIT_FIELDS: EditFieldDef[] = [
  { grist: "Nom", key: "nom", label: "Nom" },
  { grist: "Prenom", key: "prenom", label: "Prénom" },
  { grist: "Mail", key: "mail", label: "Mail" },
  {
    grist: "Statut",
    key: "statut",
    label: "Statut",
    type: "select",
    choices: ["Adjoint", "Directeur", "Contractuel", "TR", "TRS"],
  },
  { grist: "Anciennete", key: "anciennete", label: "Ancienneté" },
  {
    grist: "Jours_travailles",
    key: "jours_travailles_raw",
    label: "Jours travaillés",
    type: "choices",
    choices: JOURS,
  },
  { grist: "Tel_Perso", key: "tel_perso", label: "Tél perso" },
  { grist: "Infos", key: "infos", label: "Infos", type: "textarea" },
];
