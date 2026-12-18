import type {
  CominsTableState, CominsRowId, CominsTableRuntimeColumn, CominsCopiedRow, CominsPasteRowOptions,
  CominsCellAddress, CominsCellRange, CominsCopiedCellRange, CominsCopiedCellRangeCell, CominsFillCellRangeOptions,
} from "../model";
import { defaultGetRowId, withRows } from "../state/table";
import { findRowIndex, getNestedFieldValue, indexCominsRows } from "../state/access";
import { getCominsVisibleColumns } from "../layout/columns";
import { getCellRangeBounds } from "../selection/state";
import { parseCominsClipboardText, MAX_CLIPBOARD_CELLS } from "../../clipboard-text";
import { canUseCellClipboard, createCellComponentParams, setNestedFieldValue } from "./cells";

function assignGeneratedRowId<TData>(row: TData, rowId: CominsRowId) {
  if (row && typeof row === "object" && "id" in row) {
    return { ...row, id: rowId } as TData;
  }

  return row;
}

function isPlainDataRow(row: unknown): row is object {
  if (!row || typeof row !== "object") {
    return false;
  }
  const prototype = Object.getPrototypeOf(row);
  return (prototype === Object.prototype || prototype === null) && Reflect.ownKeys(row).every((key) => {
    const field = Object.getOwnPropertyDescriptor(row, key);
    return field?.enumerable && "value" in field;
  });
}

function resolvePastedRowId<TData>(
  state: CominsTableState<TData>, row: TData, index: number, rowId: CominsRowId,
) {
  if (state.getRowId === defaultGetRowId) {
    return assignGeneratedRowId(row, rowId);
  }
  let currentId: CominsRowId;
  try {
    currentId = state.getRowId(row, index);
  } catch {
    return undefined;
  }
  if (currentId === rowId) {
    return row;
  }
  if (!isPlainDataRow(row)) {
    return undefined;
  }

  // A getter cannot identify a writable field on its own. Test matching fields
  // against the requested identity and decline ambiguous assignments.
  let resolved: TData | undefined;
  for (const key of Reflect.ownKeys(row)) {
    if (Object.getOwnPropertyDescriptor(row, key)?.value !== currentId) {
      continue;
    }

    try {
      const candidate = { __proto__: Object.getPrototypeOf(row), ...row, [key]: rowId };
      if (state.getRowId(candidate, index) !== rowId) {
        continue;
      }
      if (resolved !== undefined) {
        return undefined;
      }
      resolved = candidate;
    } catch {
      // A speculative assignment may violate the application's row shape.
      continue;
    }
  }
  return resolved;
}

function withUniquePastedRows<TData>(state: CominsTableState<TData>, rows: TData[]) {
  const next = withRows(state, rows);
  return new Set(next.rowIds).size === next.rowIds.length ? next : state;
}

function createCopiedRowId(existingIds: readonly CominsRowId[], sourceRowId: CominsRowId) {
  if (typeof sourceRowId === "number") {
    const ids = new Set(existingIds);
    let nextId = Number.isSafeInteger(sourceRowId) && sourceRowId < Number.MAX_SAFE_INTEGER
      ? sourceRowId + 1
      : 0;
    while (ids.has(nextId)) {
      nextId = nextId === Number.MAX_SAFE_INTEGER ? 0 : nextId + 1;
    }
    return nextId;
  }

  let index = 1;
  let nextId = `${sourceRowId}-copy-${index}`;
  const ids = new Set(existingIds.map(String));

  while (ids.has(nextId)) {
    index += 1;
    nextId = `${sourceRowId}-copy-${index}`;
  }

  return nextId;
}

export function copyCominsRow<TData>(state: CominsTableState<TData>, rowId: CominsRowId): CominsCopiedRow<TData> {
  const row = state.rows[findRowIndex(state, rowId)];

  if (row === undefined) {
    throw new Error(`Cannot copy missing row: ${String(rowId)}`);
  }

  return {
    kind: "row",
    row,
    text: JSON.stringify(row),
  };
}

export function pasteCominsRow<TData>(
  state: CominsTableState<TData>,
  copied: CominsCopiedRow<TData>,
  options: CominsPasteRowOptions<TData>,
) {
  const usesDefaultRowId = state.getRowId === defaultGetRowId;
  if (options.mode === "append") {
    const rowId = options.getNewRowId?.(copied.row);
    const row = rowId === undefined ? copied.row : resolvePastedRowId(state, copied.row, state.rows.length, rowId);
    return row === undefined ? state : withUniquePastedRows(state, [...state.rows, row]);
  }

  const targetIndex = findRowIndex(state, options.targetRowId);
  if (targetIndex < 0) {
    return state;
  }

  if (options.mode === "insert-after") {
    const insertionIndex = targetIndex + 1;
    let rowId = options.getPastedRowId?.(copied.row);
    if (rowId === undefined) {
      const sourceRowId = state.getRowId(copied.row, targetIndex);
      if (!usesDefaultRowId && state.getRowId(copied.row, insertionIndex) !== sourceRowId) {
        // Positional IDs can be assigned by the getter without rewriting the row.
        const rows = [...state.rows];
        rows.splice(insertionIndex, 0, copied.row);
        const inserted = withUniquePastedRows(state, rows);
        if (inserted !== state) return inserted;
      }
      rowId = createCopiedRowId(state.rowIds, usesDefaultRowId ? String(sourceRowId) : sourceRowId);
    }
    const row = resolvePastedRowId(state, copied.row, insertionIndex, rowId);
    if (row === undefined) {
      return state;
    }
    const rows = [...state.rows];
    rows.splice(insertionIndex, 0, row);
    return withUniquePastedRows(state, rows);
  }

  const target = state.rows[targetIndex]!;
  if (!usesDefaultRowId && (!isPlainDataRow(target) || !isPlainDataRow(copied.row))) {
    return state;
  }
  const patch = usesDefaultRowId ? assignGeneratedRowId(copied.row, options.targetRowId) : copied.row;
  const merged = { __proto__: usesDefaultRowId ? Object.prototype : Object.getPrototypeOf(target), ...target, ...patch };
  const row = usesDefaultRowId ? merged : resolvePastedRowId(state, merged, targetIndex, options.targetRowId);
  if (row === undefined) {
    return state;
  }
  const rows = [...state.rows];
  rows[targetIndex] = row;
  return withUniquePastedRows(state, rows);
}

export function copyCominsCellRange<TData>(
  state: CominsTableState<TData>,
  range: CominsCellRange | null = state.selection.range,
  rowIds: readonly CominsRowId[] = state.rowIds,
): CominsCopiedCellRange | null {
  if (!range) {
    return null;
  }

  const bounds = getCellRangeBounds(state, range, rowIds);

  if (!bounds) {
    return null;
  }

  const copiedRows: CominsCopiedCellRangeCell[][] = [];
  const rowIndexes = indexCominsRows(state.rowIds);

  for (let rowIndex = bounds.rowStart; rowIndex <= bounds.rowEnd; rowIndex += 1) {
    const rowId = bounds.rowIds[rowIndex];
    const dataIndex = rowId === undefined ? -1 : rowIndexes.get(rowId) ?? -1;
    const row = state.rows[dataIndex];
    const copiedCells: CominsCopiedCellRangeCell[] = [];

    for (let columnIndex = bounds.columnStart; columnIndex <= bounds.columnEnd; columnIndex += 1) {
      const column = bounds.visibleColumns[columnIndex];

      if (row === undefined || rowId === undefined || !column || !canUseCellClipboard(state, row, rowId, column, "copy", dataIndex)) {
        copiedCells.push(null);
        continue;
      }

      const value = getNestedFieldValue(row, column.field);
      copiedCells.push({
        columnId: column.id,
        text: value == null ? "" : String(value),
        value,
      });
    }

    copiedRows.push(copiedCells);
  }

  return {
    kind: "cell-range",
    rows: copiedRows,
    text: copiedRows.map((row) => row.map((cell) => cell?.text ?? "").join("\t")).join("\n"),
  };
}

export function pasteCominsCellRange<TData>(
  state: CominsTableState<TData>,
  target: CominsCellAddress,
  copied: CominsCopiedCellRange | null,
  rowIds: readonly CominsRowId[] = state.rowIds,
) {
  if (!copied) {
    return state;
  }

  const visibleColumns = getCominsVisibleColumns(state);
  const targetRowIndex = rowIds.indexOf(target.rowId);
  const targetColumnIndex = visibleColumns.findIndex((column) => column.id === target.columnId);
  const rows = [...state.rows];

  if (targetRowIndex < 0 || targetColumnIndex < 0) {
    return state;
  }

  let changed = false;
  const rowIndexes = indexCominsRows(state.rowIds);

  copied.rows.forEach((copiedRow, rowOffset) => {
    const rowId = rowIds[targetRowIndex + rowOffset];
    const rowIndex = rowId === undefined ? -1 : rowIndexes.get(rowId) ?? -1;
    const row = rows[rowIndex];

    if (row === undefined || rowId === undefined) {
      return;
    }

    copiedRow.forEach((copiedCell, columnOffset) => {
      const column = visibleColumns[targetColumnIndex + columnOffset];

      if (!copiedCell || !column || !canUseCellClipboard(state, row, rowId, column, "paste", rowIndex)) {
        return;
      }

      rows[rowIndex] = setNestedFieldValue(rows[rowIndex]!, column.field, copiedCell.value);
      changed = true;
    });
  });

  return changed ? withRows(state, rows) : state;
}

export function pasteCominsText<TData>(
  state: CominsTableState<TData>,
  target: CominsCellAddress,
  text: string,
  rowIds: readonly CominsRowId[] = state.rowIds,
) {
  const matrix = parseCominsClipboardText(text);
  const columns = getCominsVisibleColumns(state);
  const firstRow = rowIds.indexOf(target.rowId), firstColumn = columns.findIndex(column => column.id === target.columnId);
  if (firstRow < 0 || firstColumn < 0) return state;
  return applyClipboardMatrix(state, rowIds, firstRow, firstColumn, matrix.length,
    matrix.reduce((max, row) => Math.max(max, row.length), 0), (rowOffset, columnOffset, column, row, rowId, rowIndex) => {
      const value = matrix[rowOffset]?.[columnOffset];
      if (value === undefined) return null;
      const params = createCellComponentParams(state, row, rowId, column, rowIndex);
      return { value: column.cell?.parseClipboard ? column.cell.parseClipboard({ ...params, text: value }) : value };
    });
}

// Text and Fill resolve duplicate IDs to the last row, unlike selection copy.
function indexClipboardRows(ids: readonly CominsRowId[]) {
  const indexes = new Map<CominsRowId, number>();
  ids.forEach((id, index) => indexes.set(id, index));
  return indexes;
}

function applyClipboardMatrix<TData>(
  state: CominsTableState<TData>, rowIds: readonly CominsRowId[], rowStart: number, columnStart: number,
  height: number, width: number,
  read: (rowOffset: number, columnOffset: number, column: CominsTableRuntimeColumn<TData>, row: TData, rowId: CominsRowId, rowIndex: number) => { value: unknown } | null,
  sourceIndexes?: ReadonlyMap<CominsRowId, number>,
) {
  if (height * width > MAX_CLIPBOARD_CELLS) throw new Error("Clipboard exceeds 100000 cells.");
  const columns = getCominsVisibleColumns(state);
  const indexes = sourceIndexes ?? indexClipboardRows(state.rowIds);
  let rows: TData[] | undefined;
  for (let y = 0; y < height && rowStart + y < rowIds.length; y++) {
    const rowId = rowIds[rowStart + y]!;
    const index = indexes.get(rowId), row = index === undefined ? undefined : state.rows[index];
    if (index === undefined || row === undefined) continue;
    for (let x = 0; x < width && columnStart + x < columns.length; x++) {
      const column = columns[columnStart + x]!;
      if (!canUseCellClipboard(state, row, rowId, column, "paste", index)) continue;
      const cell = read(y, x, column, row, rowId, index);
      if (!cell || Object.is(getNestedFieldValue((rows ?? state.rows)[index], column.field), cell.value)) continue;
      rows ??= [...state.rows];
      rows[index] = setNestedFieldValue(rows[index]!, column.field, cell.value);
    }
  }
  // Parsing and guards finish before publishing any changes; a thrown parser is atomic.
  return rows ? withRows(state, rows) : state;
}

export function fillCominsCellRange<TData>(
  state: CominsTableState<TData>,
  { source, target }: CominsFillCellRangeOptions,
  rowIds: readonly CominsRowId[] = state.rowIds,
) {
  const sourceRange = "anchor" in source ? source : { anchor: source, focus: source };
  const from = getCellRangeBounds(state, sourceRange, rowIds), to = getCellRangeBounds(state, target, rowIds);
  if (!from || !to) return state;
  const height = from.rowEnd - from.rowStart + 1, width = from.columnEnd - from.columnStart + 1;
  if (height * width > MAX_CLIPBOARD_CELLS) throw new Error("Clipboard exceeds 100000 cells.");
  const indexes = indexClipboardRows(state.rowIds);
  const pattern = Array.from({ length: height }, (_, y) => {
    const id = rowIds[from.rowStart + y]!, index = indexes.get(id), row = index === undefined ? undefined : state.rows[index];
    return Array.from({ length: width }, (_, x) => {
      const column = from.visibleColumns[from.columnStart + x]!;
      return row === undefined || !canUseCellClipboard(state, row, id, column, "copy", index)
        ? null : { value: getNestedFieldValue(row, column.field) };
    });
  });
  const mod = (value: number, size: number) => ((value % size) + size) % size;
  return applyClipboardMatrix(state, rowIds, to.rowStart, to.columnStart,
    to.rowEnd - to.rowStart + 1, to.columnEnd - to.columnStart + 1,
    (y, x, column, row, rowId, rowIndex) => {
      const cell = pattern[mod(to.rowStart + y - from.rowStart, height)]![mod(to.columnStart + x - from.columnStart, width)]!;
      if (cell && !Object.is(getNestedFieldValue(row, column.field), cell.value) && column.cell?.validateFill) {
        const params = createCellComponentParams(state, row, rowId, column, rowIndex);
        if (column.cell.validateFill({ ...params, value: cell.value }) === false) {
          throw new Error(`Fill rejected for column "${column.id}".`);
        }
      }
      return cell;
    }, indexes);
}
