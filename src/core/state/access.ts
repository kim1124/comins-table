import type { CominsRowId } from "../model";

export function findRowIndex(state: { rowIds: readonly CominsRowId[] }, rowId: CominsRowId) {
  return state.rowIds.findIndex((id) => id === rowId);
}

export function indexCominsRows(rowIds: readonly CominsRowId[]) {
  const indexes = new Map<CominsRowId, number>();
  rowIds.forEach((rowId, index) => {
    if (!Number.isNaN(rowId) && !indexes.has(rowId)) indexes.set(rowId, index);
  });
  return indexes;
}

export function findColumn<TColumn extends { id: string }>(state: { columns: readonly TColumn[] }, columnId: string) {
  return state.columns.find((column) => column.id === columnId);
}

export function getCominsFieldPathValue(row: unknown, path: string | readonly string[]): unknown {
  if (typeof path === "string") {
    return row !== null && typeof row === "object" ? (row as Record<string, unknown>)[path] : undefined;
  }

  let value = row;
  for (const key of path) {
    if (value === null || typeof value !== "object") return undefined;
    value = (value as Record<string, unknown>)[key];
  }
  return value;
}

export function getNestedFieldValue(row: unknown, field: string): unknown {
  return getCominsFieldPathValue(row, field.split("."));
}
