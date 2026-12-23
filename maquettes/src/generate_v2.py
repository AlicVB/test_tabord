#!/usr/bin/env python3
"""Variantes A2 (demande utilisateur) et A3 (alternative 4 colonnes)."""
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
    "dir": "Mme Claire DUBOIS",
    "tel_dir": "06 12 34 56 78",
    "jours_decharge": "L-M-J",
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


# Carte Ecole allegee : RNE / Tel / Classes remontent dans les pastilles d'en-tete
ECOLE_ROWS = rows_html([
    ("Adresse", E["adresse"]), ("College", E["college"]), ("Site/ENT", E["site"]),
])
# Direction : nom + jours de decharge combines, lignes "Decharge" et "Jours" supprimees
DIRECTION_ROWS = rows_html([
    ("Nom", E["dir"] + " (" + E["jours_decharge"] + ")"),
    ("Tel", E["tel_dir"]),
    ("Adjointe", E["adjoint"]),
    ("Ref EAC", E["ref_peac"]),
    ("Ref num.", E["ref_num"]),
])
MAIRIE_ROWS = rows_html([
    ("Maire", E["maire"]), ("Tel", E["tel_mairie"]), ("Mail", E["mail_mairie"]),
    ("ATSEM", E["atsem"]), ("Resp. scol.", E["resp_scolaire"]),
])
HORAIRES_ROWS = rows_html([
    ("Matin", E["matin"]), ("Apres-midi", E["am"]), ("Recreations", E["recreations"]),
])

PILLS = ('<div class="pills">'
         '<span class="pill">RNE <b>' + E["rne"] + "</b></span>" +
         '<span class="pill">Tel <b>' + E["tel"] + "</b></span>" +
         '<span class="pill">Classes <b>' + E["nb_classes"] + "</b></span>" +
         '<span class="pill">Mis a jour le <b>20/12/2025</b></span>' +
         "</div>")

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
  table.classes th { color: #fff; font-weight: 600; background: #2f6fed; }
  table.classes tbody tr:nth-child(even) td { background: #f4f8ff; }
  .classes-wrap h3 { font-size: 9pt; text-transform: uppercase; color: #1e54c7;
    letter-spacing: .03em; margin-bottom: 1.5mm; }
"""

HEADER_CSS = """
  .header { background: linear-gradient(135deg, #2f6fed, #1e54c7); color: #fff;
    border-radius: 3mm; padding: 3mm 4mm; margin-bottom: 4mm; }
  .header h1 { font-size: 15pt; margin-bottom: 2mm; }
  .pills { display: flex; gap: 2mm; flex-wrap: wrap; }
  .pill { background: rgba(255,255,255,.95); border-radius: 5mm; padding: 0.8mm 3mm;
    font-size: 8pt; color: #1e54c7; }
  .pill b { color: #1a1a1a; font-weight: 600; }
"""

CARD_CSS = """
  .card h3 { font-size: 9pt; text-transform: uppercase; letter-spacing: .03em;
    margin-bottom: 1.5mm; }
  .card.ecole { background: #e8f0fe; } .card.ecole h3 { color: #1e54c7; }
  .card.direction { background: #e6f4ea; } .card.direction h3 { color: #137333; }
  .card.mairie { background: #fdeeda; } .card.mairie h3 { color: #b06000; }
  .card.horaires { background: #f3e8fd; } .card.horaires h3 { color: #7b1fa2; }
"""

# ---------- A2 : cartes pastel 2x2, ordre Ecole|Horaires / Direction|Mairie ----------
CSS_A2 = BASE_CSS + HEADER_CSS + CARD_CSS + """
  .cards { display: grid; grid-template-columns: 1fr 1fr; gap: 3mm; margin-bottom: 4mm; }
  .card { border-radius: 2.5mm; padding: 2.5mm 3mm; }
"""

HTML_A2 = ("<!DOCTYPE html><html><head><meta charset='utf-8'><style>" + CSS_A2 +
           "</style></head><body><div class='fiche'>" +
           "<div class='header'><h1>" + E["nom"] + "</h1>" + PILLS + "</div>" +
           "<div class='cards'>" +
           "<div class='card ecole'><h3>Ecole</h3>" + ECOLE_ROWS + "</div>" +
           "<div class='card horaires'><h3>Horaires / Recreations</h3>" + HORAIRES_ROWS + "</div>" +
           "<div class='card direction'><h3>Direction</h3>" + DIRECTION_ROWS + "</div>" +
           "<div class='card mairie'><h3>Mairie</h3>" + MAIRIE_ROWS + "</div>" +
           "</div>" +
           "<div class='classes-wrap'><h3>Enseignants titulaires d'une classe</h3>" +
           classes_table() + "</div></div></body></html>")

# ---------- A3 : alternative, cartes pastel sur UNE rangée de 4 colonnes ----------
CSS_A3 = BASE_CSS + HEADER_CSS + CARD_CSS + """
  .cards { display: grid; grid-template-columns: repeat(4, 1fr); gap: 2.5mm;
    margin-bottom: 4mm; }
  .card { border-radius: 2.5mm; padding: 2mm 2.5mm; }
  .card .row { font-size: 8pt; }
  .card .label { min-width: 14mm; }
  .card h3 { font-size: 8.5pt; }
"""

HTML_A3 = ("<!DOCTYPE html><html><head><meta charset='utf-8'><style>" + CSS_A3 +
           "</style></head><body><div class='fiche'>" +
           "<div class='header'><h1>" + E["nom"] + "</h1>" + PILLS + "</div>" +
           "<div class='cards'>" +
           "<div class='card ecole'><h3>Ecole</h3>" + ECOLE_ROWS + "</div>" +
           "<div class='card direction'><h3>Direction</h3>" + DIRECTION_ROWS + "</div>" +
           "<div class='card mairie'><h3>Mairie</h3>" + MAIRIE_ROWS + "</div>" +
           "<div class='card horaires'><h3>Horaires</h3>" + HORAIRES_ROWS + "</div>" +
           "</div>" +
           "<div class='classes-wrap'><h3>Enseignants titulaires d'une classe</h3>" +
           classes_table() + "</div></div></body></html>")

VARIANTS = {"a2": HTML_A2, "a3": HTML_A3}
NAMES = {"a2": "A2 - Cartes pastel + pastilles (2x2)", "a3": "A3 - Cartes pastel 4 colonnes"}

results = {}
with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1240, "height": 1754})
    for key, html in VARIANTS.items():
        path = os.path.join(OUT, "fiche-" + key + ".html")
        with open(path, "w", encoding="utf-8") as f:
            f.write(html)
        page.goto("file://" + path)
        height_mm = page.evaluate(
            "document.querySelector('.fiche').getBoundingClientRect().height / (96/25.4)")
        overflow = page.evaluate(
            "document.querySelector('.fiche').scrollWidth > document.querySelector('.fiche').clientWidth")
        page.screenshot(path=os.path.join(OUT, "fiche-" + key + ".png"), full_page=True)
        results[key] = {"name": NAMES[key], "height_mm": round(height_mm, 1),
                        "overflow_x": overflow, "fits_a4": height_mm <= 297}
    browser.close()

print(json.dumps(results, indent=2, ensure_ascii=False))
