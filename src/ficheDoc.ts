import type {
  Column,
  Content,
  ContentText,
  CustomTableLayout,
  TableCell,
  TDocumentDefinitions,
} from "pdfmake/interfaces";
import { measureTextHeight, measureTextWidth } from "./textMeasure";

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
  liste_mails: string | null;
  /** Champs bruts éditables (les champs ci-dessus d'affichage sont
   *  pour certains des formules GRIST, en lecture seule). */
  directeur: number | null;
  college_raw: string | null;
  jours_decharge_raw: string | null;
  effectif: number | null;
}

export interface Classe {
  id: number;
  ecole: number | null;
  effectif: number | null;
  effectif_par_niveau: string | null;
  niveau: string | null;
  titulaire: string | null;
  titulaire_nom: string | null;
  titulaire_prenom: string | null;
  titulaire_jours: string | null;
  complements: string | null;
  complement_1_nom: string | null;
  complement_1_prenom: string | null;
  complement_1_jours: string | null;
  titulaire_mail: string | null;
  complement_1_mail: string | null;
  infos: string | null;
  mails: string | null;
  /** Champs bruts éditables (références T_PE = rowId, ChoiceList = "L,M"). */
  niveaux: string | null;
  titulaire2: number | null;
  titulaire_jours_raw: string | null;
  complement1: number | null;
  complement1_jours_raw: string | null;
  complement2: number | null;
  complement2_jours_raw: string | null;
}

export interface Pe {
  id: number;
  nom: string | null;
  prenom: string | null;
  mail: string | null;
  statut: string | null;
  anciennete: string | null;
  jours_travailles: string | null;
  infos: string | null;
  tuteur: string | null;
  postes: string | null;
  ecoles: string | null;
  /** Champs bruts éditables (jours_travailles d'affichage est une formule). */
  tel_perso: string | null;
  jours_travailles_raw: string | null;
}

/**
 * Construction du document PDF d'une fiche école (pdfmake).
 * La fiche est composée d'un bandeau d'en-tête (SVG dégradé avec pastilles),
 * de quatre cartes colorées (École, Horaires, Direction, Mairie) positionnées
 * en absolu, et du tableau des classes. Les hauteurs/largeurs sont calculées
 * avec les vraies polices via textMeasure.ts.
 */

const MM = 72 / 25.4;
const PAGE_W = 595.28;
const MARGIN = 10 * MM;
const CONTENT_W = PAGE_W - 2 * MARGIN;

const COLORS = {
  headerText: "#ffd865",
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

const BODY_FS = 8.5;

/** Rectangle arrondi SVG (utilisé pour le fond des cartes et des pastilles). */
function roundedRectSvg(
  x: number,
  y: number,
  w: number,
  h: number,
  rx: number,
  fill: string,
): string {
  return `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(
    2,
  )}" rx="${rx}" fill="${fill}"/>`;
}

/**
 * Bandeau d'en-tête : dégradé de bandes grises verticales découpé en
 * rectangle arrondi, plus les pastilles blanches (tél, RNE, classes)
 * dont les positions sont calculées par buildHeader.
 */
function headerSvg(w: number, h: number, pills: { x: number; y: number; w: number; h: number }[]): string {
  const pillsSvg = pills
    .map((p) => roundedRectSvg(p.x, p.y, p.w, p.h, p.h / 2, "#ffffff"))
    .join("");
  const bands = 60;
  const bandsSvg = Array.from({ length: bands }, (_, i) => {
    const t = i / (bands - 1);
    const v = Math.round(0x78 + (0x40 - 0x78) * t);
    const x = (i * w) / bands;
    const bandW = w / bands + 0.5;
    const color = `rgb(${v},${v},${v})`;
    return `<rect x="${x.toFixed(2)}" y="0" width="${bandW.toFixed(2)}" height="${h}" fill="${color}"/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><clipPath id="h"><rect width="${w}" height="${h}" rx="${3 * MM}"/></clipPath></defs><g clip-path="url(#h)">${bandsSvg}</g>${pillsSvg}</svg>`;
}

/** Fond d'une carte colorée (rectangle arrondi plein). */
function cardSvg(w: number, h: number, color: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${roundedRectSvg(0, 0, w, h, 2.5 * MM, color)}</svg>`;
}

/** Segments de texte pour une liste de téléphones cliquables (liens tel:). */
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

/** Segment de texte pour un mail cliquable (lien mailto:), ou null. */
function mailSegment(value: string | null): ContentText | null {
  if (!value) return null;
  return { text: value, link: `mailto:${value}`, color: COLORS.link };
}

interface CardRow {
  label: string;
  segments: ContentText[];
  plainText: string;
}

interface CardSpec {
  key: keyof typeof CARD_STYLES;
  title: string;
  rows: CardRow[];
}

/** Hauteur d'une ligne de carte : max(label, valeur) + marge verticale. */
function rowHeight(row: CardRow, labelWidth: number, valueWidth: number): number {
  const labelH = measureTextHeight(row.label, labelWidth, BODY_FS);
  const valueH = measureTextHeight(row.plainText, valueWidth, BODY_FS);
  return Math.max(labelH, valueH) + 0.7 * MM;
}

/**
 * Bandeau d'en-tête : calcule les positions du nom de l'école, des pastilles
 * (téléphone, RNE, nombre de classes) et de la date, puis retourne le SVG
 * de fond et les textes positionnés en absolu.
 */
function buildHeader(ecole: Ecole, classes: Classe[]): {
  svgs: Column[];
  texts: Column[];
  height: number;
} {
  const headerX = MARGIN;
  const headerY = MARGIN;
  const today = new Date().toLocaleDateString("fr-FR");
  const dateW = measureWidestLine("Mise à jour\n" + today, 8);
  const headerW = CONTENT_W - dateW - 8;
  const headerH = 40;
  const pad = 12;
  const pillH = 14;
  const pillPadX = 8;

  const nom =
    (ecole.commune || "") + " - " + (ecole.nom_complet || ecole.nom_court || `École ${ecole.id}`);
  

  const telText = (ecole.tel || "").replaceAll(" ", ".");
  const rneText = `${ecole.rne || ""}`.trim();
  const classesText = `Classes ${ecole.nb_classes || classes.length}`;
  const col3W = Math.max(
    measureWidestLine(rneText, 8) + 2 * pillPadX,
    measureWidestLine(classesText, 8) + 2 * pillPadX,
  );
  const telW = telText ? measureWidestLine(telText, 8, true) + 2 * pillPadX : 0;
  const col3X = headerX + headerW - pad - col3W;
  const telX = telText ? col3X - 8 - telW : 0;
  const nomX = headerX + pad;
  const nomW = (telText ? telX : col3X) - 8 - nomX;

  const col3H = 2 * pillH + 4;
  const col3Y = headerY + (headerH - col3H) / 2;
  const telH = telText.includes("\n") ? pillH*1.6 : pillH;
  const telY = headerY + (headerH - telH) / 2;
  

  const pillBoxes = [
    ...(telText ? [{ x: telX - headerX, y: telY - headerY, w: telW, h: telH }] : []),
    { x: col3X - headerX, y: col3Y - headerY, w: col3W, h: pillH },
    { x: col3X - headerX, y: col3Y - headerY + pillH + 4, w: col3W, h: pillH },
  ];

  const svg: Column = {
    svg: headerSvg(headerW, headerH, pillBoxes),
    width: headerW,
    height: headerH,
    absolutePosition: { x: headerX, y: headerY },
  };

  const texts: Column[] = [];
  const nomH = measureTextHeight(nom, nomW, 18, true);
  texts.push({
    text: nom,
    fontSize: 18,
    bold: true,
    color: COLORS.headerText,
    width: nomW,
    absolutePosition: { x: nomX, y: headerY + (headerH - nomH) / 2 },
  });
  if (telText) {
    texts.push({
      text: telSegments(ecole.tel, true),
      fontSize: 8,
      width: telW - 2 * pillPadX,
      absolutePosition: { x: telX + pillPadX, y: telY + (pillH - 10) / 2 },
    });
  }
  texts.push({
    text: [{ text: ecole.rne || "", bold: true }],
    fontSize: 8,
    absolutePosition: { x: col3X + pillPadX, y: col3Y + (pillH - 10) / 2 },
  });
  texts.push({
    text: [{ text: "Classes " }, { text: String(ecole.nb_classes || classes.length), bold: true }],
    fontSize: 8,
    absolutePosition: { x: col3X + pillPadX, y: col3Y + pillH + 4 + (pillH - 10) / 2 },
  });
  texts.push({
    text: [
      { text: "Mise à jour\n", italics: true, fontSize: 8 },
      { text: today, italics: true, fontSize: 8 },
    ],
    width: dateW,
    absolutePosition: { x: headerX + headerW + 8, y: headerY + (headerH - 22) / 2 },
  });

  return { svgs: [svg], texts, height: headerH };
}

/** Largeur de la plus large ligne d'un texte multi-lignes. */
function measureWidestLine(text: string, fontSize: number, bold = false): number {
  return Math.max(...text.split("\n").map((l) => measureTextWidth(l, fontSize, bold)));
}

/**
 * Construit une carte : fond SVG coloré, titre, puis lignes
 * label / valeur sur deux colonnes (hauteurs calculées par rowHeight).
 */
function buildCard(
  spec: CardSpec,
  x: number,
  y: number,
  w: number,
  labelW: number,
): { svg: Column; texts: Column[]; height: number } {
  const style = CARD_STYLES[spec.key];
  const padX = 3 * MM;
  const padY = 2.5 * MM;
  const gap = 2 * MM;
  const valueW = w - 2 * padX - labelW - gap;
  const titleH = 9 * 1.2 + 1.5 * MM;

  const heights = spec.rows.map((r) => rowHeight(r, labelW, valueW));
  const height = padY * 2 + titleH + heights.reduce((a, b) => a + b, 0);

  const svg: Column = {
    svg: cardSvg(w, height, style.bg),
    width: w,
    height,
    absolutePosition: { x, y },
  };

  const texts: Column[] = [
    {
      text: spec.title.toUpperCase(),
      fontSize: 9,
      color: style.title,
      absolutePosition: { x: x + padX, y: y + padY },
    },
  ];
  let rowY = y + padY + titleH;
  spec.rows.forEach((row, i) => {
    if (row.segments.length === 0) return;
    texts.push({
      columns: [
        { text: row.label, width: labelW, color: COLORS.label, fontSize: BODY_FS },
        { text: row.segments, width: valueW, fontSize: BODY_FS },
      ],
      columnGap: gap,
      width: w - 2 * padX,
      absolutePosition: { x: x + padX, y: rowY },
    });
    rowY += heights[i];
  });

  return { svg, texts, height };
}

const tableLayout: CustomTableLayout = {
  hLineWidth: () => 0.4,
  vLineWidth: () => 0,
  hLineColor: () => COLORS.tableBorder,
  paddingLeft: () => 2 * MM,
  paddingRight: () => 2 * MM,
  paddingTop: () => 1 * MM,
  paddingBottom: () => 1 * MM,
};

export interface FicheParts {
  svgs: Column[];
  texts: Column[];
  table: Content;
}

/**
 * Assemble tous les éléments d'une fiche : en-tête, les 4 cartes en grille
 * 2×2 (hauteurs alignées par ligne), et le tableau des classes (niveau,
 * effectif, titulaire + complément, infos).
 */
export function buildFicheParts(ecole: Ecole, classes: Classe[]): FicheParts {
  const header = buildHeader(ecole, classes);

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
  const plain = (segments: ContentText[]): string =>
    segments.map((s) => ("text" in s ? String(s.text) : "")).join("");

  const specs: CardSpec[] = [
    {
      key: "ecole",
      title: "École",
      rows: [
        { label: "Mail", segments: mailEcole ? [mailEcole] : [], plainText: mailEcole ? String(mailEcole.text) : "" },
        { label: "Adresse", segments: ecole.adresse ? [{ text: ecole.adresse }] : [], plainText: ecole.adresse || "" },
        { label: "Collège", segments: ecole.college ? [{ text: ecole.college }] : [], plainText: ecole.college || "" },
        { label: "Site web", segments: ecole.site_web ? [{ text: ecole.site_web }] : [], plainText: ecole.site_web || "" },
      ],
    },
    {
      key: "horaires",
      title: "Horaires",
      rows: [
        { label: "Matin", segments: ecole.horaires_matin ? [{ text: ecole.horaires_matin }] : [], plainText: ecole.horaires_matin || "" },
        { label: "Après-midi", segments: ecole.horaire_am ? [{ text: ecole.horaire_am }] : [], plainText: ecole.horaire_am || "" },
        { label: "Récréations", segments: ecole.recreations ? [{ text: ecole.recreations }] : [], plainText: ecole.recreations || "" },
      ],
    },
    {
      key: "direction",
      title: "Direction",
      rows: [
        { label: "Nom", segments: dirNom ? [{ text: dirNom }] : [], plainText: dirNom || "" },
        { label: "Tél", segments: telSegments(ecole.tel_dir), plainText: plain(telSegments(ecole.tel_dir)) },
        { label: "Adjoint(e)", segments: ecole.adjoint ? [{ text: ecole.adjoint }] : [], plainText: ecole.adjoint || "" },
        { label: "Réf. EAC / Num", segments: refCombo ? [{ text: refCombo }] : [], plainText: refCombo || "" },
      ],
    },
    {
      key: "mairie",
      title: "Mairie",
      rows: [
        { label: "Maire", segments: ecole.maire ? [{ text: ecole.maire }] : [], plainText: ecole.maire || "" },
        { label: "Resp. scolaire", segments: ecole.resp_scolaire ? [{ text: ecole.resp_scolaire }] : [], plainText: ecole.resp_scolaire || "" },
        { label: "Tél / mail", segments: telMailMairie, plainText: plain(telMailMairie) },
        { label: "ATSEM", segments: ecole.atsem ? [{ text: ecole.atsem }] : [], plainText: ecole.atsem || "" },
      ],
    },
  ];

  const cardW = (CONTENT_W - 3 * MM) / 2;
  const cardsY0 = MARGIN + header.height + 4 * MM;
  const padX = 3 * MM;
  const allLabels = specs.flatMap((s) => s.rows.map((r) => r.label));
  const maxLabelW = Math.max(...allLabels.map((l) => measureTextWidth(l, BODY_FS)));
  const labelW = Math.min(Math.max(20 * MM, maxLabelW + 2), 32 * MM);
  const valueW = cardW - 2 * padX - labelW - 2 * MM;
  const titleH = 9 * 1.2 + 1.5 * MM;
  const cardHeight = (spec: CardSpec): number =>
    2 * (2.5 * MM) +
    titleH +
    spec.rows.reduce((acc, r) => acc + rowHeight(r, labelW, valueW), 0);

  const hEcole = cardHeight(specs[0]);
  const hHoraires = cardHeight(specs[1]);
  const hDirection = cardHeight(specs[2]);
  const hMairie = cardHeight(specs[3]);
  const row1H = Math.max(hEcole, hHoraires);
  const row2H = Math.max(hDirection, hMairie);

  const positions = [
    { spec: specs[0], x: MARGIN, y: cardsY0, h: row1H },
    { spec: specs[1], x: MARGIN + cardW + 3 * MM, y: cardsY0, h: row1H },
    { spec: specs[2], x: MARGIN, y: cardsY0 + row1H + 3 * MM, h: row2H },
    { spec: specs[3], x: MARGIN + cardW + 3 * MM, y: cardsY0 + row1H + 3 * MM, h: row2H },
  ];

  const svgs: Column[] = [...header.svgs];
  const texts: Column[] = [...header.texts];
  positions.forEach((pos) => {
    const built = buildCard(pos.spec, pos.x, pos.y, cardW, labelW);
    svgs.push(built.svg);
    texts.push(...built.texts);
  });

  const cardsBottom = cardsY0 + row1H + 3 * MM + row2H;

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
          margin: [0, cardsBottom + 4 * MM - MARGIN, 0, 0],
        }
      : { text: "" };

  return { svgs, texts, table: classesTable };
}

const BASE_DOC = {
  pageSize: "A4" as const,
  pageMargins: [MARGIN, MARGIN, MARGIN, MARGIN] as [number, number, number, number],
  defaultStyle: { font: "Roboto", fontSize: 9, color: COLORS.text },
};

/** Définition du document PDF pour une seule école. */
export function buildFicheDocDefinition(ecole: Ecole, classes: Classe[]): TDocumentDefinitions {
  const parts = buildFicheParts(ecole, classes);
  const nom =
    (ecole.commune || "") + " - " + (ecole.nom_complet || ecole.nom_court || `École ${ecole.id}`);
  return {
    ...BASE_DOC,
    info: { title: nom },
    background: (currentPage) => (currentPage === 1 ? parts.svgs : null),
    content: [...parts.texts, parts.table],
  };
}

/** Définition du document PDF regroupant toutes les écoles (une page par fiche). */
export function buildAllFichesDocDefinition(
  ecoles: Ecole[],
  classesByEcole: Map<number, Classe[]>,
): TDocumentDefinitions {
  const content: Column[] = [];
  ecoles.forEach((ecole, index) => {
    const classes = classesByEcole.get(ecole.id) ?? [];
    const parts = buildFicheParts(ecole, classes);
    if (index > 0) {
      content.push({ text: "", pageBreak: "before" } as Column);
    }
    content.push(...parts.svgs, ...parts.texts, parts.table);
  });
  return {
    ...BASE_DOC,
    info: { title: "Fiches écoles" },
    content,
  };
}
