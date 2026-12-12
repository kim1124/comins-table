import { describe, expect, it } from "vitest";

import {
  copyCominsRow as copyCoreRow,
  createCominsTableState as createCoreState,
  pasteCominsRow as pasteCoreRow,
} from "../src/core";
import {
  copyCominsCell,
  copyCominsCellRange,
  copyCominsRow,
  createCominsTableState,
  fillCominsCellRange,
  pasteCominsCell,
  pasteCominsCellRange,
  pasteCominsRow,
  queryCominsRows,
  selectCellRange,
} from "../src";

type PersonRow = {
  age: number;
  id: string;
  locked: string;
  name: string;
};

const rows: PersonRow[] = [
  { age: 31, id: "a", locked: "A-lock", name: "Alpha" },
  { age: 42, id: "b", locked: "B-lock", name: "Beta" },
  { age: 27, id: "c", locked: "C-lock", name: "Gamma" },
];

const columns = [
  { field: "name", label: "Name" },
  { field: "age", label: "Age" },
  { cell: { props: { copyable: false, pasteable: false } }, field: "locked", label: "Locked" },
] as const;

function createState() {
  return createCominsTableState<PersonRow>({
    columns,
    getRowId: (row) => row.id,
    rows,
  });
}

describe("comins-table clipboard core", () => {
  it("generates unique numeric paste IDs without changing the source field type", () => {
    const state = createCoreState({
      columns: [{ field: "code" }],
      getRowId: (row) => row.code,
      rows: [{ code: 7, label: "Alpha" }, { code: 8, label: "Beta" }],
    });
    const copied = copyCoreRow(state, 7);
    const inserted = pasteCoreRow(state, copied, { mode: "insert-after", targetRowId: 7 });
    const repeated = pasteCoreRow(inserted, copied, { mode: "insert-after", targetRowId: 7 });

    expect(inserted.rowIds).toEqual([7, 9, 8]);
    expect(inserted.rows[1]).toEqual({ code: 9, label: "Alpha" });
    expect(repeated.rowIds).toEqual([7, 10, 9, 8]);
    expect(state.rows[0]?.code).toBe(7);
  });

  it("inserts and appends rows whose custom ID comes from the index", () => {
    const state = createCoreState({
      columns: [{ field: "label" }],
      getRowId: (_row, index) => index,
      rows: [{ id: "business-a", label: "Alpha" }, { id: "business-b", label: "Beta" }],
    });
    const copied = copyCoreRow(state, 0);
    const inserted = pasteCoreRow(state, copied, { mode: "insert-after", targetRowId: 0 });
    const appended = pasteCoreRow(state, copied, { mode: "append" });

    expect(inserted.rowIds).toEqual([0, 1, 2]);
    expect(inserted.rows).toEqual([state.rows[0], state.rows[0], state.rows[1]]);
    expect(appended.rows).toEqual([state.rows[0], state.rows[1], state.rows[0]]);
    expect(appended.rowIds).toEqual([0, 1, 2]);
  });

  it("does not duplicate a custom row ID when overwriting or inserting a copied row", () => {
    const state = createCoreState({
      columns: [{ field: "label" }],
      getRowId: (row) => row.code,
      rows: [
        { code: "A", id: "external-A", label: "Alpha" },
        { code: "B", id: "external-B", label: "Beta" },
      ],
    });
    const copied = copyCoreRow(state, "A");
    const overwritten = pasteCoreRow(state, copied, { mode: "overwrite", targetRowId: "B" });
    const inserted = pasteCoreRow(state, copied, {
      mode: "insert-after",
      targetRowId: "B",
      getPastedRowId: () => "C",
    });
    const appended = pasteCoreRow(state, copied, { mode: "append", getNewRowId: () => "C" });

    expect([overwritten.rowIds, inserted.rowIds, appended.rowIds]).toEqual([
      ["A", "B"],
      ["A", "B", "C"],
      ["A", "B", "C"],
    ]);
    expect(overwritten.rows[1]).toEqual({ code: "B", id: "external-A", label: "Alpha" });
    expect(inserted.rows[2]).toEqual({ code: "C", id: "external-A", label: "Alpha" });
    expect(appended.rows[2]).toEqual({ code: "C", id: "external-A", label: "Alpha" });
    expect(state.rows).toEqual([
      { code: "A", id: "external-A", label: "Alpha" },
      { code: "B", id: "external-B", label: "Beta" },
    ]);
  });

  it("leaves the state unchanged when a requested row ID already exists", () => {
    const state = createCoreState({
      columns: [{ field: "code" }],
      getRowId: (row) => row.code,
      rows: [{ code: "A" }, { code: "B" }],
    });
    const copied = copyCoreRow(state, "A");

    expect(pasteCoreRow(state, copied, { mode: "append", getNewRowId: () => "B" })).toBe(state);
    expect(pasteCoreRow(state, copied, { mode: "append" })).toBe(state);
  });

  it("leaves the state unchanged when multiple copied fields could produce the requested ID", () => {
    const state = createCoreState({
      columns: [{ field: "label" }],
      getRowId: (row) => row.code === "A" ? row.alias : row.code,
      rows: [
        { code: "A", alias: "A", label: "Alpha" },
        { code: "B", alias: "B", label: "Beta" },
      ],
    });
    const copied = copyCoreRow(state, "A");

    expect(pasteCoreRow(state, copied, { mode: "overwrite", targetRowId: "B" })).toBe(state);
  });

  it("leaves the state unchanged when an ID is composed from several row values", () => {
    const state = createCoreState({
      columns: [{ field: "label" }],
      getRowId: (row) => `${row.scope}:${row.code}`,
      rows: [
        { scope: "org", code: "A", label: "Alpha" },
        { scope: "org", code: "B", label: "Beta" },
      ],
    });
    const copied = copyCoreRow(state, "org:A");

    expect(pasteCoreRow(state, copied, { mode: "overwrite", targetRowId: "org:B" })).toBe(state);
    expect(pasteCoreRow(state, copied, { mode: "insert-after", targetRowId: "org:B" })).toBe(state);
  });

  it.each(["method", "accessor", "field"] as const)("does not overwrite class rows with a %s ID", (kind) => {
    class Row {
      constructor(readonly code: string, readonly label: string) {}

      readId() { return this.code; }
      get identity() { return this.code; }
    }

    const getRowId = { method: (row: Row) => row.readId(), accessor: (row: Row) => row.identity, field: (row: Row) => row.code }[kind];
    const source = new Row("A", "Alpha");
    const target = new Row("B", "Beta");
    const state = createCoreState({ columns: [{ field: "label" }], getRowId, rows: [source, target] });

    expect(pasteCoreRow(state, copyCoreRow(state, "A"), { mode: "overwrite", targetRowId: "B" })).toBe(state);
    expect(state.rows[0]).toBe(source);
    expect(state.rows[1]).toBe(target);
    expect(target.label).toBe("Beta");
  });

  it("does not overwrite rows with nonenumerable identity data", () => {
    const source = { identity: { code: "A" }, label: "Alpha" };
    const target = { identity: { code: "B" }, label: "Beta" };
    Object.defineProperty(source, "identity", { enumerable: false });
    Object.defineProperty(target, "identity", { enumerable: false });
    const state = createCoreState({
      columns: [{ field: "label" }],
      getRowId: (row) => row.identity.code,
      rows: [source, target],
    });

    expect(pasteCoreRow(state, copyCoreRow(state, "A"), { mode: "replace", targetRowId: "B" })).toBe(state);
    expect(state.rows[1]).toBe(target);
    expect(Object.getOwnPropertyDescriptor(target, "identity")?.enumerable).toBe(false);
  });

  it("preserves a null-prototype target through overwrite", () => {
    const state = createCoreState({
      columns: [{ field: "label" }],
      getRowId: (row) => row.code,
      rows: [{ code: "A", label: "Alpha" }, { __proto__: null, code: "B", label: "Beta" }],
    });
    const next = pasteCoreRow(state, copyCoreRow(state, "A"), { mode: "overwrite", targetRowId: "B" });

    expect(next.rows[1]).toEqual({ code: "B", label: "Alpha" });
    expect(Object.getPrototypeOf(next.rows[1])).toBeNull();
  });

  it("preserves default positional IDs and legacy row id assignment", () => {
    const state = createCoreState({
      columns: [{ field: "label" }],
      rows: [{ id: "A", label: "Alpha" }, { id: "B", label: "Beta" }],
    });
    const copied = copyCoreRow(state, 0);
    const appended = pasteCoreRow(state, copied, { mode: "append", getNewRowId: () => "C" });

    expect(appended.rowIds).toEqual([0, 1, 2]);
    expect(appended.rows[2]).toEqual({ id: "C", label: "Alpha" });
  });

  it("generates a custom ID through the React clipboard adapter", () => {
    const state = createCominsTableState({
      columns: [{ field: "label" }],
      getRowId: (row) => row.code,
      rows: [
        { code: "A", label: "Alpha" },
        { code: "B", label: "Beta" },
        { code: "A-copy-1", label: "Existing copy" },
      ],
    });
    const copied = copyCominsRow(state, "A");
    const inserted = pasteCominsRow(state, copied, { mode: "insert-after", targetRowId: "B" });

    expect(inserted.rowIds).toEqual(["A", "B", "A-copy-2", "A-copy-1"]);
    expect(inserted.rows[2]).toEqual({ code: "A-copy-2", label: "Alpha" });
  });

  it("inserts a copied row after the target row with a generated id", () => {
    let state = createState();
    const copied = copyCominsRow(state, "a");

    state = pasteCominsRow(state, copied, { mode: "insert-after", targetRowId: "b" });

    expect(queryCominsRows(state).map((row) => row.id)).toEqual(["a", "b", "a-copy-1", "c"]);
    expect(queryCominsRows(state)[2]).toMatchObject({ age: 31, id: "a-copy-1", name: "Alpha" });
  });

  it("keeps target row id when overwriting an existing row", () => {
    let state = createState();
    const copied = copyCominsRow(state, "a");

    state = pasteCominsRow(state, copied, { mode: "overwrite", targetRowId: "b" });

    expect(queryCominsRows(state).find((row) => row.id === "b")).toEqual({
      age: 31,
      id: "b",
      locked: "A-lock",
      name: "Alpha",
    });
  });

  it("overwrites a target cell unless the column disables copy or paste", () => {
    let state = createState();

    const copiedName = copyCominsCell(state, { columnId: "name", rowId: "b" });
    state = pasteCominsCell(state, { columnId: "name", rowId: "a" }, copiedName);
    expect(queryCominsRows(state)[0]?.name).toBe("Beta");

    const blockedCopy = copyCominsCell(state, { columnId: "locked", rowId: "b" });
    expect(blockedCopy).toBeNull();

    const copiedAge = copyCominsCell(state, { columnId: "age", rowId: "b" });
    state = pasteCominsCell(state, { columnId: "locked", rowId: "a" }, copiedAge);
    expect(queryCominsRows(state)[0]?.locked).toBe("A-lock");
  });

  it("copies and pastes a selected cell range within existing row boundaries", () => {
    let state = createState();

    state = selectCellRange(state, {
      anchor: { columnId: "name", rowId: "a" },
      focus: { columnId: "age", rowId: "b" },
    });

    const copied = copyCominsCellRange(state);
    state = pasteCominsCellRange(state, { columnId: "name", rowId: "b" }, copied);

    expect(copied?.text).toBe("Alpha\t31\nBeta\t42");
    expect(queryCominsRows(state)).toEqual([
      { age: 31, id: "a", locked: "A-lock", name: "Alpha" },
      { age: 31, id: "b", locked: "B-lock", name: "Alpha" },
      { age: 42, id: "c", locked: "C-lock", name: "Beta" },
    ]);
  });

  it("copies and pastes ranges in an explicit grouped leaf order", () => {
    let state = createState();

    state = selectCellRange(state, {
      anchor: { columnId: "name", rowId: "c" },
      focus: { columnId: "age", rowId: "a" },
    });

    const copied = copyCominsCellRange(state, state.selection.range, ["c", "a"]);
    state = pasteCominsCellRange(
      state,
      { columnId: "name", rowId: "b" },
      copied,
      ["b", "c", "a"],
    );

    expect(copied?.text).toBe("Gamma\t27\nAlpha\t31");
    expect(queryCominsRows(state).map(({ age, name }) => ({ age, name }))).toEqual([
      { age: 31, name: "Alpha" },
      { age: 27, name: "Gamma" },
      { age: 31, name: "Alpha" },
    ]);
  });

  it("skips guarded cells when pasting a range or filling a target range", () => {
    let state = createState();

    state = selectCellRange(state, {
      anchor: { columnId: "name", rowId: "a" },
      focus: { columnId: "age", rowId: "a" },
    });

    const copied = copyCominsCellRange(state);
    state = pasteCominsCellRange(state, { columnId: "locked", rowId: "b" }, copied);

    expect(queryCominsRows(state)[1]).toEqual({ age: 42, id: "b", locked: "B-lock", name: "Beta" });

    state = fillCominsCellRange(state, {
      source: { columnId: "name", rowId: "a" },
      target: {
        anchor: { columnId: "locked", rowId: "b" },
        focus: { columnId: "locked", rowId: "c" },
      },
    });

    expect(queryCominsRows(state).map((row) => row.locked)).toEqual(["A-lock", "B-lock", "C-lock"]);
  });
});
