import { expect, it } from "vitest";
import * as core from "../src/core";
import { reconcileCominsRowMeasurements } from "../src/row-height";

it("resolves nested sort paths once and preserves getter order and tie breaking", () => {
  const reads: number[] = [];
  const state = core.createCominsTableState({
    rows: [3, 1, 2, 1].map((value, id) => ({ get nested() { reads.push(id); return { value }; } })),
    columns: [{ id: "n", label: "N", field: "nested.value", sort: true }], sort: { columnId: "n", direction: "asc" },
  });
  let fields = 0;
  Object.defineProperty(state.columns[0]!, "field", { get() { fields++; return "nested.value"; } });
  expect(core.getCominsSortedRowIndexes(state)).toEqual([1, 3, 2, 0]);
  expect(reads.length).toBeGreaterThan(4);
  expect(fields).toBe(1);
});

it("reads only measured rows and preserves last-ID matching", () => {
  const a = {}, b = {};
  let reads = 0;
  const rows = new Proxy([a, b, a], { get(target, key, receiver) {
    if (key === "1") reads++;
    return Reflect.get(target, key, receiver);
  } });
  const cache = new Map([[5, { row: a, layoutKey: "v", height: 50 }]]);
  reconcileCominsRowMeasurements(cache, [5, 6, 5], rows);
  expect(cache.size).toBe(1);
  expect(reads).toBe(0);
  reconcileCominsRowMeasurements(cache, [5, 6, 5], [a, b, b]);
  expect(cache.size).toBe(0);
});

it("indexes source and target only once per fill, including projected rows", () => {
  const state = core.createCominsTableState({ rows: Array.from({length: 250}, (_, n) => ({ n })), columns: [{ field: "n", label: "N" }] });
  let scans = 0;
  state.rowIds = new Proxy(state.rowIds, { get(target, key, receiver) {
    if (key === "150") scans++;
    return Reflect.get(target, key, receiver);
  } });
  const address = (rowId: number) => ({rowId, columnId: "n"});
  const next = core.fillCominsCellRange(state, { source: address(3), target: { anchor: address(1), focus: address(0) } }, [3,1,0]);
  expect(next.rows.slice(0, 2)).toEqual([{ n: 3 }, { n: 3 }]);
  expect(scans).toBeLessThanOrEqual(2); // one index scan and the identity reconciliation
});

it("reads a filter field once and returns the same state when pasted text changes nothing", () => {
  let fields = 0;
  const rows = Array.from({ length: 50 }, (_, value) => ({ nested: { value: String(value) } }));
  const state = core.createCominsTableState({ rows, columns: [{ id: "n", label: "N", field: "nested.value", filter: { kind: "text" } }] });
  expect(core.pasteCominsText(state, { rowId: 0, columnId: "n" }, "0")).toBe(state);
  expect(core.pasteCominsText(state, { rowId: 0, columnId: "n" }, "changed").rows).not.toBe(state.rows);
  Object.defineProperty(state.columns[0]!, "field", { get() { fields++; return "nested.value"; } });
  const source = rows.map((data, dataIndex) => ({ data, dataIndex, id: dataIndex }));
  const read = (count: number) => {
    fields = 0;
    const result = core.getCominsFilteredRowIndexes({ columns: state.columns, model: [{ columnId: "n", operator: "equals", value: "7" }], rows: source.slice(0, count) });
    return { fields, result };
  };
  expect(read(50)).toEqual({ fields: read(10).fields, result: [7] });
});
