/**
 * Formulaire d'édition d'un enregistrement Grist (surimpression).
 * - ouverture : champs pré-remplis avec les valeurs du dernier chargement
 * - enregistrement explicite (bouton « Enregistrer », jamais automatique)
 * - détection de conflits : juste avant l'écriture, les valeurs distantes de
 *   la ligne sont relues et comparées à celles du dernier chargement ; si un
 *   champ a été modifié par ailleurs, rien n'est écrit et un message liste
 *   les champs en conflit
 * - création (rowId = null) et suppression via confirmDeleteRecord
 */

import { invoke } from "@tauri-apps/api/core";
import { escapeHtml, hide, showError } from "./dom";
import type { EditFieldDef } from "./editFields";
import { allPe } from "./peIndex";

export interface RecordEditContext {
  /** Table Grist cible ("T_ecoles", "T_classes", "T_PE"). */
  tableId: string;
  /** rowId Grist, ou null pour une création. */
  rowId: number | null;
  title: string;
  fields: EditFieldDef[];
  /** Valeurs connues au dernier chargement (clé = champ TS, "" si vide). */
  base: Record<string, string>;
  /** Champs imposés à la création (ex. Ecole: rowId de l'école). */
  extraFields?: Record<string, unknown>;
  /** Appelé après une écriture réussie (rafraîchissement de l'interface). */
  onSaved: () => void;
}

/** Valeur distante normalisée (même sémantique que as_string côté Rust).
 *  Les colonnes « liste » (ChoiceList / RefList) arrivent en tableaux
 *  ["L", ...valeurs] : le préfixe "L" est retiré et les doublons éliminés.
 *  Une référence vide arrive sous la forme 0 : traitée comme vide. */
function normalizeValue(value: unknown, peRef = false): string {
  if (value === null || value === undefined) {
    return "";
  }
  let text: string;
  if (Array.isArray(value)) {
    const items = value.length > 0 && value[0] === "L" ? value.slice(1) : value;
    const seen = new Set<string>();
    const parts: string[] = [];
    items.forEach((item) => {
      const part = item === null || item === undefined ? "" : String(item).trim();
      if (part !== "" && !seen.has(part)) {
        seen.add(part);
        parts.push(part);
      }
    });
    text = parts.join(",");
  } else {
    text = String(value).trim();
  }
  return peRef && text === "0" ? "" : text;
}

/** Convertit la saisie d'un champ en valeur JSON pour Grist.
 *  Un champ vide devient null (efface la valeur, y compris une référence
 *  ou une liste de choix) ; les listes partent en chaîne "L,M" (format
 *  accepté nativement par l'API Grist). */
function toGristValue(raw: string, def: EditFieldDef): unknown {
  if (def.type === "number" || def.type === "peRef") {
    return raw === "" ? null : Number(raw);
  }
  if (def.type === "choices" && raw === "") {
    return null;
  }
  return raw;
}

/** Options du menu d'enseignants (référence vers T_PE) : "Prénom Nom". */
function peRefOptions(current: string): { value: string; label: string }[] {
  const options = allPe().map((p) => ({
    value: String(p.id),
    label: [p.prenom, p.nom].filter(Boolean).join(" "),
  }));
  if (current !== "" && !options.some((option) => option.value === current)) {
    options.push({ value: current, label: `enseignant ${current}` });
  }
  return options;
}

/** Valeur initiale d'un champ pour le formulaire : une référence vide
 *  (0 dans GRIST) est traitée comme vide, et une liste de choix est
 *  réordonnée selon les choix déclarés (GRIST peut renvoyer les valeurs
 *  dans un ordre différent de celui des cases à cocher). */
function initialBaseValue(def: EditFieldDef, base: Record<string, string>): string {
  let value = base[def.key] ?? "";
  if (def.type === "peRef" && value === "0") {
    value = "";
  }
  if (def.type === "choices" && value !== "") {
    const known = new Set(def.choices ?? []);
    const tokens = value.split(",").map((t) => t.trim()).filter(Boolean);
    const ordered = (def.choices ?? []).filter((choice) => tokens.includes(choice));
    const extras = tokens.filter((token) => !known.has(token));
    return [...ordered, ...extras].join(",");
  }
  return value;
}

/** HTML d'un champ du formulaire selon son type. */
function fieldInputHtml(def: EditFieldDef, value: string): string {
  if (def.type === "textarea") {
    return `<textarea name="${def.key}" rows="3">${escapeHtml(value)}</textarea>`;
  }
  if (def.type === "number") {
    return `<input name="${def.key}" type="number" step="any" value="${escapeHtml(value)}" />`;
  }
  if (def.type === "select") {
    const options = [
      `<option value=""></option>`,
      ...(def.choices ?? []).map(
        (choice) =>
          `<option value="${escapeHtml(choice)}"${choice === value ? " selected" : ""}>${escapeHtml(choice)}</option>`,
      ),
    ].join("");
    return `<select name="${def.key}">${options}</select>`;
  }
  if (def.type === "peRef") {
    const options = [
      `<option value=""></option>`,
      ...peRefOptions(value).map(
        (option) =>
          `<option value="${option.value}"${option.value === value ? " selected" : ""}>${escapeHtml(option.label)}</option>`,
      ),
    ].join("");
    return `<select name="${def.key}">${options}</select>`;
  }
  if (def.type === "choices") {
    const selected = value.split(",").map((t) => t.trim());
    const boxes = (def.choices ?? [])
      .map((choice) => {
        const checked = selected.includes(choice) ? " checked" : "";
        return `<label class="edit-choice"><input type="checkbox" name="${def.key}" value="${escapeHtml(choice)}"${checked}/>${escapeHtml(choice)}</label>`;
      })
      .join("");
    return `<div class="edit-choices" data-field="${def.key}">${boxes}</div>`;
  }
  return `<input name="${def.key}" type="text" value="${escapeHtml(value)}" />`;
}

/** Lit la valeur saisie d'un champ dans le formulaire (cases à cocher
 *  -> valeurs cochées jointes par des virgules, format ChoiceList GRIST). */
function readFieldValue(form: HTMLFormElement, def: EditFieldDef): string {
  if (def.type === "choices") {
    const checked = form.querySelectorAll<HTMLInputElement>(
      `.edit-choices[data-field="${def.key}"] input:checked`,
    );
    return Array.from(checked)
      .map((box) => box.value)
      .join(",");
  }
  const element = form.elements.namedItem(def.key) as HTMLInputElement | HTMLTextAreaElement | null;
  return element ? element.value.trim() : "";
}

function closeEditModal(): void {
  document.getElementById("edit-overlay")?.remove();
}

function openRecordEdit(ctx: RecordEditContext): void {
  closeEditModal();
  const overlay = document.createElement("div");
  overlay.className = "edit-overlay no-print";
  overlay.id = "edit-overlay";
  const inputsHtml = ctx.fields
    .map((def) => {
      const value = initialBaseValue(def, ctx.base);
      const hint = def.hint ? `<span class="edit-hint">${escapeHtml(def.hint)}</span>` : "";
      return `<label class="edit-field"><span>${escapeHtml(def.label)}</span>${fieldInputHtml(def, value)}${hint}</label>`;
    })
    .join("");
  overlay.innerHTML = `
    <div class="edit-modal" role="dialog" aria-label="${escapeHtml(ctx.title)}">
      <button class="pe-modal-close" title="Fermer">&times;</button>
      <h2 class="pe-modal-title">${escapeHtml(ctx.title)}</h2>
      <div class="edit-error error hidden"></div>
      <form class="edit-form">${inputsHtml}
        <div class="edit-actions">
          <button type="button" class="edit-cancel">Annuler</button>
          <button type="submit" class="edit-save">Enregistrer</button>
        </div>
      </form>
    </div>`;
  document.body.appendChild(overlay);

  const form = overlay.querySelector<HTMLFormElement>(".edit-form")!;
  const errorBox = overlay.querySelector<HTMLElement>(".edit-error")!;
  const saveBtn = overlay.querySelector<HTMLButtonElement>(".edit-save")!;

  overlay.addEventListener("click", (event) => {
    if (event.target === overlay || (event.target as HTMLElement).closest(".pe-modal-close")) {
      closeEditModal();
    }
  });
  overlay.querySelector(".edit-cancel")!.addEventListener("click", closeEditModal);
  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape" && overlay.isConnected) {
        closeEditModal();
      }
    },
    { once: true },
  );

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    hide(errorBox);
    const values = new Map<string, string>();
    ctx.fields.forEach((def) => {
      values.set(def.key, readFieldValue(form, def));
    });

    saveBtn.disabled = true;
    try {
      if (ctx.rowId === null) {
        // Création : tous les champs renseignés + champs imposés (référence école…)
        const fields: Record<string, unknown> = { ...(ctx.extraFields ?? {}) };
        ctx.fields.forEach((def) => {
          const raw = values.get(def.key) ?? "";
          if (raw !== "") {
            fields[def.grist] = toGristValue(raw, def);
          }
        });
        await invoke("add_record", { tableId: ctx.tableId, fields });
        closeEditModal();
        ctx.onSaved();
        return;
      }

      // Modification : relecture des valeurs distantes pour détecter
      // les modifications concurrentes depuis le dernier chargement.
      const remote = await invoke<Record<string, unknown> | null>("get_record", {
        tableId: ctx.tableId,
        rowId: ctx.rowId,
      });
      if (!remote) {
        showError(
          errorBox,
          "La ligne n'existe plus dans GRIST (supprimée par un autre utilisateur ?). Rechargez les données.",
        );
        return;
      }
      // Comparaison insensible à l'ordre pour les listes de choix.
      const normalizedBase = (def: EditFieldDef): string => {
        const value = initialBaseValue(def, ctx.base);
        if (def.type === "choices") {
          return value.split(",").map((t) => t.trim()).filter(Boolean).sort().join(",");
        }
        return value;
      };
      const normalizedRemote = (def: EditFieldDef): string => {
        const value = normalizeValue(remote[def.grist], def.type === "peRef");
        if (def.type === "choices") {
          return value.split(",").map((t) => t.trim()).filter(Boolean).sort().join(",");
        }
        return value;
      };
      const conflicts = ctx.fields
        .filter((def) => normalizedRemote(def) !== normalizedBase(def))
        .map((def) => def.label);
      if (conflicts.length > 0) {
        showError(
          errorBox,
          "Rien n'a été enregistré : les champs suivants ont été modifiés dans GRIST depuis votre " +
            "dernier chargement, probablement par un autre utilisateur : " +
            conflicts.join(", ") +
            ". Rechargez les données (bouton ⟳) puis recommencez.",
        );
        return;
      }
      // Seuls les champs réellement modifiés sont envoyés.
      const fields: Record<string, unknown> = {};
      ctx.fields.forEach((def) => {
        const raw = values.get(def.key) ?? "";
        if (raw !== initialBaseValue(def, ctx.base)) {
          fields[def.grist] = toGristValue(raw, def);
        }
      });
      if (Object.keys(fields).length === 0) {
        closeEditModal();
        return;
      }
      await invoke("update_record", { tableId: ctx.tableId, rowId: ctx.rowId, fields });
      closeEditModal();
      ctx.onSaved();
    } catch (error) {
      showError(errorBox, `Échec de l'enregistrement : ${String(error)}`);
    } finally {
      saveBtn.disabled = false;
    }
  });
}

export { openRecordEdit };

/**
 * Demande confirmation puis supprime la ligne Grist.
 * `label` : description humaine pour la confirmation (ex. « la classe CP »).
 */
export function confirmDeleteRecord(
  tableId: string,
  rowId: number,
  label: string,
  onSaved: () => void,
): void {
  if (!window.confirm(`Confirmer la suppression de ${label} ? Cette action est définitive.`)) {
    return;
  }
  void invoke("delete_record", { tableId, rowId })
    .then(() => onSaved())
    .catch((error) => window.alert(`Échec de la suppression : ${String(error)}`));
}
