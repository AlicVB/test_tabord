/**
 * Mesure de texte avec les vraies polices Roboto embarquées (via fontkit),
 * pour calculer précisément les hauteurs de cartes et largeurs de colonnes
 * des fiches PDF (pdfmake ne mesure pas avant le rendu).
 */

import { create } from "fontkit";
import type { Font } from "fontkit";
import vfsFonts from "pdfmake/build/vfs_fonts";

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

let regular: Font | null = null;
let medium: Font | null = null;
let italic: Font | null = null;

function getFont(bold: boolean, italics: boolean): Font {
  if (!regular) {
    regular = create(base64ToBytes(vfsFonts["Roboto-Regular.ttf"] as string)) as Font;
    medium = create(base64ToBytes(vfsFonts["Roboto-Medium.ttf"] as string)) as Font;
    italic = create(base64ToBytes(vfsFonts["Roboto-Italic.ttf"] as string)) as Font;
  }
  return bold ? medium! : italics ? italic! : regular!;
}

/** Hauteur d'une ligne de texte pour cette police et cette taille. */
function lineHeight(font: Font, fontSize: number): number {
  return ((font.ascent - font.descent + font.lineGap) / font.unitsPerEm) * fontSize;
}

/** Largeur d'une ligne de texte, en points PDF. */
export function measureTextWidth(text: string, fontSize: number, bold = false): number {
  const font = getFont(bold, false);
  return (font.layout(text).advanceWidth / font.unitsPerEm) * fontSize;
}

/**
 * Nombre de lignes après retour à la ligne automatique dans `maxWidth` :
 * découpage par mots, et par caractères pour un mot plus large que la ligne.
 * (Simplification : pas de césure, largeur des espaces en fin de ligne non réinitialisée.)
 */
function wrapLineCount(text: string, maxWidth: number, font: Font, fontSize: number): number {
  if (!text) return 1;
  const widthOf = (s: string) => (font.layout(s).advanceWidth / font.unitsPerEm) * fontSize;
  let lines = 1;
  let spaceLeft = maxWidth;
  const tokens = text.split(/(\s+)/).filter((t) => t.length > 0);
  for (const token of tokens) {
    const w = widthOf(token);
    if (w <= spaceLeft) {
      spaceLeft -= w;
      continue;
    }
    if (/^\s+$/.test(token)) {
      lines++;
      spaceLeft = maxWidth;
      continue;
    }
    if (w > maxWidth) {
      let remaining = token;
      while (remaining.length > 0) {
        let fit = 0;
        let acc = 0;
        while (fit < remaining.length) {
          const cw = widthOf(remaining[fit]);
          if (acc + cw > spaceLeft) break;
          acc += cw;
          fit++;
        }
        if (fit === 0) {
          lines++;
          spaceLeft = maxWidth;
          continue;
        }
        remaining = remaining.slice(fit);
        spaceLeft -= acc;
        if (remaining.length > 0) {
          lines++;
          spaceLeft = maxWidth;
        }
      }
      continue;
    }
    lines++;
    spaceLeft = maxWidth - w;
  }
  return lines;
}

/** Hauteur totale d'un texte (multi-lignes via \n) une fois replié dans `width`. */
export function measureTextHeight(
  text: string,
  width: number,
  fontSize: number,
  bold = false,
  italics = false,
): number {
  if (!text) return 0;
  const font = getFont(bold, italics);
  const lh = lineHeight(font, fontSize);
  let totalLines = 0;
  for (const segment of text.split("\n")) {
    totalLines += wrapLineCount(segment, width, font, fontSize);
  }
  return totalLines * lh;
}
