/**
 * Définition des champs modifiables via les formulaires d'édition Grist.
 * `grist` est le nom exact de la colonne dans la table Grist (noms parfois
 * irréguliers : Jours_decharge_2, Horiares_matin…) ; `key` est le champ
 * correspondant dans les interfaces Ecole / Classe / Pe.
 */

export interface EditFieldDef {
  grist: string;
  key: string;
  label: string;
  type?: "number" | "textarea";
}

export const ECOLE_EDIT_FIELDS: EditFieldDef[] = [
  { grist: "Nom_court", key: "nom_court", label: "Nom court" },
  { grist: "Nom_complet", key: "nom_complet", label: "Nom complet" },
  { grist: "Commune", key: "commune", label: "Commune" },
  { grist: "Ref", key: "ref_", label: "Ref" },
  { grist: "RNE", key: "rne", label: "RNE" },
  { grist: "Tel", key: "tel", label: "Tél" },
  { grist: "nb_classes", key: "nb_classes", label: "Nb classes" },
  { grist: "Dir", key: "dir", label: "Directeur(trice)" },
  { grist: "Tel_dir", key: "tel_dir", label: "Tél direction" },
  { grist: "Jours_decharge_2", key: "jours_decharge", label: "Jours décharge" },
  { grist: "Adresse", key: "adresse", label: "Adresse", type: "textarea" },
  { grist: "college_2", key: "college", label: "Collège" },
  { grist: "Site_web", key: "site_web", label: "Site web" },
  { grist: "Decharge", key: "decharge", label: "Décharge" },
  { grist: "Adjoints", key: "adjoint", label: "Adjoint(e)(s)" },
  { grist: "Ref_PEAC", key: "ref_peac", label: "Réf. PEAC" },
  { grist: "Ref_Num", key: "ref_num", label: "Réf. Num" },
  { grist: "Mairie", key: "mairie", label: "Mairie" },
  { grist: "Maire", key: "maire", label: "Maire" },
  { grist: "Resp_scolaire", key: "resp_scolaire", label: "Resp. scolaire" },
  { grist: "Tel_mairie", key: "tel_mairie", label: "Tél mairie" },
  { grist: "mail_mairie", key: "mail_mairie", label: "Mail mairie" },
  { grist: "Atsem", key: "atsem", label: "ATSEM" },
  { grist: "Horiares_matin", key: "horaires_matin", label: "Horaires matin" },
  { grist: "Horaires_am", key: "horaire_am", label: "Horaires après-midi" },
  { grist: "recreations", key: "recreations", label: "Récréations" },
  { grist: "Liste_mails", key: "liste_mails", label: "Liste des mails", type: "textarea" },
  { grist: "Infos", key: "infos", label: "Infos", type: "textarea" },
];

export const CLASSE_EDIT_FIELDS: EditFieldDef[] = [
  { grist: "Niveau", key: "niveau", label: "Niveau" },
  { grist: "Effectif", key: "effectif", label: "Effectif", type: "number" },
  { grist: "Effectif_par_niveau", key: "effectif_par_niveau", label: "Effectif par niveau" },
  { grist: "Titulaire_Nom", key: "titulaire_nom", label: "Titulaire - nom" },
  { grist: "Titulaire_Prenom", key: "titulaire_prenom", label: "Titulaire - prénom" },
  { grist: "Titulaire_Jours2", key: "titulaire_jours", label: "Titulaire - jours" },
  { grist: "Titulaire_Mail", key: "titulaire_mail", label: "Titulaire - mail" },
  {
    grist: "Complement_1_Nom",
    key: "complement_1_nom",
    label: "Complément 1 - nom",
  },
  {
    grist: "Complement_1_Prenom",
    key: "complement_1_prenom",
    label: "Complément 1 - prénom",
  },
  {
    grist: "Complement_1_Jours2",
    key: "complement_1_jours",
    label: "Complément 1 - jours",
  },
  { grist: "Complement_1_Mail", key: "complement_1_mail", label: "Complément 1 - mail" },
  { grist: "Complements", key: "complements", label: "Compléments" },
  { grist: "Infos", key: "infos", label: "Infos", type: "textarea" },
];

export const PE_EDIT_FIELDS: EditFieldDef[] = [
  { grist: "Nom", key: "nom", label: "Nom" },
  { grist: "Prenom", key: "prenom", label: "Prénom" },
  { grist: "Mail", key: "mail", label: "Mail" },
  { grist: "Statut", key: "statut", label: "Statut" },
  { grist: "Anciennete", key: "anciennete", label: "Ancienneté" },
  { grist: "jours_travail_2", key: "jours_travailles", label: "Jours travaillés" },
  { grist: "Tuteur", key: "tuteur", label: "Tuteur" },
  { grist: "Postes", key: "postes", label: "Postes", type: "textarea" },
  { grist: "Ecoles", key: "ecoles", label: "Écoles", type: "textarea" },
  { grist: "Infos", key: "infos", label: "Infos", type: "textarea" },
];
