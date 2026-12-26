// @vitest-environment jsdom
import * as React from "react";
import { act, createRef, StrictMode, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CominsTable, createCominsTableTransferCoordinator, createCominsViewportData, reduceCominsViewportData, useCominsViewport,
  type CominsTableRef, type CominsTreeNode,
} from "../src";

type Row = { group: string; id: string; name: string };
type Group = { id: string };
const getRowId = (row: Row) => row.id;
const columns = [{ field: "name", label: "Name", width: 100, sort: true }, { field: "id", label: "ID", width: 100 }];
/** "a:g1"은 그룹 g1의 행 a이다. */
const rows = (spec: string, version = "1"): Row[] => spec.split(" ").map(item => {
  const [id, group = "g"] = item.split(":");
  return { id: id!, group, name: `${version}${id}` };
});
const names = (data: readonly Row[]) => data.map(row => row.name).join(" ");
const grouping = (ids: string, extra: object = {}) => ({
  groups: ids.split(" ").map(id => ({ id })), expandedGroupIds: ids.split(" "), onChangeExpandedGroupIds: () => {}, groupDraggable: true,
  getGroupId: (group: Group) => group.id, getRowGroupId: (row: Row) => row.group, ...extra,
});
const Activity = (React as { Activity?: typeof React.Activity }).Activity;

let host: HTMLDivElement;
let root: Root;
let hit: () => Element | null;
let hooks: Partial<Record<"sibling" | "parent" | "passive" | "cellCleanup" | "cellLayout", () => void>>;
const runHook = (name: keyof typeof hooks) => { const run = hooks[name]; delete hooks[name]; run?.(); };
const elementFromPoint = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  hooks = {};
  hit = () => null;
  Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => hit() });
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  if (elementFromPoint) Object.defineProperty(document, "elementFromPoint", elementFromPoint);
  else Reflect.deleteProperty(document, "elementFromPoint");
  vi.unstubAllGlobals();
});
const find = (id: string, table?: string) => host.querySelector<HTMLElement>(`${table ? `[data-testid='${table}'] ` : ""}[data-testid='${id}']`)!;
const send = (target: EventTarget, type: string, init: MouseEventInit = {}) =>
  target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons: type === "pointerup" ? 0 : 1, ...init }));
const fire = (target: EventTarget, type: string, init: MouseEventInit = {}) => act(() => { send(target, type, init); });
const key = (target: EventTarget, value: string) => target.dispatchEvent(new KeyboardEvent("keydown", { key: value, bubbles: true, cancelable: true }));
function Sibling() { useLayoutEffect(() => runHook("sibling")); return null; }
function Parent({ children }: { children: ReactNode }) {
  useLayoutEffect(() => runHook("parent"));
  useEffect(() => runHook("passive"));
  return <><Sibling />{children}</>;
}
/** 새 행을 그린 layout effect와, 다음 커밋의 layout cleanup에서 한 번씩 실행한다. */
function CleanupCell({ row }: { row: Row }) {
  useLayoutEffect(() => runHook("cellLayout"), [row]);
  useLayoutEffect(() => () => runHook("cellCleanup"));
  return <>{row.name}</>;
}
const cleanupColumns = [{ field: "name", cell: { render: ({ row }: { row: { data: Row } }) => <CleanupCell row={row.data} /> } }];

describe.each([false, true])("actions between a render and the table's update (StrictMode: %s)", strict => {
  const render = (content: ReactNode) => act(() => root.render(strict ? <StrictMode><Parent>{content}</Parent></StrictMode> : <Parent>{content}</Parent>));

  describe("dropping on another table", () => {
    const setup = (kind: "row" | "group", grouped: boolean, props: () => { source?: object; target?: object; resolveConflict?: () => "overwrite" } = () => ({}), targetId = kind === "row" ? "row-t" : "group-row-T") => {
      const transferred = vi.fn(), after = vi.fn(), ref = createRef<CominsTableRef<Row>>();
      const coordinator = createCominsTableTransferCoordinator<Row, Group>({ onTransfer: transferred });
      const targetRows = rows("t:A"), sourceGrouping = grouping("A"), targetGrouping = grouping(kind === "row" ? "A" : "T");
      let setSource!: (data: Row[]) => void, rerender!: () => void;
      function App() {
        const [data, setData] = useState(() => rows("a:A b:A c:A"));
        const [, update] = useState(0);
        setSource = setData;
        rerender = () => update(value => value + 1);
        const common = { columns, getRowId, rowProps: { draggable: true } };
        const { source, target, resolveConflict } = props();
        return <Parent>
          <CominsTable {...{ ...common, ref, "data-testid": "source", data, onChangeData: setData, onAfterDragRow: after, fillHandle: true,
            ...(grouped ? { rowGrouping: sourceGrouping } : {}), tableTransfer: { coordinator, scope: "x", tableId: "source" }, ...source } as never} />
          <CominsTable {...{ ...common, "data-testid": "target", data: targetRows, ...(grouped ? { rowGrouping: targetGrouping } : {}),
            ...target, tableTransfer: { coordinator, resolveConflict, scope: "x", tableId: "target" } } as never} />
        </Parent>;
      }
      act(() => root.render(strict ? <StrictMode><App /></StrictMode> : <App />));
      const pickUp = () => {
        hit = () => find(targetId, "target");
        fire(find(kind === "row" ? "row-drag-handle-c" : "group-drag-handle-A", "source"), "pointerdown");
        fire(window, "pointermove");
      };
      return { after, pickUp, ref, rerender: () => rerender(), setSource: (data: Row[]) => setSource(data), transferred };
    };

    it.each([["row", true], ["group", true], ["row", false]] as const)("does not send a %s without an edit the app has not returned yet (grouped: %s)", (kind, grouped) => {
      let returned = false;
      const edited = vi.fn((data: Row[]) => { if (!returned) { returned = true; setSource(data); } });
      const { pickUp, setSource, transferred } = setup(kind, grouped, () => ({ source: { clipboardPaste: true, onChangeData: edited } }));
      const paste = (id: string, text: string) => {
        const event = new Event("paste", { bubbles: true, cancelable: true });
        Object.defineProperty(event, "clipboardData", { value: { types: ["text/plain"], getData: () => text } });
        find(id, "source").dispatchEvent(event);
      };
      pickUp();
      const attempt = vi.fn(() => { send(window, "pointerup"); });
      hooks.parent = attempt;
      // 앱은 첫 수정만 돌려주고, 두 번째 수정은 나중에 반영한다.
      act(() => { paste("cell-a-name", "P"); paste("cell-b-name", "Q"); });
      expect(edited.mock.calls.map(([data]) => names(data))).toEqual(["P 1b 1c", "P Q 1c"]);
      expect(attempt).toHaveBeenCalledOnce();
      expect(transferred).not.toHaveBeenCalled();
    });

    it.each(["source", "target"])("does not send a row over rows that resolveConflict added to the %s", side => {
      let changed = false;
      const more = { source: rows("a:A b:A c:A new:A"), target: rows("c:A new:A") }, before = rows("c:A");
      let rerender = () => {};
      const resolveConflict = vi.fn(() => { changed = true; flushSync(() => rerender()); return "overwrite" as const; });
      const coordinator = createCominsTableTransferCoordinator<Row>({ onTransfer: result => transferred(result) });
      const transferred = vi.fn(), after = vi.fn(), sourceRows = rows("a:A b:A c:A");
      function App() {
        const [, update] = useState(0);
        rerender = () => update(value => value + 1);
        const common = { columns, getRowId, rowProps: { draggable: true } };
        return <>
          <CominsTable {...{ ...common, "data-testid": "source", data: changed && side === "source" ? more.source : sourceRows, onAfterDragRow: after, tableTransfer: { coordinator, scope: "x", tableId: "source" } } as never} />
          <CominsTable {...{ ...common, "data-testid": "target", data: changed && side === "target" ? more.target : before, tableTransfer: { coordinator, resolveConflict, scope: "x", tableId: "target" } } as never} />
        </>;
      }
      render(<App />);
      hit = () => find("row-c", "target");
      fire(find("row-drag-handle-c", "source"), "pointerdown");
      fire(window, "pointermove");
      fire(window, "pointerup");
      expect(resolveConflict).toHaveBeenCalledOnce();
      expect(transferred).not.toHaveBeenCalled();
      expect(after).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ reason: "stale-target", result: "rejected" }));
    });

    it("does not send an old row when a cell of the new rows drops it", () => {
      const { after, pickUp, setSource, transferred } = setup("row", false, () => ({ source: { columns: cleanupColumns } }));
      pickUp();
      const attempt = vi.fn(() => { send(window, "pointerup"); });
      hooks.cellCleanup = attempt;
      act(() => setSource(rows("a:A b:A c:A new:A", "2")));
      expect(attempt).toHaveBeenCalledOnce();
      expect(transferred).not.toHaveBeenCalled();
      expect(after).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ reason: "stale-target" }));
    });

    it.each(["row", "group"] as const)("does not send a %s with the old groups from a cell cleanup", kind => {
      let ids = "A";
      const { pickUp, rerender, transferred } = setup(kind, true, () => ({ source: { columns: [...cleanupColumns], rowGrouping: grouping(ids) } }));
      pickUp();
      const attempt = vi.fn(() => { send(window, "pointerup"); });
      hooks.cellCleanup = attempt;
      ids = "A B";
      act(rerender);
      expect(attempt).toHaveBeenCalledOnce();
      expect(transferred).not.toHaveBeenCalled();
    });

    it("does not send a row to a table that resolveConflict turned into a grouped table", () => {
      let grouped = false;
      const conflicting = rows("c:A");
      const resolveConflict = vi.fn(() => { grouped = true; flushSync(() => rerender()); return "overwrite" as const; });
      const { after, pickUp, rerender, transferred } = setup("row", false, () => ({
        target: { data: conflicting, "data-testid": "target", ...(grouped ? { rowGrouping: { ...grouping("A"), groups: [] } } : {}) }, resolveConflict,
      }), "row-c");
      pickUp();
      fire(window, "pointerup");
      expect(resolveConflict).toHaveBeenCalled();
      expect(transferred).not.toHaveBeenCalled();
      expect(after).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ reason: "stale-target" }));
    });

    it.each(["rows", "groups"])("does not send a group over %s that resolveConflict added to the source", changed => {
      let more = false;
      const conflicting = rows("a:T");
      const resolveConflict = vi.fn(() => { more = true; flushSync(() => { if (changed === "rows") setSource(rows("a:A b:A c:A new:A")); else rerender(); }); return "overwrite" as const; });
      const { pickUp, rerender, setSource, transferred } = setup("group", true, () => ({
        source: { rowGrouping: grouping(more && changed === "groups" ? "A B" : "A") },
        target: { data: conflicting }, resolveConflict,
      }));
      pickUp();
      fire(window, "pointerup");
      expect(resolveConflict).toHaveBeenCalled();
      expect(transferred).not.toHaveBeenCalled();
    });
  });

  it("moves a group with the latest groups and callback from an earlier sibling's layout effect", () => {
    const first = vi.fn(), latest = vi.fn(), data = rows("a:A b:B c:C");
    const table = (ids: string, onChangeGroups: () => void) => <CominsTable {...{ columns, data, getRowId, rowGrouping: grouping(ids, { onChangeGroups }) } as never} />;
    render(table("A B C", first));
    hit = () => find("group-row-B");
    fire(find("group-drag-handle-A"), "pointerdown");
    fire(window, "pointermove");
    hooks.sibling = () => { send(window, "pointerup"); };
    render(table("A B C D", latest));
    expect(first).not.toHaveBeenCalled();
    expect(latest.mock.calls.map(([groups]) => groups.map((group: Group) => group.id).join(""))).toEqual(["BACD"]);
  });

  it("does not move a row to a group that the last onRowDrag removed", () => {
    const changed = vi.fn(), after = vi.fn(), data = rows("a:A b:B");
    let removed = false;
    const setRowGroupId = (row: Row, group: string) => ({ ...row, group });
    let show = () => {};
    const onRowDrag = ({ target }: { target: { groupId?: string } }) => {
      if (target.groupId !== "B" || removed) return;
      removed = true;
      flushSync(() => show());
    };
    function App() {
      const [, update] = useState(0);
      show = () => update(value => value + 1);
      return <CominsTable {...{ columns, data, getRowId, onChangeData: changed, onAfterDragRow: after, onRowDrag, rowProps: { draggable: true },
        rowGrouping: grouping(removed ? "A" : "A B", { setRowGroupId }) } as never} />;
    }
    render(<App />);
    hit = () => find("row-a");
    fire(find("row-drag-handle-a"), "pointerdown");
    hit = () => find("group-row-B");
    fire(window, "pointerup");
    expect(removed).toBe(true);
    expect(changed).not.toHaveBeenCalled();
    expect(after).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ result: "rejected" }));
  });

  it("does not move a row to another place after the last onRowDrag added a row", () => {
    const changed = vi.fn(), after = vi.fn();
    let data = rows("a:A b:A c:A"), show = () => {}, added = false;
    const onRowDrag = ({ target }: { target: { rowId?: string } }) => {
      if (target.rowId !== "b" || added) return;
      added = true;
      data = [...rows("x:A"), ...data];
      flushSync(() => show());
    };
    function App() {
      const [, update] = useState(0);
      show = () => update(value => value + 1);
      return <CominsTable {...{ columns, data, getRowId, onChangeData: changed, onAfterDragRow: after, onRowDrag, rowProps: { draggable: true }, rowGrouping: grouping("A") } as never} />;
    }
    render(<App />);
    hit = () => find("row-c");
    fire(find("row-drag-handle-c"), "pointerdown");
    hit = () => find("row-b");
    fire(window, "pointerup");
    expect(added).toBe(true);
    expect(changed).not.toHaveBeenCalled();
    expect(after).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ reason: "stale-target", result: "rejected" }));
  });

  it("does not move a row to another place from a cell cleanup while new rows are displayed", () => {
    const changed = vi.fn(), after = vi.fn();
    const table = (data: Row[]) => <CominsTable {...{ columns: cleanupColumns, data, getRowId, onChangeData: changed, onAfterDragRow: after, rowProps: { draggable: true } } as never} />;
    render(table(rows("a b c")));
    hit = () => find("row-c");
    fire(find("row-drag-handle-c"), "pointerdown");
    hit = () => find("row-b");
    fire(window, "pointermove");
    const attempt = vi.fn(() => { send(window, "pointerup"); });
    // 표가 새 행을 조정한 뒤 그것을 그리는 커밋에서 실행한다.
    hooks.passive = () => { hooks.cellCleanup = attempt; };
    render(table(rows("x a b c")));
    expect(attempt).toHaveBeenCalledOnce();
    expect(changed).not.toHaveBeenCalled();
    expect(after).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ reason: "stale-target", result: "rejected" }));
  });

  it.each(["row", "group"])("does not move a %s to another group from a cell cleanup while new groups are displayed", kind => {
    const changed = vi.fn(), changedGroups = vi.fn(), data = rows("a:A b:B c:C");
    const setRowGroupId = (row: Row, group: string) => ({ ...row, group });
    const table = (ids: string) => <CominsTable {...{ columns: [...cleanupColumns], data, getRowId, onChangeData: changed, rowProps: { draggable: true },
      rowGrouping: grouping(ids, { setRowGroupId, onChangeGroups: changedGroups }) } as never} />;
    render(table("A B C"));
    fire(find(kind === "row" ? "row-drag-handle-c" : "group-drag-handle-C"), "pointerdown");
    hit = () => find("group-row-B");
    fire(window, "pointermove");
    const attempt = vi.fn(() => { send(window, "pointerup"); });
    hooks.cellCleanup = attempt;
    render(table("X A B C"));
    expect(attempt).toHaveBeenCalledOnce();
    for (const [next] of changed.mock.calls) expect(next.find((row: Row) => row.id === "c")!.group).toBe("B");
    for (const [next] of changedGroups.mock.calls) expect(next.map((group: Group) => group.id).join("")).toBe("XABC");
  });

  it("does not start a group drag that the previous drag's callback turned off", () => {
    const changedGroups = vi.fn(), data = rows("a:A b:B");
    let draggable = true, show = () => {};
    const onAfterDragRow = () => { draggable = false; flushSync(() => show()); };
    function App() {
      const [, update] = useState(0);
      show = () => update(value => value + 1);
      return <CominsTable {...{ columns, data, getRowId, onChangeData: () => {}, onAfterDragRow, rowProps: { draggable: true },
        rowGrouping: grouping("A B", { groupDraggable: draggable, onChangeGroups: changedGroups }) } as never} />;
    }
    render(<App />);
    const handle = find("group-drag-handle-A");
    hit = () => find("row-a");
    fire(find("row-drag-handle-a"), "pointerdown");
    fire(handle, "pointerdown");
    hit = () => find("group-row-B");
    fire(window, "pointermove");
    fire(window, "pointerup");
    expect(draggable).toBe(false);
    expect(changedGroups).not.toHaveBeenCalled();
  });

  it.each(["a column resize", "a group drag"])("clears the mark of %s when another gesture replaces it", kind => {
    render(<CominsTable {...{ columns, data: rows("a:A b:B"), getRowId, rowGrouping: grouping("A B", { onChangeGroups: () => {} }) } as never} />);
    const resize = kind === "a column resize";
    if (!resize) hit = () => find("group-row-B");
    fire(find(resize ? "resize-name" : "group-drag-handle-A"), "pointerdown");
    if (!resize) fire(window, "pointermove");
    const marks = () => host.querySelectorAll("[data-resizing='true'], [data-comins-group-drag-source='true'], [data-comins-group-drop-position]").length;
    expect(marks()).toBeGreaterThan(0);
    fire(find("cell-a-name"), "pointerdown");
    expect(marks()).toBe(0);
    fire(window, "pointerup");
  });

  it("does not drop a tree row from a cell cleanup of the new tree", () => {
    const changed = vi.fn(), after = vi.fn();
    const tree = (spec: string, version?: string): CominsTreeNode<Row>[] => rows(spec, version).map(item => ({ item }));
    const table = (data: CominsTreeNode<Row>[]) => <CominsTable {...{ tree: true, columns: cleanupColumns, data, getRowId, treeRowDrag: { allowReparent: true }, onChangeData: changed, onAfterDragRow: after, rowProps: { draggable: true } } as never} />;
    render(table(tree("a b c")));
    act(() => find("row-drag-handle-b").focus());
    act(() => { key(find("row-drag-handle-b"), " "); });
    act(() => { key(window, "ArrowUp"); });
    const attempt = vi.fn(() => { key(window, "Enter"); });
    hooks.cellCleanup = attempt;
    render(table(tree("a b c d", "2")));
    expect(attempt).toHaveBeenCalledOnce();
    expect(changed).not.toHaveBeenCalled();
    expect(after).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ reason: "stale-target", result: "cancelled" }));
  });

  it("does not select a deleted row between two rows of a filtered table", () => {
    const ref = createRef<CominsTableRef<Row>>(), selected = vi.fn();
    const columnFiltering = { model: [{ columnId: "name", operator: "notEquals", value: "none" }], onChangeModel: () => {} };
    const table = (spec: string) => <CominsTable {...{ ref, columns: columns.map(column => ({ ...column, filter: { kind: "text" } })), data: rows(spec), getRowId, columnFiltering, onChangeSelection: selected } as never} />;
    render(table("a b c d"));
    fire(find("cell-a-name"), "click");
    selected.mockClear();
    const attempt = vi.fn(() => { send(find("cell-c-name"), "click", { shiftKey: true }); });
    hooks.passive = attempt;
    render(table("a c d"));
    expect(attempt).toHaveBeenCalledOnce();
    expect(selected).toHaveBeenCalled();
    for (const [selection] of selected.mock.calls) expect(selection.rowIds).not.toContain("b");
    expect(ref.current!.getSelection().rowIds).not.toContain("b");
  });

  it("extends a cell range to the row under the pointer from a cell's layout effect", () => {
    const ref = createRef<CominsTableRef<Row>>();
    const table = (spec: string) => <CominsTable {...{ ref, columns: cleanupColumns, data: rows(spec), getRowId } as never} />;
    render(table("a b c"));
    fire(find("cell-a-name"), "pointerdown");
    const attempt = vi.fn(() => { hit = () => find("cell-b-name"); send(window, "pointermove"); });
    render(table("a b c"));
    hooks.cellLayout = attempt;
    render(table("x a b c"));
    fire(window, "pointerup");
    expect(attempt).toHaveBeenCalledOnce();
    expect(ref.current!.getSelection().range?.focus.rowId).toBe("b");
  });

  it("does not paste the following copied rows with Ctrl+V when the first row was deleted", () => {
    const changed = vi.fn();
    const table = (spec: string, version: string) => <CominsTable {...{ columns, data: rows(spec, version), getRowId, onChangeData: changed } as never} />;
    const press = (id: string, value: string) => find(id).dispatchEvent(new KeyboardEvent("keydown", { key: value, ctrlKey: true, bubbles: true, cancelable: true }));
    render(table("a b c d", "1"));
    fire(find("cell-c-name"), "click");
    fire(find("cell-d-name"), "click", { shiftKey: true });
    act(() => { press("cell-c-name", "c"); press("cell-a-name", "v"); });
    expect(names(changed.mock.lastCall![0])).toBe("1c 1d 1c 1d");
    changed.mockClear();
    const attempt = vi.fn(() => { press("cell-a-name", "v"); });
    hooks.passive = attempt;
    render(table("b c d", "2"));
    expect(attempt).toHaveBeenCalledOnce();
    expect(changed).not.toHaveBeenCalled();
  });

  it("does not paste the following lines when the first row was deleted", () => {
    const changed = vi.fn();
    const table = (spec: string, version: string) => <CominsTable {...{ columns, data: rows(spec, version), getRowId, clipboardPaste: true, onChangeData: changed } as never} />;
    render(table("a b c", "1"));
    const attempt = vi.fn(() => {
      const event = new Event("paste", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "clipboardData", { value: { types: ["text/plain"], getData: () => "P\nQ" } });
      find("cell-a-name").dispatchEvent(event);
    });
    hooks.passive = attempt;
    render(table("b c", "2"));
    expect(attempt).toHaveBeenCalledOnce();
    expect(changed).not.toHaveBeenCalled();
  });

  it("copies a grouped table in the order set just before, while new rows arrive", () => {
    const ref = createRef<CominsTableRef<Row>>();
    const table = (version: string) => <CominsTable {...{ ref, columns, data: rows("a:A b:A c:A", version), getRowId, rowGrouping: grouping("A") } as never} />;
    render(table("1"));
    fire(find("cell-a-name"), "click");
    fire(find("cell-c-name"), "click", { shiftKey: true });
    let order = "";
    hooks.parent = () => {
      ref.current!.setSortModel([{ columnId: "name", direction: "desc" }]);
      order = ref.current!.getSelectedCells().map(cell => cell.rowId).join("");
    };
    render(table("2"));
    expect(order).toBe("cba");
  });

  it("does not edit grouped rows that were replaced before they were displayed", () => {
    const changed = vi.fn(), ref = createRef<CominsTableRef<Row>>(), first = rows("a:A b:A"), second = rows("a:A b:A", "2");
    const table = (data: Row[]) => <Parent><CominsTable {...{ ref, columns, data, getRowId, clipboardPaste: true, onChangeData: changed, rowGrouping: grouping("A") } as never} /></Parent>;
    const draw = (data: Row[]) => root.render(strict ? <StrictMode>{table(data)}</StrictMode> : table(data));
    act(() => draw(first));
    const attempt = vi.fn(() => {
      const event = new Event("paste", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "clipboardData", { value: { types: ["text/plain"], getData: () => "P" } });
      find("cell-a-name").dispatchEvent(event);
    });
    act(() => {
      flushSync(() => draw(second));
      hooks.parent = attempt;
      flushSync(() => draw(first));
    });
    expect(attempt).toHaveBeenCalledOnce();
    for (const [data] of changed.mock.calls) expect(names(data)).toBe("P 1b");
    expect(find("cell-b-name").textContent).toBe("1b");
  });

  it("reports one selection change when a filter and cellSelection change together", () => {
    const selected = vi.fn(), data = rows("a b c"), filterable = columns.map(column => ({ ...column, filter: { kind: "text" } }));
    const table = (value: string, cellSelection: boolean) => <CominsTable {...{ columns: filterable, data, getRowId, cellSelection, onChangeSelection: selected,
      columnFiltering: { model: [{ columnId: "name", operator: "notEquals", value }], onChangeModel: () => {} } } as never} />;
    render(table("none", true));
    fire(find("cell-a-name"), "click");
    fire(find("cell-b-name"), "click", { ctrlKey: true });
    selected.mockClear();
    render(table("1a", false));
    expect(selected).toHaveBeenCalledOnce();
    expect(selected.mock.lastCall![0]).toMatchObject({ cell: null, range: null });
  });

  it("moves the focus to the group that hides a row whose ID is NaN", () => {
    const data = rows("a:A b:B"), id = (row: Row) => row.id === "b" ? Number.NaN : row.id;
    const table = (expandedGroupIds: string[]) => <CominsTable {...{ columns, data, getRowId: id, rowGrouping: grouping("A B", { expandedGroupIds }) } as never} />;
    render(table(["A", "B"]));
    act(() => find("cell-NaN-name").focus());
    render(table(["A"]));
    expect((document.activeElement as HTMLElement).dataset.testid).toBe("group-toggle-B");
  });

  it.each(["a new block", "a removed block"])("checks disabled Viewport rows by their own index when copying during %s", change => {
    const signal = new AbortController().signal, ids = "a b c d e f g h".split(" "), datasource = { revision: "r" }, onViewportRequest = () => {};
    const viewport = (...starts: number[]) => starts.reduce((data, startIndex) => {
      const request = { startIndex, endIndex: startIndex + 2, requestId: `r${startIndex}`, revision: "r", signal, retainRange: { startIndex: 0, endIndex: 8 } };
      return reduceCominsViewportData(reduceCominsViewportData(data, { type: "request", request }), { type: "success", request, rows: rows(ids.slice(startIndex, startIndex + 2).join(" ")) });
    }, createCominsViewportData<Row>({ revision: "r", rowCount: 8, blockSize: 2 }));
    const ref = createRef<CominsTableRef<Row>>(), seen: string[] = [];
    const disabled = (row: Row, index: number) => { seen.push(`${row.id}${index}`); return false; };
    const table = (...starts: number[]) => <CominsTable {...{ ref, columns, data: viewport(...starts), getRowId, viewportDatasource: datasource, onViewportRequest, rowProps: { disabled } } as never} />;
    render(table(0, 2));
    act(() => ref.current!.setSelectedRows([1, 2]));
    let copied: string[] = [];
    hooks.parent = () => { seen.length = 0; ref.current!.copySelection("rows").catch(() => {}); copied = [...new Set(seen)]; };
    render(change === "a new block" ? table(0, 2, 4) : table(2));
    expect(copied).toEqual(["b1", "c2"]);
    // 표가 조정했지만 아직 그리지 않은 때의 Ctrl+C는 화면의 행을 그 행의 인덱스로 복사한다.
    for (const starts of [[0, 2], [2]]) {
      copied = [];
      const attempt = vi.fn(() => {
        seen.length = 0;
        find("cell-c-name").dispatchEvent(new KeyboardEvent("keydown", { key: "c", ctrlKey: true, bubbles: true, cancelable: true }));
        copied = [...new Set(seen)];
      });
      hooks.passive = attempt;
      render(table(...starts));
      expect(attempt).toHaveBeenCalledOnce();
      expect(copied).toEqual(["c2"]);
    }
  });
});

describe.skipIf(!Activity)("a hidden useCominsViewport", () => {
  it("reports and shows the same edit", async () => {
    const Hidden = Activity!, edited = vi.fn();
    let current!: ReturnType<typeof useCominsViewport<Row>>;
    const getRows = () => rows("a b");
    function Harness() {
      current = useCominsViewport<Row>({ rowCount: 2, blockSize: 2, queryKey: "q", getRows, onEdit: edited });
      return null;
    }
    const render = (mode: "visible" | "hidden") => act(() => root.render(<Hidden mode={mode}><Harness /></Hidden>));
    render("visible");
    const request = { revision: "q", requestId: "1", startIndex: 0, endIndex: 2, retainRange: { startIndex: 0, endIndex: 2 }, signal: new AbortController().signal };
    await act(async () => { await current.tableProps.onViewportRequest(request); });
    render("hidden");
    await act(async () => current.tableProps.onChangeData(reduceCominsViewportData(current.data, { type: "patch", changes: [{ index: 0, row: { id: "a", group: "g", name: "edited" } }] })));
    render("visible");
    expect(edited).not.toHaveBeenCalled();
    expect(current.data.blocks[0]!.rows[0]!.name).toBe("1a");
  });
});
