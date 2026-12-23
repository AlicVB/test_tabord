#!/usr/bin/env python3
"""Genere 3 maquettes de fiche ecole A4 et les rend en PNG via Playwright."""
import json
import os
from playwright.sync_api import sync_playwright

OUT = "/tmp/maquettes"
os.makedirs(OUT, exist_ok=True)

NIVEAUX = (["PS"] + ["MS"] * 2 + ["GS"] * 2 + ["CP"] * 3 + ["CE1"] * 3
           + ["CE2"] * 3 + ["CM1"] * 3 + ["CM2"] * 3)
PRENOMS = ["Camille", "Louis", "Emma", "Hugo", "Lea", "Jules", "Chloe", "Gabriel",
           "Manon", "Raphael", "Jade", "Arthur", "Louise", "Paul", "Alice", "Thomas",
           "Sarah", "Antoine", "Julie", "Nicolas"]
NOMS = ["Dubois", "Martin", "Bernard", "Thomas", "Robert", "Richard", "Petit", "Durand",
        "Leroy", "Moreau", "Simon", "Laurent", "Lefebvre", "Michel", "Garcia", "David",
        "Bertrand", "Roux", "Vincent", "Fournier"]

classes = []
for i, niv in enumerate(NIVEAUX):
    classes.append({
        "niveau": niv,
        "effectif": 22 + (i * 7) % 7,
        "titulaire": PRENOMS[i] + " " + NOMS[i],
        "complements": "M. Bernard" if i % 4 == 0 else "",
        "infos": "DEM" if i % 5 == 0 else "",
    })

E = {
    "nom": "Challex - Ecole Simone Veil",
    "rne": "010123456",
    "tel": "04 50 40 12 34",
    "adresse": "12 rue des Ecoles, 01630 Challex",
    "nb_classes": "20",
    "college": "College Jacques Prevert, Ferney-Voltaire",
    "site": "ENT : ent.challex.fr",
    "dir": "Mme Claire Dubois",
    "tel_dir": "06 12 34 56 78",
    "decharge": "Oui",
    "jours_decharge": "L, M, J",
    "adjoint": "Mme Sophie Martin",
    "ref_peac": "M. Julien Robert",
    "ref_num": "M. Karim Benali",
    "maire": "M. Pierre Lambert",
    "tel_mairie": "04 50 40 56 78",
    "mail_mairie": "mairie@challex.fr",
    "atsem": "2 ATSEM",
    "resp_scolaire": "Mme Anna Petit",
    "matin": "8h30 - 11h30",
    "am": "13h30 - 16h30",
    "recreations": "10h15-10h30 / 15h15-15h30",
}


def rows_html(pairs):
    out = []
    for label, value in pairs:
        if not value:
            continue
        out.append('<div class="row"><span class="label">' + label + '</span>'
                   '<span class="value">' + value + "</span></div>")
    return "".join(out)


def classes_table():
    trs = []
    for c in classes:
        trs.append("<tr><td>" + c["niveau"] + "</td><td>" + str(c["effectif"]) +
                   "</td><td>" + c["titulaire"] + "</td><td>" + c["complements"] +
                   "</td><td>" + c["infos"] + "</td></tr>")
    return ('<table class="classes"><thead><tr><th>Niveau</th><th>Effectif</th>'
            "<th>Titulaire</th><th>Complements</th><th>Infos</th></tr></thead><tbody>" +
            "".join(trs) + "</tbody></table>")


ECOLE_ROWS = rows_html([
    ("RNE", E["rne"]), ("Tel", E["tel"]), ("Adresse", E["adresse"]),
    ("Classes", E["nb_classes"]), ("College", E["college"]), ("Site/ENT", E["site"]),
])
DIRECTION_ROWS = rows_html([
    ("Nom", E["dir"]), ("Tel", E["tel_dir"]), ("Decharge", E["decharge"]),
    ("Jours", E["jours_decharge"]), ("Adjointe", E["adjoint"]),
    ("Ref EAC", E["ref_peac"]), ("Ref num.", E["ref_num"]),
])
MAIRIE_ROWS = rows_html([
    ("Maire", E["maire"]), ("Tel", E["tel_mairie"]), ("Mail", E["mail_mairie"]),
    ("ATSEM", E["atsem"]), ("Resp. scol.", E["resp_scolaire"]),
])
HORAIRES_ROWS = rows_html([
    ("Matin", E["matin"]), ("Apres-midi", E["am"]), ("Recreations", E["recreations"]),
])

BASE_CSS = """
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #d7d7d7; font-family: Arial, 'Liberation Sans', sans-serif; }
  .fiche { width: 210mm; margin: 0 auto; background: #fff; padding: 1cm;
           font-size: 9pt; color: #1a1a1a; }
  .row { display: flex; gap: 2mm; font-size: 8.5pt; line-height: 1.35; margin-bottom: 0.7mm; }
  .label { min-width: 20mm; flex-shrink: 0; color: rgba(0,0,0,.55); }
  .value { word-break: break-word; }
  table.classes { width: 100%; border-collapse: collapse; font-size: 8.5pt; }
  table.classes th, table.classes td { text-align: left; padding: 1mm 2mm;
    border-bottom: 0.4pt solid #e3e3e3; vertical-align: top; }
  table.classes th { color: #fff; font-weight: 600; }
  table.classes tbody tr:nth-child(even) td { background: #f4f8ff; }
"""

VARIANT_A_CSS = """
  .header { background: linear-gradient(135deg, #2f6fed, #1e54c7); color: #fff;
    border-radius: 3mm; padding: 3mm 4mm; display: flex; justify-content: space-between;
    align-items: baseline; margin-bottom: 4mm; }
  .header h1 { font-size: 15pt; }
  .header .date { font-size: 8pt; opacity: .85; white-space: nowrap; }
  .cards { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm; margin-bottom: 4mm; }
  .card { border-radius: 2.5mm; padding: 2.5mm 3mm; }
  .card h3 { font-size: 9pt; text-transform: uppercase; letter-spacing: .03em;
    margin-bottom: 1.5mm; }
  .card.ecole { background: #e8f0fe; } .card.ecole h3 { color: #1e54c7; }
  .card.direction { background: #e6f4ea; } .card.direction h3 { color: #137333; }
  .card.mairie { background: #fdeeda; } .card.mairie h3 { color: #b06000; }
  .card.horaires { background: #f3e8fd; } .card.horaires h3 { color: #7b1fa2; }
  .classes-wrap h3 { font-size: 9pt; text-transform: uppercase; color: #1e54c7;
    letter-spacing: .03em; margin-bottom: 1.5mm; }
  table.classes th { background: #2f6fed; }
"""

HTML_A = ("<!DOCTYPE html><html><head><meta charset='utf-8'><style>" + BASE_CSS +
          VARIANT_A_CSS + "</style></head><body><div class='fiche'>" +
          "<div class='header'><h1>" + E["nom"] +
          "</h1><span class='date'>Mis a jour le 20/12/2025</span></div>" +
          "<div class='cards'>" +
          "<div class='card ecole'><h3>Ecole</h3>" + ECOLE_ROWS + "</div>" +
          "<div class='card direction'><h3>Direction</h3>" + DIRECTION_ROWS + "</div>" +
          "<div class='card mairie'><h3>Mairie</h3>" + MAIRIE_ROWS + "</div>" +
          "<div class='card horaires'><h3>Horaires</h3>" + HORAIRES_ROWS + "</div>" +
          "</div>" +
          "<div class='classes-wrap'><h3>Enseignants titulaires d'une classe</h3>" +
          classes_table() + "</div></div></body></html>")

VARIANT_B_CSS = """
  .header { border-bottom: 2.5pt solid #2f6fed; padding-bottom: 2mm; margin-bottom: 4mm;
    display: flex; justify-content: space-between; align-items: baseline; }
  .header h1 { font-size: 16pt; color: #1e54c7; }
  .header .date { font-size: 8pt; color: #666; }
  .blocks { display: grid; grid-template-columns: repeat(4, 1fr); gap: 3mm; margin-bottom: 4mm; }
  .block { background: #f7f8fa; border-left: 1.6mm solid; border-radius: 0 2mm 2mm 0;
    padding: 2mm 2.5mm; }
  .block h3 { font-size: 8.5pt; text-transform: uppercase; letter-spacing: .03em;
    margin-bottom: 1.5mm; }
  .block .row { font-size: 8pt; }
  .block .label { min-width: 15mm; }
  .block.ecole { border-color: #2f6fed; } .block.ecole h3 { color: #1e54c7; }
  .block.direction { border-color: #188038; } .block.direction h3 { color: #137333; }
  .block.mairie { border-color: #e8710a; } .block.mairie h3 { color: #b06000; }
  .block.horaires { border-color: #7b1fa2; } .block.horaires h3 { color: #7b1fa2; }
  .classes-wrap h3 { font-size: 9pt; text-transform: uppercase; color: #1e54c7;
    letter-spacing: .03em; margin-bottom: 1.5mm; }
  table.classes th { background: #1e54c7; }
"""

HTML_B = ("<!DOCTYPE html><html><head><meta charset='utf-8'><style>" + BASE_CSS +
          VARIANT_B_CSS + "</style></head><body><div class='fiche'>" +
          "<div class='header'><h1>" + E["nom"] +
          "</h1><span class='date'>Mis a jour le 20/12/2025</span></div>" +
          "<div class='blocks'>" +
          "<div class='block ecole'><h3>Ecole</h3>" + ECOLE_ROWS + "</div>" +
          "<div class='block direction'><h3>Direction</h3>" + DIRECTION_ROWS + "</div>" +
          "<div class='block mairie'><h3>Mairie</h3>" + MAIRIE_ROWS + "</div>" +
          "<div class='block horaires'><h3>Horaires</h3>" + HORAIRES_ROWS + "</div>" +
          "</div>" +
          "<div class='classes-wrap'><h3>Enseignants titulaires d'une classe</h3>" +
          classes_table() + "</div></div></body></html>")

VARIANT_C_CSS = """
  .header { background: #e8f0fe; border-radius: 2.5mm; padding: 2.5mm 3.5mm;
    margin-bottom: 3mm; }
  .header h1 { font-size: 14pt; color: #1e54c7; margin-bottom: 1.5mm; }
  .pills { display: flex; gap: 2mm; flex-wrap: wrap; }
  .pill { background: #fff; border: 0.4pt solid #b9ccf5; border-radius: 5mm;
    padding: 0.8mm 3mm; font-size: 8pt; color: #1e54c7; }
  .pill b { color: #1a1a1a; font-weight: 600; }
  .blocks { display: grid; grid-template-columns: repeat(4, 1fr); gap: 2.5mm;
    margin-bottom: 3mm; }
  .block { border: 0.5pt solid #e0e0e0; border-radius: 2mm; padding: 2mm 2.5mm; }
  .block h3 { display: inline-block; color: #fff; font-size: 8pt; text-transform: uppercase;
    letter-spacing: .03em; border-radius: 1.5mm; padding: 0.8mm 2.5mm; margin-bottom: 1.5mm; }
  .block .row { font-size: 8pt; }
  .block .label { min-width: 15mm; }
  .block.ecole h3 { background: #2f6fed; }
  .block.direction h3 { background: #188038; }
  .block.mairie h3 { background: #e8710a; }
  .block.horaires h3 { background: #7b1fa2; }
  .classes-wrap h3 { display: inline-block; background: #1e54c7; color: #fff;
    font-size: 8.5pt; text-transform: uppercase; letter-spacing: .03em;
    border-radius: 1.5mm; padding: 0.8mm 2.5mm; margin-bottom: 1.5mm; }
  table.classes { font-size: 8pt; }
  table.classes th { background: #1e54c7; padding: 0.8mm 2mm; }
  table.classes td { padding: 0.7mm 2mm; }
"""

HTML_C = ("<!DOCTYPE html><html><head><meta charset='utf-8'><style>" + BASE_CSS +
          VARIANT_C_CSS + "</style></head><body><div class='fiche'>" +
          "<div class='header'><h1>" + E["nom"] + "</h1><div class='pills'>" +
          "<span class='pill'>RNE <b>" + E["rne"] + "</b></span>" +
          "<span class='pill'>Tel <b>" + E["tel"] + "</b></span>" +
          "<span class='pill'>Classes <b>" + E["nb_classes"] + "</b></span>" +
          "<span class='pill'>Mis a jour le <b>20/12/2025</b></span>" +
          "</div></div>" +
          "<div class='blocks'>" +
          "<div class='block ecole'><h3>Ecole</h3>" + ECOLE_ROWS + "</div>" +
          "<div class='block direction'><h3>Direction</h3>" + DIRECTION_ROWS + "</div>" +
          "<div class='block mairie'><h3>Mairie</h3>" + MAIRIE_ROWS + "</div>" +
          "<div class='block horaires'><h3>Horaires</h3>" + HORAIRES_ROWS + "</div>" +
          "</div>" +
          "<div class='classes-wrap'><h3>Enseignants titulaires d'une classe</h3>" +
          classes_table() + "</div></div></body></html>")

VARIANTS = {"a": HTML_A, "b": HTML_B, "c": HTML_C}
NAMES = {"a": "A - Cartes pastel", "b": "B - Bandeaux laterales", "c": "C - Tableau de bord"}

results = {}
with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1240, "height": 1754})
    for key, html in VARIANTS.items():
        path = os.path.join(OUT, "fiche-" + key + ".html")
        with open(path, "w", encoding="utf-8") as f:
            f.write(html)
        page.goto("file://" + path)
        # Hauteuteur du contenu de la fiche en mm (A4 utile avec marges 1cm = 277mm)
        height_mm = page.evaluate(
            "document.querySelector('.fiche').getBoundingClientRect().height / (96/25.4)")
        png = os.path.join(OUT, "fiche-" + key + ".png")
        page.screenshot(path=png, full_page=True)
        results[key] = {"name": NAMES[key], "height_mm": round(height_mm, 1),
                        "fits_a4": height_mm <= 297}
    browser.close()

with open(os.path.join(OUT, "results.json"), "w") as f:
    json.dump(results, f, indent=2, ensure_ascii=False)
print(json.dumps(results, indent=2, ensure_ascii=False))
