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

function getFieldValue(row: object, key: string): unknown {
  return key === "__proto__" && !Object.hasOwn(row, key)
    ? undefined
    : (row as Record<string, unknown>)[key];
}

export function getCominsFieldPathValue(row: unknown, path: string | readonly string[]): unknown {
  if (typeof path === "string") {
    return row !== null && typeof row === "object" ? getFieldValue(row, path) : undefined;
  }

  let value = row;
  for (const key of path) {
    if (value === null || typeof value !== "object") return undefined;
    value = getFieldValue(value, key);
  }
  return value;
}

/** Reads `field` paths with a one-slot cache: the parsed path is reused only while the field string is unchanged. */
export function createCominsFieldPathReader() {
  let hasPath = false;
  let cachedField = "";
  let cachedPath: readonly string[] = [];
  return (row: unknown, field: string): unknown => {
    if (!hasPath || field !== cachedField) {
      cachedPath = field.split(".");
      cachedField = field;
      hasPath = true;
    }
    return getCominsFieldPathValue(row, cachedPath);
  };
}

export function getNestedFieldValue(row: unknown, field: string): unknown {
  return getCominsFieldPathValue(row, field.split("."));
}
