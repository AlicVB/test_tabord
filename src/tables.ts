export type SortDir = "asc" | "desc";

export interface SortSpec {
  key: string;
  dir: SortDir;
}

export interface TablePrefs {
  widths: Record<string, number>;
  sort: SortSpec | null;
}

export interface ColumnDef<T> {
  key: string;
  label: string;
  raw: (row: T) => string | null;
  html: (row: T) => string;
}

export interface TableConfig<T> {
  name: string;
  headRow: HTMLElement;
  body: HTMLElement;
  columns: ColumnDef<T>[];
  emptyMessage: string;
  activate?: (row: T) => void;
}

const PREFS_KEY = "tabord.table-prefs.v1";
const MIN_COL_WIDTH = 50;
const collator = new Intl.Collator("fr", { numeric: true, sensitivity: "base" });

type PrefsMap = Record<string, TablePrefs>;

function defaultPrefs(): TablePrefs {
  return { widths: {}, sort: null };
}

function loadPrefs(): PrefsMap {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw) as PrefsMap;
    return typeof parsed === "object" && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

let prefs: PrefsMap = loadPrefs();

function savePrefs(): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* stockage indisponible : les préférences ne sont simplement pas conservées */
  }
}

interface CellRef {
  row: number;
  col: number;
}

interface Runtime<T> {
  config: TableConfig<T>;
  data: T[];
  displayed: T[];
}

type AnyRuntime = Runtime<any>;

interface Selection {
  owner: AnyRuntime;
  anchor: CellRef;
  focus: CellRef;
}

let activeSelection: Selection | null = null;

function rectBetween(a: CellRef, b: CellRef): {
  r1: number;
  r2: number;
  c1: number;
  c2: number;
} {
  return {
    r1: Math.min(a.row, b.row),
    r2: Math.max(a.row, b.row),
    c1: Math.min(a.col, b.col),
    c2: Math.max(a.col, b.col),
  };
}

function isDataCell(el: EventTarget | null): HTMLTableCellElement | null {
  if (!(el instanceof HTMLElement)) {
    return null;
  }
  const td = el.closest("td");
  if (!(td instanceof HTMLTableCellElement) || td.dataset.rowIndex === undefined) {
    return null;
  }
  return td;
}

function cellRef(td: HTMLTableCellElement): CellRef {
  return {
    row: Number(td.dataset.rowIndex),
    col: Number(td.dataset.colIndex),
  };
}

function cellAt(runtime: AnyRuntime, row: number, col: number): HTMLTableCellElement | null {
  return runtime.config.body.querySelector<HTMLTableCellElement>(
    `td[data-row-index="${row}"][data-col-index="${col}"]`
  );
}

function applySelectionHighlight(selection: Selection): void {
  const body = selection.owner.config.body;
  body
    .querySelectorAll("td.cell-in-range, td.cell-anchor")
    .forEach((td) => td.classList.remove("cell-in-range", "cell-anchor"));
  const { r1, r2, c1, c2 } = rectBetween(selection.anchor, selection.focus);
  for (let r = r1; r <= r2; r++) {
    for (let c = c1; c <= c2; c++) {
      cellAt(selection.owner, r, c)?.classList.add("cell-in-range");
    }
  }
  cellAt(selection.owner, selection.anchor.row, selection.anchor.col)?.classList.add("cell-anchor");
}

function clearSelection(): void {
  if (!activeSelection) {
    return;
  }
  activeSelection.owner.config.body
    .querySelectorAll("td.cell-in-range, td.cell-anchor")
    .forEach((td) => td.classList.remove("cell-in-range", "cell-anchor"));
  activeSelection = null;
  hideContextMenu();
}

function startMouseSelection(runtime: AnyRuntime, td: HTMLTableCellElement, event: MouseEvent): void {
  if (event.button !== 0) {
    return;
  }
  event.preventDefault();
  clearSelection();
  activeSelection = { owner: runtime, anchor: cellRef(td), focus: cellRef(td) };
  applySelectionHighlight(activeSelection);

  const onOver = (over: MouseEvent): void => {
    if (!activeSelection) {
      return;
    }
    const target = isDataCell(over.target);
    if (target) {
      const focus = cellRef(target);
      const current = activeSelection.focus;
      if (focus.row !== current.row || focus.col !== current.col) {
        activeSelection.focus = focus;
        applySelectionHighlight(activeSelection);
      }
    }
  };

  const onUp = (): void => {
    document.removeEventListener("mouseover", onOver);
    document.removeEventListener("mouseup", onUp);
  };

  document.addEventListener("mouseover", onOver);
  document.addEventListener("mouseup", onUp);
}

function selectionTsv(): string {
  if (!activeSelection) {
    return "";
  }
  const { r1, r2, c1, c2 } = rectBetween(activeSelection.anchor, activeSelection.focus);
  const lines: string[] = [];
  for (let r = r1; r <= r2; r++) {
    const row = activeSelection.owner.displayed[r];
    if (row === undefined) {
      continue;
    }
    const columns = activeSelection.owner.config.columns;
    const cells: string[] = [];
    for (let c = c1; c <= c2; c++) {
      const column = columns[c];
      const value = column ? column.raw(row) : null;
      cells.push(value === null || value === undefined ? "" : String(value).replace(/[\t\n\r]+/g, " "));
    }
    lines.push(cells.join("\t"));
  }
  return lines.join("\n");
}

async function copyText(value: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    const textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand("copy");
    textarea.remove();
  }
}

let contextMenu: HTMLDivElement | null = null;

function ensureContextMenu(): HTMLDivElement {
  if (contextMenu) {
    return contextMenu;
  }
  contextMenu = document.createElement("div");
  contextMenu.id = "cell-context-menu";
  contextMenu.className = "context-menu hidden";
  const copyButton = document.createElement("button");
  copyButton.type = "button";
  copyButton.textContent = "Copier";
  copyButton.addEventListener("click", () => {
    if (activeSelection) {
      void copyText(selectionTsv());
    }
    hideContextMenu();
  });
  contextMenu.appendChild(copyButton);
  document.body.appendChild(contextMenu);
  return contextMenu;
}

function hideContextMenu(): void {
  contextMenu?.classList.add("hidden");
}

function openContextMenu(runtime: AnyRuntime, td: HTMLTableCellElement, event: MouseEvent): void {
  event.preventDefault();
  const ref = cellRef(td);
  if (!activeSelection || activeSelection.owner !== runtime) {
    clearSelection();
    activeSelection = { owner: runtime, anchor: ref, focus: ref };
  } else {
    const rect = rectBetween(activeSelection.anchor, activeSelection.focus);
    if (ref.row < rect.r1 || ref.row > rect.r2 || ref.col < rect.c1 || ref.col > rect.c2) {
      clearSelection();
      activeSelection = { owner: runtime, anchor: ref, focus: ref };
    }
  }
  applySelectionHighlight(activeSelection);
  const menu = ensureContextMenu();
  menu.classList.remove("hidden");
  menu.style.left = `${Math.min(event.clientX, window.innerWidth - 170)}px`;
  menu.style.top = `${Math.min(event.clientY, window.innerHeight - 50)}px`;
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    clearSelection();
    return;
  }
  if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "c") {
    return;
  }
  const target = event.target;
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  ) {
    return;
  }
  if (!activeSelection) {
    return;
  }
  event.preventDefault();
  void copyText(selectionTsv());
});

document.addEventListener("mousedown", (event) => {
  if (isDataCell(event.target)) {
    return;
  }
  if (contextMenu && contextMenu.contains(event.target as Node)) {
    return;
  }
  clearSelection();
});

function sortedValues<T>(config: TableConfig<T>, rows: T[], sort: SortSpec): T[] {
  const column = config.columns.find((col) => col.key === sort.key);
  if (!column) {
    return rows;
  }
  const factor = sort.dir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    const va = column.raw(a);
    const vb = column.raw(b);
    if (va === null && vb === null) return 0;
    if (va === null) return 1;
    if (vb === null) return -1;
    return factor * collator.compare(va, vb);
  });
}

function startResize(
  event: MouseEvent,
  th: HTMLElement,
  name: string,
  key: string,
  onChange: () => void
): void {
  event.preventDefault();
  event.stopPropagation();
  const startX = event.clientX;
  const startWidth = th.getBoundingClientRect().width;

  const onMove = (move: MouseEvent): void => {
    const width = Math.max(MIN_COL_WIDTH, startWidth + move.clientX - startX);
    th.style.width = `${Math.round(width)}px`;
  };

  const onUp = (): void => {
    document.removeEventListener("mousemove", onMove);
    document.removeEventListener("mouseup", onUp);
    const tablePrefs = prefs[name] ?? defaultPrefs();
    prefs[name] = tablePrefs;
    tablePrefs.widths[key] = Math.round(th.getBoundingClientRect().width);
    savePrefs();
    onChange();
  };

  document.addEventListener("mousemove", onMove);
  document.addEventListener("mouseup", onUp);
}

function buildHeader<T>(config: TableConfig<T>, onChange: () => void): void {
  const tablePrefs = prefs[config.name] ?? defaultPrefs();
  prefs[config.name] = tablePrefs;
  config.headRow.innerHTML = "";
  config.columns.forEach((column) => {
    const th = document.createElement("th");
    th.dataset.key = column.key;
    const width = tablePrefs.widths[column.key];
    if (width) {
      th.style.width = `${width}px`;
    }
    const label = document.createElement("span");
    label.textContent = column.label;
    th.appendChild(label);
    if (tablePrefs.sort && tablePrefs.sort.key === column.key) {
      th.classList.add("sorted");
      const arrow = document.createElement("span");
      arrow.className = "sort-arrow";
      arrow.textContent = tablePrefs.sort.dir === "asc" ? "▲" : "▼";
      th.appendChild(arrow);
    }
    const handle = document.createElement("span");
    handle.className = "col-resizer";
    handle.title = "Redimensionner la colonne";
    handle.addEventListener("mousedown", (event) => {
      startResize(event, th, config.name, column.key, onChange);
    });
    th.appendChild(handle);
    th.addEventListener("click", (event) => {
      if (event.target === handle) {
        return;
      }
      const current = tablePrefs.sort;
      if (current && current.key === column.key) {
        tablePrefs.sort = { key: column.key, dir: current.dir === "asc" ? "desc" : "asc" };
      } else {
        tablePrefs.sort = { key: column.key, dir: "asc" };
      }
      savePrefs();
      buildHeader(config, onChange);
      onChange();
    });
    config.headRow.appendChild(th);
  });
}

export function createTableController<T>(config: TableConfig<T>) {
  const runtime: Runtime<T> = { config, data: [], displayed: [] };

  const renderRows = (): void => {
    const sort = prefs[config.name]?.sort;
    const rows = sort ? sortedValues(config, runtime.data, sort) : runtime.data;
    runtime.displayed = rows;
    config.body.innerHTML = "";
    if (rows.length === 0) {
      const emptyRow = document.createElement("tr");
      emptyRow.innerHTML = `<td colspan="${config.columns.length}" class="empty">${config.emptyMessage}</td>`;
      config.body.appendChild(emptyRow);
      return;
    }
    rows.forEach((row, rowIndex) => {
      const tr = document.createElement("tr");
      tr.innerHTML = config.columns
        .map(
          (column, colIndex) =>
            `<td data-row-index="${rowIndex}" data-col-index="${colIndex}">${column.html(row)}</td>`
        )
        .join("");
      tr.querySelectorAll("td").forEach((td, colIndex) => {
        td.dataset.colIndex = String(colIndex);
        td.addEventListener("mousedown", (event) => {
          startMouseSelection(runtime as AnyRuntime, td as HTMLTableCellElement, event);
        });
        td.addEventListener("contextmenu", (event) => {
          openContextMenu(runtime as AnyRuntime, td as HTMLTableCellElement, event);
        });
      });
      if (config.activate) {
        tr.tabIndex = 0;
        tr.addEventListener("dblclick", () => config.activate?.(row));
        tr.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            config.activate?.(row);
          }
        });
      }
      config.body.appendChild(tr);
    });
  };

  const render = (): void => {
    buildHeader(config, renderRows);
    renderRows();
  };

  return {
    set(newData: T[]): void {
      runtime.data = newData;
      render();
    },
    refresh: render,
  };
}
