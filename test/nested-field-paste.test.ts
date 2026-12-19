import { describe, expect, it } from "vitest";
import { copyCominsCell, createCominsTableState, fillCominsCellRange, pasteCominsCell, pasteCominsText } from "../src/core";

describe("nested field writes", () => {
  it("keeps ordinary class getters readable", () => {
    class Row { get label() { return "getter"; } }
    const state = createCominsTableState({ rows: [new Row()], columns: [{ id: "value", field: "label" }] });
    expect(copyCominsCell(state, { rowId: 0, columnId: "value" })?.value).toBe("getter");
  });

  it.each(["__proto__", "nested.__proto__"])("copies a missing %s as an empty cell", (field) => {
    const state = createCominsTableState({ rows: [{ nested: {} }], columns: [{ id: "value", field }] });
    expect(copyCominsCell(state, { rowId: 0, columnId: "value" })).toEqual({ kind: "cell", text: "", value: undefined });
  });

  it.each(["__proto__.value", "nested.__proto__", "constructor.value", "toString.value", "nested.value"])(
    "stores %s as own data when pasting text without changing the input",
    (field) => {
      const original = { id: 0, nested: { sibling: "keep" } };
      const state = createCominsTableState({ rows: [original], columns: [{ id: "value", field }] });
      const next = pasteCominsText(state, { rowId: 0, columnId: "value" }, "new");
      const [outer, inner] = field.split(".") as [string, string];
      const row = next.rows[0]! as unknown as Record<string, Record<string, unknown>>;
      expect(Object.getPrototypeOf(row)).toBe(Object.prototype);
      expect(Object.hasOwn(row, outer)).toBe(true);
      expect(Object.getPrototypeOf(row[outer])).toBe(Object.prototype);
      expect(Object.hasOwn(row[outer]!, inner)).toBe(true);
      expect(row[outer]![inner]).toBe("new");
      expect(original).toEqual({ id: 0, nested: { sibling: "keep" } });
      expect(next.rows[0]).not.toBe(original);
      if (outer === "nested") expect(row.nested!.sibling).toBe("keep");
    },
  );

  it("stores a single __proto__ field as own data without changing the prototype", () => {
    const original = { id: 0 };
    const state = createCominsTableState({ rows: [original], columns: [{ id: "value", field: "__proto__" }] });
    const row = pasteCominsText(state, { rowId: 0, columnId: "value" }, "new").rows[0]!;
    expect(Object.getPrototypeOf(row)).toBe(Object.prototype);
    expect(Object.getOwnPropertyDescriptor(row, "__proto__")?.value).toBe("new");
    expect(Object.hasOwn(original, "__proto__")).toBe(false);
  });

  it.each([null, { value: "object" }])("stores an object or null at the final __proto__ key: %j", (value) => {
    const original = { nested: { sibling: "keep" } };
    const state = createCominsTableState({ rows: [original], columns: [{ id: "value", field: "nested.__proto__" }] });
    const address = { rowId: 0, columnId: "value" };
    const next = pasteCominsCell(state, address, { kind: "cell", text: "", value });
    expect(Object.getPrototypeOf(next.rows[0]!.nested)).toBe(Object.prototype);
    expect(Object.getOwnPropertyDescriptor(next.rows[0]!.nested, "__proto__")).toEqual({
      value, enumerable: true, configurable: true, writable: true,
    });
    expect(copyCominsCell(next, address)?.value).toBe(value);
    expect(JSON.parse(JSON.stringify(next.rows[0]))).toEqual({ nested: { sibling: "keep", ["__proto__"]: value } });
    expect(original).toEqual({ nested: { sibling: "keep" } });
  });

  it("preserves an existing own __proto__ branch and sibling through cell paste and fill", () => {
    const rows = [
      { id: 0, ["__proto__"]: { value: "source", sibling: "first" } },
      { id: 1, ["__proto__"]: { value: "target", sibling: "second" } },
    ];
    const state = createCominsTableState({ rows, getRowId: row => row.id,
      columns: [{ id: "value", field: "__proto__.value" }] });
    const target = { rowId: 1, columnId: "value" };
    const pasted = pasteCominsCell(state, target, { kind: "cell", text: "new", value: "new" });
    const filled = fillCominsCellRange(state, { source: { rowId: 0, columnId: "value" },
      target: { anchor: target, focus: target } });
    for (const [result, value] of [[pasted, "new"], [filled, "source"]] as const) {
      expect(Object.getPrototypeOf(result.rows[1])).toBe(Object.prototype);
      expect(Object.hasOwn(result.rows[1]!, "__proto__")).toBe(true);
      expect(result.rows[1]!["__proto__"]).toEqual({ value, sibling: "second" });
      expect(result.rows[0]).toBe(rows[0]);
    }
    expect(rows[1]!["__proto__"]).toEqual({ value: "target", sibling: "second" });
  });
});
