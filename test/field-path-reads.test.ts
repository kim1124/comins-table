import { afterEach, describe, expect, it, vi } from "vitest";

import type { CominsSortModel, CominsTableRuntimeColumn } from "../src/core/model";
import { getCominsFilteredRowIndexes, type CominsColumnFilterModel } from "../src/core/rows/filtering";
import { createCominsGroupModel, getCominsAggregateValue, orderCominsGroupModel, type CominsGroupModel, type CominsRowGroupAggregation } from "../src/core/rows/grouping";
import { getSortedCoreTree } from "../src/core/rows/projection";
import { getCominsColumnFilterOptions } from "../src/core/rows/values-filter";
import type { CominsTableRuntimeColumn as ReactRuntimeColumn } from "../src/react-types";
import { resolveCominsSummaryValues } from "../src/summary";
import type { CominsTreeNode } from "../src/tree";

type Column = CominsTableRuntimeColumn<unknown>;
type SourceRow = { data: unknown; dataIndex: number; id: string };

const sourceRows = (rows: readonly unknown[]): SourceRow[] => rows.map((data, dataIndex) => ({ data, dataIndex, id: String(dataIndex) }));

/** Reference reader: the pre-change path walk with the shared non-own `__proto__` rule. */
function expectedRead(row: unknown, field: string): unknown {
  let value = row;
  for (const key of field.split(".")) {
    if (value === null || typeof value !== "object") return undefined;
    value = key === "__proto__" && !Object.hasOwn(value, key) ? undefined : (value as Record<string, unknown>)[key];
  }
  return value;
}

/** Captures the value each feature reads for every row through its public callback. */
function readThroughValueList(rows: readonly unknown[], field: string) {
  const seen: unknown[] = [];
  const columns: Column[] = [{ id: "c", field, label: "C", filter: { kind: "text", getValue: ({ value }) => { seen.push(value); return value; } } }];
  getCominsColumnFilterOptions({ columns, columnId: "c", rows: sourceRows(rows), model: [] });
  return seen;
}
function readThroughConditionFilter(rows: readonly unknown[], field: string) {
  const seen: unknown[] = [];
  const columns: Column[] = [{ id: "c", field, label: "C", filter: { kind: "text", getValue: ({ value }) => { seen.push(value); return value; } } }];
  getCominsFilteredRowIndexes({ columns, rows: sourceRows(rows), model: [{ columnId: "c", operator: "isNotEmpty" }] });
  return seen;
}
function readThroughSummary(rows: readonly unknown[], field: string) {
  let seen: readonly unknown[] = [];
  const columns: ReactRuntimeColumn<unknown>[] = [{ id: "c", field, label: "C" }];
  resolveCominsSummaryValues(rows, columns, { columns: { c: ({ values }) => { seen = values; return null; } } });
  return [...seen];
}
/** 비교 콜백을 받지 못한 행은 `undefined` 값으로 보이므로, 모든 행이 전달됐는지 먼저 확인한다. */
function comparedValues(rows: readonly unknown[], seen: ReadonlyMap<unknown, unknown>) {
  expect(rows.filter(row => !seen.has(row)), "rows that never reached the sort callback").toEqual([]);
  return rows.map(row => seen.get(row));
}
function readThroughTreeSort(rows: readonly unknown[], field: string) {
  const seen = new Map<unknown, unknown>();
  const columns: Column[] = [{ id: "c", field, label: "C", sort: (left, right, leftRow, rightRow) => {
    seen.set(leftRow, left); seen.set(rightRow, right); return 0;
  } }];
  getSortedCoreTree(rows.map(item => ({ item })), columns, [{ columnId: "c", direction: "asc" }]);
  return comparedValues(rows, seen);
}
function groupModel(rowCount: number): CominsGroupModel<unknown> {
  return { groupIds: ["g"], groupsById: new Map([["g", {
    group: {}, groupId: "g", groupIndex: 0, aggregationState: new Map(), leafSourceIndexes: Array.from({ length: rowCount }, (_, index) => index),
  }]]) };
}
function readThroughGroupSort(rows: readonly unknown[], field: string) {
  const seen = new Map<unknown, unknown>();
  const columns: Column[] = [{ id: "c", field, label: "C", sort: (left, right, leftRow, rightRow) => {
    seen.set(leftRow, left); seen.set(rightRow, right); return 0;
  } }];
  orderCominsGroupModel({ columns, model: groupModel(rows.length), rows, sortModel: [{ columnId: "c", direction: "asc" }] });
  return comparedValues(rows, seen);
}

const readers = {
  "value list filter": readThroughValueList,
  "condition filter": readThroughConditionFilter,
  "summary": readThroughSummary,
  "tree sort": readThroughTreeSort,
  "group sort": readThroughGroupSort,
} as const;

/** Counts `field.split(".")` calls on the given field strings only, so unrelated splits are ignored. */
function countFieldSplits(...fields: string[]) {
  const original = String.prototype.split;
  const counts = new Map(fields.map(field => [field, 0]));
  const spy = vi.spyOn(String.prototype, "split").mockImplementation(function (this: string, separator: unknown, limit?: number) {
    const text = String(this);
    if (separator === "." && counts.has(text)) counts.set(text, counts.get(text)! + 1);
    return (original as (this: string, separator: unknown, limit?: number) => string[]).call(this, separator, limit);
  } as typeof original);
  return { get count() { return counts.get(fields[0]!)!; }, of: (field: string) => counts.get(field)!, restore: () => spy.mockRestore() };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("non-own __proto__ field reads (B3)", () => {
  const rows = [{ id: "a" }, { id: "b" }, { id: "c" }];

  it("value list options treat a non-own __proto__ field as empty, not [object Object]", () => {
    const received: unknown[] = [];
    const columns: Column[] = [{ id: "proto", field: "__proto__", label: "Proto", filter: { kind: "text", getValue: ({ value }) => { received.push(value); return value; } } }];
    const result = getCominsColumnFilterOptions({ columns, columnId: "proto", rows: sourceRows(rows), model: [] })!;
    expect(result.options.map(option => option.label)).not.toContain("[object Object]");
    expect(result.options.map(option => [option.value, option.label, option.count])).toEqual([[null, "(Empty)", 3]]);
    expect(received).toEqual([undefined, undefined, undefined]);
  });

  it("isEmpty condition filter includes rows whose non-own __proto__ field is read", () => {
    const columns: Column[] = [{ id: "proto", field: "__proto__", label: "Proto", filter: { kind: "text" } }];
    expect(getCominsFilteredRowIndexes({ columns, rows: sourceRows(rows), model: [{ columnId: "proto", operator: "isEmpty" }] })).toEqual([0, 1, 2]);
    expect(getCominsFilteredRowIndexes({ columns, rows: sourceRows(rows), model: [{ columnId: "proto", operator: "isNotEmpty" }] })).toEqual([]);
  });

  it.each([["__proto__"], ["__proto__.toString"], ["meta.__proto__"]])("tree sort, group sort and summary receive undefined for %s", (field) => {
    const nested = rows.map(row => ({ ...row, meta: { name: row.id } }));
    for (const read of [readThroughTreeSort, readThroughGroupSort, readThroughSummary]) {
      expect(read(nested, field)).toEqual([undefined, undefined, undefined]);
    }
  });

  it.each([true, false])("group aggregates treat a non-own __proto__ field as empty (configured column: %s)", configured => {
    const aggregate = (data: unknown[], field: string, aggregation: CominsRowGroupAggregation) => {
      // 구성된 열은 ID와 field가 다르고, 행의 같은 이름 속성에 다른 숫자가 있어 field를 읽어야만 기대값이 나온다.
      const columnId = configured ? "total" : field;
      const column: Column = { id: columnId, field, label: field };
      const model = createCominsGroupModel({
        aggregationColumns: configured ? new Map([[columnId, column]]) : undefined,
        aggregations: new Map([[columnId, aggregation]]), getRowGroupId: () => "g", groupIds: ["g"],
        groupsById: new Map([["g", { group: {}, groupId: "g", groupIndex: 0 }]]),
        rows: data.map((row, dataIndex) => ({ data: configured ? { ...(row as object), total: 1000 } : row, dataIndex })) as never,
      });
      return getCominsAggregateValue(model.groupsById.get("g")!.aggregationState.get(columnId)!);
    };
    // 배열의 prototype에는 숫자인 length가 있다.
    for (const aggregation of ["sum", "avg", "min", "max"] as const) {
      expect(aggregate([{ list: [1, 2] }], "list.__proto__.length", aggregation)).toBeNull();
    }
    const own = ['{"__proto__":{"x":5}}', '{"__proto__":{"x":7}}'].map(text => JSON.parse(text) as unknown);
    expect(aggregate(own, "__proto__.x", "sum")).toBe(12);
    expect(aggregate([{ meta: { amount: 2 } }, { meta: null }, { meta: { amount: 3 } }], "meta.amount", "sum")).toBe(5);
  });
});

describe("field path reads stay unchanged outside non-own __proto__", () => {
  const ownProto = JSON.parse('{"__proto__": {"x": 5}}') as Record<string, unknown>;
  const definedProto = Object.defineProperty({}, "__proto__", { value: 7, enumerable: true });
  const cases: Array<[string, readonly unknown[], string]> = [
    ["nested field", [{ a: { b: 1 } }, { a: { b: "two" } }], "a.b"],
    ["array index", [{ items: [10, 20] }, { items: [30] }], "items.1"],
    ["inherited ordinary key", [Object.create({ inherited: 3 }), Object.create({ inherited: "x" })], "inherited"],
    ["primitive rows", [5, "abc", true], "length"],
    ["null intermediate", [{ a: null }, { a: undefined }], "a.b"],
    ["null leaf", [{ a: { b: null } }, { a: { b: 0 } }], "a.b"],
    ["empty field", [{ "": 9 }, { "": "nine" }], ""],
    ["own __proto__ leaf (JSON)", [ownProto, JSON.parse('{"__proto__": "own"}')], "__proto__"],
    ["own __proto__ intermediate (JSON)", [ownProto, JSON.parse('{"__proto__": {"x": 6}}')], "__proto__.x"],
    ["own __proto__ (defineProperty)", [definedProto, Object.defineProperty({}, "__proto__", { value: 8, enumerable: true })], "__proto__"],
  ];

  for (const [name, read] of Object.entries(readers)) {
    it.each(cases)(`${name}: %s`, (_label, rows, field) => {
      const expected = rows.map(row => expectedRead(row, field));
      expect(read(rows, field)).toEqual(expected);
    });
  }

  it("own __proto__ values are the real own values", () => {
    expect(readThroughSummary([ownProto], "__proto__.x")).toEqual([5]);
    expect(readThroughSummary([definedProto], "__proto__")).toEqual([7]);
    expect(readThroughSummary([Object.create({ inherited: 3 })], "inherited")).toEqual([3]);
  });
});

describe("callback arguments and ordering are preserved", () => {
  type Row = { id: string; team: string; score: number; nested: { rank: number } };
  const data: Row[] = [
    { id: "a", team: "red", score: 2, nested: { rank: 1 } },
    { id: "b", team: "blue", score: 2, nested: { rank: 3 } },
    { id: "c", team: "red", score: 1, nested: { rank: 2 } },
    { id: "d", team: "blue", score: 3, nested: { rank: 2 } },
    { id: "e", team: "red", score: 2, nested: { rank: 3 } },
  ];
  const multiSort: CominsSortModel = [{ columnId: "score", direction: "desc" }, { columnId: "rank", direction: "asc" }];

  it("tree sort passes the original node items and keeps multi-rule, tie and direction order", () => {
    const tree: CominsTreeNode<Row>[] = data.map(item => ({ item, children: item.id === "a" ? data.slice(2).map(child => ({ item: { ...child } })) : undefined }));
    const items = new Set<unknown>([...tree.map(node => node.item), ...tree[0]!.children!.map(node => node.item)]);
    const rowArgs: unknown[] = [];
    const columns: CominsTableRuntimeColumn<Row>[] = [
      { id: "score", field: "score", label: "Score", sort: (left, right, leftRow, rightRow) => { rowArgs.push(leftRow, rightRow); return (left as number) - (right as number); } },
      { id: "rank", field: "nested.rank", label: "Rank", sort: true },
    ];
    const sorted = getSortedCoreTree(tree, columns, multiSort);
    expect(rowArgs.length).toBeGreaterThan(0);
    expect(rowArgs.every(row => items.has(row))).toBe(true);
    expect(sorted.map(node => node.item.id)).toEqual(["d", "a", "b", "e", "c"]);
    expect(sorted[1]!.children!.map(node => node.item.id)).toEqual(["d", "e", "c"]);
  });

  it("group sort passes input.rows entries and keeps multi-rule, tie and direction order", () => {
    const rowArgs: unknown[] = [];
    const columns: CominsTableRuntimeColumn<Row>[] = [
      { id: "score", field: "score", label: "Score", sort: (left, right, leftRow, rightRow) => { rowArgs.push(leftRow, rightRow); return (left as number) - (right as number); } },
      { id: "rank", field: "nested.rank", label: "Rank", sort: true },
    ];
    const ordered = orderCominsGroupModel({ columns, model: groupModel(data.length), rows: data, sortModel: multiSort });
    expect(rowArgs.length).toBeGreaterThan(0);
    expect(rowArgs.every(row => data.includes(row as Row))).toBe(true);
    expect(ordered.orderedLeafSourceIndexesById.get("g")).toEqual([3, 0, 1, 4, 2]);
  });

  it("value list options keep values, labels, order and counts with another active column filter", () => {
    const columns: Column[] = [
      { id: "team", field: "team", label: "Team", filter: { kind: "text" } },
      { id: "rank", field: "nested.rank", label: "Rank", filter: { kind: "number" } },
    ];
    const model: CominsColumnFilterModel = [{ columnId: "team", operator: "equals", value: "red" }];
    const result = getCominsColumnFilterOptions({ columns, columnId: "rank", rows: sourceRows(data), model })!;
    expect(result.options.map(option => [option.value, option.label, option.count, option.selected])).toEqual([
      [1, "1", 1, true], [3, "3", 1, true], [2, "2", 1, true],
    ]);
  });

  it("filter getValue receives the column, row, rowId and read value", () => {
    const calls: unknown[][] = [];
    const columns: Column[] = [{ id: "rank", field: "nested.rank", label: "Rank", filter: { kind: "number", getValue: ({ column, row, rowId, value }) => { calls.push([column.id, row, rowId, value]); return value; } } }];
    const rows = sourceRows(data.slice(0, 2));
    getCominsColumnFilterOptions({ columns, columnId: "rank", rows, model: [] });
    getCominsFilteredRowIndexes({ columns, rows, model: [{ columnId: "rank", operator: "equals", value: 1 }] });
    expect(calls).toEqual([
      ["rank", data[0], "0", 1], ["rank", data[1], "1", 3],
      ["rank", data[0], "0", 1], ["rank", data[1], "1", 3],
    ]);
  });

  it("summary aggregate, format and render receive the same rows and values", () => {
    const payloads: Array<{ rows: readonly unknown[]; values: readonly unknown[] }> = [];
    const columns: ReactRuntimeColumn<Row>[] = [{ id: "rank", field: "nested.rank", label: "Rank" }];
    const result = resolveCominsSummaryValues(data, columns, { columns: { rank: {
      aggregate: (payload) => { payloads.push(payload); return payload.values.length; },
      format: (payload) => { payloads.push(payload); return `n=${String(payload.value)}`; },
      render: (payload) => { payloads.push(payload); return payload.formattedValue; },
    } } });
    expect(result.values).toEqual({ rank: "n=5" });
    expect(payloads).toHaveLength(3);
    for (const payload of payloads) {
      expect(payload.rows).toBe(data);
      expect(payload.values).toEqual([1, 3, 2, 2, 3]);
      expect(payload.values).toBe(payloads[0]!.values);
    }
  });
});

describe("field changes between reads", () => {
  const rows = [{ a: 1, b: 10 }, { a: 2, b: 20 }, { a: 3, b: 30 }, { a: 4, b: 40 }];

  it("value list filter reads each row with the field current at that read", () => {
    const state = { field: "a" };
    const received: unknown[] = [];
    const column = { id: "c", label: "C", get field() { return state.field; },
      filter: { kind: "number" as const, getValue: ({ value }: { value: unknown }) => { received.push(value); state.field = state.field === "a" ? "b" : "a"; return value; } } };
    getCominsColumnFilterOptions({ columns: [column], columnId: "c", rows: sourceRows(rows), model: [] });
    expect(received).toEqual([1, 20, 3, 40]);
  });

  it("tree and group sort read both sides with the field current at that comparison", () => {
    for (const run of ["tree", "group"] as const) {
      const state = { field: "a" };
      let comparisons = 0;
      const column = { id: "c", label: "C", get field() { return state.field; }, sort: (left: unknown, right: unknown, leftRow: unknown, rightRow: unknown) => {
        expect([left, right]).toEqual([expectedRead(leftRow, state.field), expectedRead(rightRow, state.field)]);
        comparisons += 1;
        state.field = state.field === "a" ? "b" : "a";
        return (left as number) - (right as number);
      } };
      if (run === "tree") getSortedCoreTree(rows.map(item => ({ item })), [column], [{ columnId: "c", direction: "desc" }]);
      else orderCominsGroupModel({ columns: [column], model: groupModel(rows.length), rows, sortModel: [{ columnId: "c", direction: "desc" }] });
      expect(comparisons).toBeGreaterThan(1);
    }
  });

  it("summary reads each row with the field returned by that access", () => {
    let access = 0;
    const column = { id: "c", label: "C", get field() { return access++ % 2 === 0 ? "a" : "b"; } };
    let values: readonly unknown[] = [];
    resolveCominsSummaryValues(rows, [column], { columns: { c: (payload) => { values = payload.values; return null; } } });
    expect(values).toEqual([1, 20, 3, 40]);
  });
});

describe("field path parsing is reused for an unchanged field (I1)", () => {
  const field = "metrics.score";
  const rows = Array.from({ length: 250 }, (_, index) => ({ id: index, team: index % 2 ? "odd" : "even", metrics: { score: (index * 7919) % 250 } }));

  it("value list options parse the field once for 250 rows, with another active filter", () => {
    const columns: Column[] = [
      { id: "team", field: "team", label: "Team", filter: { kind: "text" } },
      { id: "score", field, label: "Score", filter: { kind: "number" } },
    ];
    const splits = countFieldSplits(field);
    const result = getCominsColumnFilterOptions({ columns, columnId: "score", rows: sourceRows(rows), model: [{ columnId: "team", operator: "equals", value: "odd" }] })!;
    splits.restore();
    expect(result.options).toHaveLength(250);
    expect(splits.count).toBe(1);
  });

  it("summary parses the field once for 250 rows", () => {
    const columns: ReactRuntimeColumn<(typeof rows)[number]>[] = [{ id: "score", field, label: "Score" }];
    const splits = countFieldSplits(field);
    const result = resolveCominsSummaryValues(rows, columns, { columns: { score: "count" } });
    splits.restore();
    expect(result.values).toEqual({ score: 250 });
    expect(splits.count).toBe(1);
  });

  it("tree sort parses each rule field once while comparisons run", () => {
    const compare = vi.fn((left: unknown, right: unknown) => (left as number) - (right as number));
    const tree = rows.map(row => ({ item: { ...row, team: { name: row.team } } }));
    const columns: CominsTableRuntimeColumn<(typeof tree)[number]["item"]>[] = [
      { id: "team", field: "team.name", label: "Team", sort: true },
      { id: "score", field, label: "Score", sort: compare },
    ];
    const splits = countFieldSplits(field, "team.name");
    const sorted = getSortedCoreTree(tree, columns, [{ columnId: "team", direction: "asc" }, { columnId: "score", direction: "asc" }]);
    splits.restore();
    expect(compare.mock.calls.length).toBeGreaterThan(rows.length);
    expect(sorted[0]!.item.team.name).toBe("even");
    expect(sorted[0]!.item.metrics.score).toBe(0);
    expect(splits.count).toBe(1);
    expect(splits.of("team.name")).toBe(1);
  });

  it("group sort parses the rule field once while comparisons run", () => {
    const compare = vi.fn((left: unknown, right: unknown) => (left as number) - (right as number));
    const columns: CominsTableRuntimeColumn<(typeof rows)[number]>[] = [{ id: "score", field, label: "Score", sort: compare }];
    const splits = countFieldSplits(field);
    const ordered = orderCominsGroupModel({ columns, model: groupModel(rows.length), rows, sortModel: [{ columnId: "score", direction: "desc" }] });
    splits.restore();
    expect(compare.mock.calls.length).toBeGreaterThan(rows.length);
    expect(rows[ordered.orderedLeafSourceIndexesById.get("g")![0]!]!.metrics.score).toBe(249);
    expect(splits.count).toBe(1);
  });
});
