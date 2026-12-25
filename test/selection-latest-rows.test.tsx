// @vitest-environment jsdom
import { act, createRef, StrictMode, useEffect, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CominsTable, createCominsViewportData, reduceCominsViewportData, type CominsTableRef, type CominsViewportData } from "../src";

type Row = { group: string; id: string; name: string; value: string };
const getRowId = (row: Row) => row.id;
const rows = (ids: string, version = "1"): Row[] => [...ids].map(id => ({ id, group: "g", name: `${version}${id}`, value: `v${id}` }));
const columns = [{ field: "name", label: "Name", sort: true, filter: { kind: "text" } }, { field: "value", label: "Value", sort: true, filter: { kind: "text" } }];

let host: HTMLDivElement;
let root: Root;
let ref: React.RefObject<CominsTableRef<Row> | null>;
let hit: Element | null;
let selected: ReturnType<typeof vi.fn>;
/** 부모의 passive effect에서 한 번 실행한다. 표가 새 data를 조정했지만 아직 다시 그리지 않은 때이다. */
let beforeDisplay: (() => void) | null;
const elementFromPoint = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  ref = createRef();
  selected = vi.fn();
  hit = null;
  beforeDisplay = null;
  Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => hit });
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  if (elementFromPoint) Object.defineProperty(document, "elementFromPoint", elementFromPoint);
  else Reflect.deleteProperty(document, "elementFromPoint");
  vi.unstubAllGlobals();
});
function Parent({ children }: { children: ReactNode }) {
  useEffect(() => { const run = beforeDisplay; beforeDisplay = null; run?.(); });
  return <>{children}</>;
}
const cell = (id: string, column = "name") => host.querySelector<HTMLElement>(`[data-testid='cell-${id}-${column}']`)!;
const send = (target: EventTarget, type: string, init: MouseEventInit = {}) =>
  target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons: 1, ...init }));
const fire = (target: EventTarget, type: string, init: MouseEventInit = {}) => act(() => { send(target, type, init); });
const shift = { shiftKey: true };
/** 브라우저처럼 pointer, mouse, click 순서로 누른다. */
const press = (target: Element, init: MouseEventInit = {}) => {
  for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) fire(target, type, init);
};
/** 다른 셀에서 놓으면 click은 셀이 아니라 공통 조상에서 생긴다. */
const drag = (from: Element, to: Element) => {
  fire(from, "pointerdown");
  fire(from, "mousedown");
  hit = to;
  fire(window, "pointermove");
  fire(window, "pointerup");
  fire(to, "mouseup");
  fire(from === to ? to : to.closest("tbody")!, "click");
};
const range = () => {
  const current = ref.current!.getSelection().range;
  return current && `${current.anchor.rowId}-${current.focus.rowId}`;
};
const cells = () => ref.current!.getSelectedCells().map(item => `${item.rowId}.${item.columnId}`).join(" ");

describe.each([false, true])("cell selection on the latest rows (StrictMode: %s)", strict => {
  const show = (props: object) => act(() => {
    const table = <Parent><CominsTable<Row> {...{ ref, columns, getRowId, onChangeSelection: selected, ...props } as never} /></Parent>;
    root.render(strict ? <StrictMode>{table}</StrictMode> : table);
  });

  describe("right after a cell range drag", () => {
    it("extends the range with Shift+click", () => {
      show({ data: rows("abcd") });
      drag(cell("a"), cell("b"));
      expect(range()).toBe("a-b");
      press(cell("d"), shift);
      expect(range()).not.toBe("a-b");
      expect(range()).toMatch(/-d$/);
    });

    it.each(["pointer", "keyboard"])("calls onClickCell for a control in a cell (%s)", how => {
      const clicked = vi.fn();
      const stop = (event: React.SyntheticEvent) => event.stopPropagation();
      const button = { id: "act", field: "id", label: "Act", cell: { render: () => <button type="button" onPointerDown={stop} onMouseDown={stop}>Open</button> } };
      show({ data: rows("abc"), columns: [...columns, button], onClickCell: clicked });
      drag(cell("a"), cell("b"));
      expect(clicked).not.toHaveBeenCalled();
      const target = cell("c", "act").querySelector("button")!;
      if (how === "pointer") press(target);
      else {
        act(() => { target.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); });
        fire(target, "click");
      }
      expect(clicked).toHaveBeenCalledOnce();
    });

    it("still ignores the click that ends a drag on its first cell", () => {
      const clicked = vi.fn();
      show({ data: rows("abc"), onClickCell: clicked });
      fire(cell("a"), "pointerdown");
      fire(cell("a"), "mousedown");
      hit = cell("b");
      fire(window, "pointermove");
      act(() => { cell("a").dispatchEvent(new KeyboardEvent("keydown", { key: "Shift", bubbles: true })); });
      hit = cell("a");
      fire(window, "pointermove");
      fire(window, "pointerup");
      fire(cell("a"), "mouseup");
      fire(cell("a"), "click");
      expect(clicked).not.toHaveBeenCalled();
      expect(range()).toBe("a-a");
      press(cell("a"));
      expect(clicked).toHaveBeenCalledOnce();
    });
  });

  describe("Shift+click after the first cell is gone", () => {
    it.each([
      ["replaced rows", { data: rows("xyz") }, "y"],
      ["a removed row", { data: rows("bcd") }, "c"],
      ["a filtered row", { data: rows("abcd"), columnFiltering: { model: [{ columnId: "name", operator: "notEquals", value: "1a" }], onChangeModel: () => {} } }, "c"],
      ["a removed column", { data: rows("abcd"), columns: [columns[1]] }, "c"],
      ["a hidden column", null, "c"],
    ])("selects the clicked cell: %s", (_, next, target) => {
      show({ data: rows("abcd") });
      press(cell("a"));
      if (next) show(next);
      else act(() => ref.current!.setColumnLayout({ columns: { name: { hidden: true } }, order: ["name", "value"] }));
      const column = cell(target) ? "name" : "value";
      press(cell(target, column), shift);
      expect(cells()).toBe(`${target}.${column}`);
      expect(cell(target, column).dataset.selected).toBe("true");
      // 새로 고른 셀이 다음 시작점이 된다.
      const last = target === "y" ? "z" : "d";
      press(cell(last, column), shift);
      expect(range()).toBe(`${target}-${last}`);
    });

    it("keeps a first cell on another page", () => {
      const page = (pageIndex: number) => ({ data: rows("abcd"), pagination: { pageIndex, pageSize: 2 } });
      show(page(0));
      press(cell("b"));
      show(page(1));
      press(cell("d"), shift);
      expect(range()).toBe("b-d");
    });

    it("still rejects a range from a Viewport row that is not loaded", () => {
      const all = rows("abcdefgh");
      const load = (...starts: number[]) => starts.reduce<CominsViewportData<Row>>((data, startIndex) => {
        const request = { startIndex, endIndex: startIndex + 2, requestId: `r${startIndex}`, revision: "r", signal: new AbortController().signal, retainRange: { startIndex: 0, endIndex: 8 } };
        return reduceCominsViewportData(reduceCominsViewportData(data, { type: "request", request }), { type: "success", request, rows: all.slice(startIndex, startIndex + 2) });
      }, createCominsViewportData<Row>({ revision: "r", rowCount: 8, blockSize: 2 }));
      const table = (...starts: number[]) => ({ data: load(...starts), viewportDatasource: { revision: "r" }, onViewportRequest: () => {} });
      show(table(0, 2));
      press(cell("a"));
      show(table(2, 4));
      const before = JSON.stringify(ref.current!.getSelection());
      selected.mockClear();
      press(cell("c"), shift);
      expect(JSON.stringify(ref.current!.getSelection())).toBe(before);
      expect(selected).not.toHaveBeenCalled();
    });
  });

  describe("a pointer event before the new rows are displayed", () => {
    it.each([["click", "cell"], ["click", "row"], ["contextmenu", "cell"], ["contextmenu", "row"]])("does not select a deleted row by %s on a %s", (type, place) => {
      const target = (id: string) => place === "cell" ? cell(id) : host.querySelector(`[data-testid='row-${id}']`)!;
      const payloads: string[] = [];
      const callback = (payload: { row: { id: string } }) => { payloads.push(payload.row.id); };
      const callbacks = place === "cell"
        ? { onClickCell: callback, onContextMenuCell: callback }
        : { onClickRow: callback, onContextMenuRow: callback };
      show({ data: rows("abc"), ...callbacks });
      const call = vi.fn(() => { send(target("b"), type); });
      beforeDisplay = call;
      show({ data: rows("ac", "2"), ...callbacks });
      expect(call).toHaveBeenCalledOnce();
      expect(selected).not.toHaveBeenCalled();
      expect(ref.current!.getSelection()).toMatchObject({ rowIds: [], cell: null });
      // 화면에 보이는 행을 누른 사실은 그대로 알린다.
      expect(payloads).toEqual(["b"]);

      // 남아 있는 행은 고르고, 지워진 행은 다음 Shift+클릭의 시작점이 되지 않는다.
      press(cell("c"), shift);
      expect(cells()).toBe("c.name");
      expect(ref.current!.getSelection().rowIds).toEqual(["c"]);
      beforeDisplay = () => { send(target("a"), type); };
      show({ data: rows("ac", "3"), ...callbacks });
      expect(ref.current!.getSelection().rowIds).toEqual(["a"]);
    });

    it("does not extend a range to a deleted row", () => {
      show({ data: rows("abc") });
      press(cell("a"));
      beforeDisplay = () => { send(cell("b"), "click", shift); };
      show({ data: rows("ac", "2") });
      // 행이 사라진 표는 이전 선택을 지운다. 그 뒤에 사라진 행까지의 범위를 만들지 않는다.
      expect(ref.current!.getSelection()).toMatchObject({ rowIds: [], range: null });

      show({ data: rows("abc", "3") });
      fire(cell("a"), "pointerdown");
      beforeDisplay = () => { hit = cell("b"); send(window, "pointermove"); };
      show({ data: rows("ac", "4") });
      expect(ref.current!.getSelection()).toMatchObject({ rowIds: [], range: null });
      // 남아 있는 행으로 옮기면 이어서 고른다.
      hit = cell("c");
      fire(window, "pointermove");
      expect(cells()).toBe("a.name c.name");
      fire(window, "pointerup");
    });

    it.each(["an item", "the show-all button"])("does not select a deleted row from %s of a list component", target => {
      const clicked = vi.fn();
      const items = Array.from({ length: 8 }, (_, index) => ({ label: `Item ${index}`, value: `${index}` }));
      const list = { id: "list", field: "id", label: "List", cell: { components: [{ type: "virtual-list", items, props: { more: true }, onClickItem: clicked }] } };
      const next = [...columns, list];
      show({ data: rows("abc"), columns: next });
      const button = () => cell("b", "list").querySelector(target === "an item" ? "[data-comins-virtual-list-item] button, button[data-comins-virtual-list-item]" : "button.comins-table__component-virtual-list-more")!;
      expect(button()).not.toBeNull();
      beforeDisplay = () => { send(button(), "click"); };
      show({ data: rows("ac", "2"), columns: next });
      expect(selected).not.toHaveBeenCalled();
      expect(clicked).toHaveBeenCalledTimes(target === "an item" ? 1 : 0);
    });
  });

  describe("when data and filtering change together", () => {
    const filter = (value: string) => ({ model: [{ columnId: "value", operator: "equals", value }], onChangeModel: () => {} });
    const data = (value: string): Row[] => [{ id: "a", group: "g", name: "A", value: "x" }, { id: "b", group: "g", name: "B", value }];
    it("keeps the selected cell of a row that stays visible", () => {
      show({ data: data("old"), columnFiltering: { model: [], onChangeModel: () => {} } });
      press(cell("b"));
      selected.mockClear();
      show({ data: data("new"), columnFiltering: filter("new") });
      expect(cell("a")).toBeNull();
      expect(ref.current!.getSelection()).toMatchObject({ rowIds: ["b"], cell: { rowId: "b", columnId: "name" } });
      expect(selected).not.toHaveBeenCalled();
    });
    it("clears the selected cell of a row that is hidden", () => {
      show({ data: data("old"), columnFiltering: { model: [], onChangeModel: () => {} } });
      press(cell("a"));
      selected.mockClear();
      show({ data: data("new"), columnFiltering: filter("new") });
      expect(ref.current!.getSelection().cell).toBeNull();
      expect(selected).toHaveBeenCalledOnce();
    });
    it("uses new columns and a new filter together", () => {
      const compare = (values: string) => [{ ...columns[0], field: values, id: "name" }, columns[1]];
      const byName = (value: string) => ({ model: [{ columnId: "name", operator: "equals", value }], onChangeModel: () => {} });
      const same = data("only-b");
      for (const [filterValue, expected] of [["only-b", "b"], ["x", undefined]] as const) {
        show({ data: same, columns, columnFiltering: { model: [], onChangeModel: () => {} } });
        press(cell("b"));
        show({ data: same, columns: compare("value"), columnFiltering: byName(filterValue) });
        expect(cell(expected ?? "a")).not.toBeNull();
        expect(ref.current!.getSelection().cell?.rowId).toBe(expected);
      }
    });
    it("keeps or clears the selected cell of a grouped row", () => {
      const grouping = (open: string[]) => ({ groups: [{ id: "g" }, { id: "h" }], expandedGroupIds: open, onChangeExpandedGroupIds: () => {}, getGroupId: (group: { id: string }) => group.id, getRowGroupId: (row: Row) => row.group });
      const grouped = (group: string) => rows("ab").map(row => row.id === "b" ? { ...row, group } : row);
      show({ data: grouped("g"), rowGrouping: grouping(["g", "h"]) });
      press(cell("b"));
      show({ data: grouped("h"), rowGrouping: grouping(["h"]) });
      expect(ref.current!.getSelection().cell?.rowId).toBe("b");
      show({ data: grouped("g"), rowGrouping: grouping(["h"]) });
      expect(ref.current!.getSelection().cell).toBeNull();
    });
  });

  describe("when cellSelection is turned off", () => {
    const data = rows("abc");
    it.each(["a range", "separate cells", "one cell"])("clears %s and keeps the selected rows", kind => {
      show({ data });
      press(cell("a"));
      if (kind === "a range") press(cell("b"), shift);
      if (kind === "separate cells") press(cell("b"), { ctrlKey: true });
      const { rowIds } = ref.current!.getSelection();
      selected.mockClear();
      show({ data, cellSelection: false });
      const expected = { rowIds, cell: null, cells: [], range: null };
      expect(ref.current!.getSelection()).toEqual(expected);
      expect(ref.current!.getSelectedCells()).toEqual([]);
      expect(selected.mock.calls.map(([selection]) => selection)).toEqual([expected]);
      // 다시 켜도 이전 선택이나 시작점이 돌아오지 않는다.
      show({ data });
      expect(host.querySelector("[data-selected],[data-range-selected]")).toBeNull();
      press(cell("c"), shift);
      expect(cells()).toBe("c.name");
    });
    it("copies the focused cell instead of the old range", () => {
      const changed = vi.fn();
      const key = (target: Element, value: string) => act(() => { target.dispatchEvent(new KeyboardEvent("keydown", { key: value, ctrlKey: true, bubbles: true, cancelable: true })); });
      show({ data, onChangeData: changed });
      press(cell("a"));
      press(cell("b"), shift);
      show({ data, onChangeData: changed, cellSelection: false });
      press(cell("c"));
      key(cell("c"), "c");
      key(cell("c", "value"), "v");
      expect(changed.mock.lastCall![0][2].value).toBe("1c");
    });
    it("does not report a selection that has no cells", () => {
      show({ data });
      act(() => ref.current!.setSelectedRow(1));
      selected.mockClear();
      show({ data, cellSelection: false });
      expect(selected).not.toHaveBeenCalled();
      expect(ref.current!.getSelection().rowIds).toEqual(["b"]);
    });
  });
});
