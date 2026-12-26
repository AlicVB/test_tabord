import type {
  Content,
  ContentText,
  CustomTableLayout,
  TableCell,
  TDocumentDefinitions,
} from "pdfmake/interfaces";

export interface Ecole {
  id: number;
  nom_court: string | null;
  nom_complet: string | null;
  ref_: string | null;
  rne: string | null;
  tel: string | null;
  nb_classes: string | null;
  dir: string | null;
  tel_dir: string | null;
  jours_decharge: string | null;
  infos: string | null;
  commune: string | null;
  adresse: string | null;
  college: string | null;
  site_web: string | null;
  decharge: string | null;
  adjoint: string | null;
  ref_peac: string | null;
  ref_num: string | null;
  mairie: string | null;
  maire: string | null;
  resp_scolaire: string | null;
  tel_mairie: string | null;
  mail_mairie: string | null;
  atsem: string | null;
  horaires_matin: string | null;
  horaire_am: string | null;
  recreations: string | null;
}

export interface Classe {
  id: number;
  ecole: number | null;
  effectif: number | null;
  effectif_par_niveau: string | null;
  niveau: string | null;
  titulaire: string | null;
  complements: string | null;
  infos: string | null;
  mails: string | null;
}

const MM = 72 / 25.4;

const COLORS = {
  headerBg: "#595959",
  headerText: "#ffd865",
  pillBg: "#ffffff",
  text: "#1a1a1a",
  label: "#737373",
  link: "#2f6fed",
  tableHeadBg: "#494949",
  tableAltBg: "#9c9c9c",
  tableBorder: "#e3e3e3",
};

const CARD_STYLES = {
  ecole: { bg: "#e8f0fe", title: "#1e54c7" },
  direction: { bg: "#e6f4ea", title: "#137333" },
  mairie: { bg: "#fdeeda", title: "#b06000" },
  horaires: { bg: "#f3e8fd", title: "#7b1fa2" },
};

const noBorders: CustomTableLayout = {
  hLineWidth: () => 0,
  vLineWidth: () => 0,
  paddingLeft: () => 0,
  paddingRight: () => 0,
  paddingTop: () => 0,
  paddingBottom: () => 0,
};

const cardLayout: CustomTableLayout = {
  ...noBorders,
  paddingLeft: () => 3 * MM,
  paddingRight: () => 3 * MM,
  paddingTop: () => 2.5 * MM,
  paddingBottom: () => 2.5 * MM,
};

const pillLayout: CustomTableLayout = {
  ...noBorders,
  paddingLeft: () => 3 * MM,
  paddingRight: () => 3 * MM,
  paddingTop: () => 0.8 * MM,
  paddingBottom: () => 0.8 * MM,
};

const tableLayout: CustomTableLayout = {
  hLineWidth: () => 0.4,
  vLineWidth: () => 0,
  hLineColor: () => COLORS.tableBorder,
  paddingLeft: () => 2 * MM,
  paddingRight: () => 2 * MM,
  paddingTop: () => 1 * MM,
  paddingBottom: () => 1 * MM,
};

function telSegments(value: string | null, bold = false): ContentText[] {
  if (!value) return [];
  const segments: ContentText[] = [];
  value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .forEach((part, index) => {
      if (index > 0) segments.push({ text: ", " });
      segments.push({
        text: part.replaceAll(" ", "."),
        link: "tel:" + part.replace(/[\s.]/g, ""),
        color: COLORS.link,
        bold,
      });
    });
  return segments;
}

function mailSegment(value: string | null): ContentText | null {
  if (!value) return null;
  return { text: value, link: `mailto:${value}`, color: COLORS.link };
}

function textSegments(value: string | null): ContentText[] {
  return value ? [{ text: value }] : [];
}

function detailRow(label: string, segments: ContentText[]): Content | null {
  if (segments.length === 0) return null;
  return {
    columns: [
      { text: label, width: 20 * MM, color: COLORS.label },
      { text: segments, width: "*" },
    ],
    columnGap: 2 * MM,
    margin: [0, 0, 0, 0.7 * MM],
  };
}

function card(
  title: string,
  style: { bg: string; title: string },
  rows: (Content | null)[],
): Content {
  const cell: TableCell = {
    stack: [
      { text: title.toUpperCase(), fontSize: 9, color: style.title, margin: [0, 0, 0, 1.5 * MM] },
      ...rows.filter((r): r is Content => r !== null),
    ],
    fillColor: style.bg,
  };
  return {
    table: { widths: ["*"], body: [[cell]] },
    layout: cardLayout,
  };
}

function pill(segments: ContentText[]): Content {
  const cell: TableCell = { text: segments, fillColor: COLORS.pillBg };
  return {
    table: { widths: ["*"], body: [[cell]] },
    layout: pillLayout,
  };
}

export function buildFicheDocDefinition(ecole: Ecole, classes: Classe[]): TDocumentDefinitions {
  const nom =
    (ecole.commune || "") + " - " + (ecole.nom_complet || ecole.nom_court || `École ${ecole.id}`);
  const today = new Date().toLocaleDateString("fr-FR");

  const pills: Content[] = [];
  const tel = telSegments(ecole.tel, true);
  if (tel.length > 0) pills.push(pill(tel));
  if (ecole.rne) pills.push(pill([{ text: "RNE " }, { text: ecole.rne, bold: true }]));
  pills.push(
    pill([{ text: "Classes " }, { text: String(ecole.nb_classes || classes.length), bold: true }]),
  );

  const headerCell: TableCell = {
    stack: [
      {
        text: nom,
        fontSize: 16,
        bold: true,
        color: COLORS.headerText,
        margin: [0, 0, 0, 2 * MM],
      },
      { columns: pills, columnGap: 2 * MM },
    ],
    fillColor: COLORS.headerBg,
  };
  const dateCell: TableCell = {
    text: [
      { text: "Mise à jour\n", italics: true, fontSize: 8 },
      { text: today, italics: true, fontSize: 8 },
    ],
    alignment: "right",
  };
  const headerLayout: CustomTableLayout = {
    ...noBorders,
    paddingLeft: () => 4 * MM,
    paddingRight: () => 4 * MM,
    paddingTop: () => 1.5 * MM,
    paddingBottom: () => 1.5 * MM,
  };
  const header: Content = {
    table: { widths: ["*", "auto"], body: [[headerCell, dateCell]] },
    layout: headerLayout,
    margin: [0, 0, 0, 4 * MM],
  };

  const dirNom = ecole.dir
    ? ecole.dir +
      (ecole.jours_decharge ? ` (${ecole.jours_decharge.replace(/,\s*/g, "-")})` : "")
    : null;
  const refCombo =
    ecole.ref_peac || ecole.ref_num
      ? `${ecole.ref_peac || ""} / ${ecole.ref_num || ""}`.trim()
      : null;
  const mailEcole = mailSegment(ecole.rne ? `ce.${ecole.rne}@ac-lyon.fr` : null);
  const telMairieSegments = telSegments(ecole.tel_mairie);
  const mailMairieSegment = mailSegment(ecole.mail_mairie);
  const telMailMairie: ContentText[] = [
    ...telMairieSegments,
    ...(telMairieSegments.length > 0 && mailMairieSegment ? [{ text: " / " }] : []),
    ...(mailMairieSegment ? [mailMairieSegment] : []),
  ];

  const cardsLayout: CustomTableLayout = {
    ...noBorders,
    paddingLeft: (i) => (i === 0 ? 0 : 1.5 * MM),
    paddingRight: (i, node) =>
      i === (node.table.widths?.length ?? 2) - 1 ? 0 : 1.5 * MM,
    paddingTop: (i) => (i === 0 ? 0 : 1.5 * MM),
    paddingBottom: () => 0,
  };
  const cards: Content = {
    table: {
      widths: ["*", "*"],
      body: [
        [
          card("École", CARD_STYLES.ecole, [
            detailRow("Mail", mailEcole ? [mailEcole] : []),
            detailRow("Adresse", textSegments(ecole.adresse)),
            detailRow("Collège", textSegments(ecole.college)),
            detailRow("Site web", textSegments(ecole.site_web)),
          ]),
          card("Horaires", CARD_STYLES.horaires, [
            detailRow("Matin", textSegments(ecole.horaires_matin)),
            detailRow("Après-midi", textSegments(ecole.horaire_am)),
            detailRow("Récréations", textSegments(ecole.recreations)),
          ]),
        ],
        [
          card("Direction", CARD_STYLES.direction, [
            detailRow("Nom", textSegments(dirNom)),
            detailRow("Tél", telSegments(ecole.tel_dir)),
            detailRow("Adjoint(e)", textSegments(ecole.adjoint)),
            detailRow("Réf. EAC / Num", textSegments(refCombo)),
          ]),
          card("Mairie", CARD_STYLES.mairie, [
            detailRow("Maire", textSegments(ecole.maire)),
            detailRow("Resp. scolaire", textSegments(ecole.resp_scolaire)),
            detailRow("Tél / mail", telMailMairie),
            detailRow("ATSEM", textSegments(ecole.atsem)),
          ]),
        ],
      ],
    },
    layout: cardsLayout,
    margin: [0, 0, 0, 4 * MM],
  };

  const headCell = (label: string): TableCell => ({
    text: label,
    bold: true,
    color: "#ffffff",
    alignment: "center",
    fillColor: COLORS.tableHeadBg,
  });

  const classRows: TableCell[][] = classes.map((classe, index) => {
    const alt = index % 2 === 1 ? COLORS.tableAltBg : undefined;
    const effectif =
      classe.effectif !== null && classe.effectif !== undefined
        ? String(classe.effectif) +
          (classe.effectif_par_niveau ? ` (${classe.effectif_par_niveau})` : "")
        : "";
    const titulaire: TableCell = classe.complements
      ? {
          stack: [
            { text: classe.titulaire || "" },
            { text: classe.complements, italics: true },
          ],
          fillColor: alt,
        }
      : { text: classe.titulaire || "", fillColor: alt };
    return [
      { text: classe.niveau || "", fillColor: alt },
      { text: effectif, fillColor: alt },
      titulaire,
      { text: classe.infos || "", fillColor: alt },
    ];
  });

  const classesTable: Content =
    classes.length > 0
      ? {
          table: {
            widths: ["auto", "auto", "*", "auto"],
            body: [
              [headCell("Niveau"), headCell("Effectif"), headCell("Titulaire"), headCell("Infos")],
              ...classRows,
            ],
          },
          layout: tableLayout,
        }
      : { text: "" };

  return {
    pageSize: "A4",
    pageMargins: [10 * MM, 10 * MM, 10 * MM, 10 * MM],
    info: { title: nom },
    defaultStyle: { font: "Roboto", fontSize: 9, color: COLORS.text },
    content: [header, cards, classesTable],
  };
}
