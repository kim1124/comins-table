// @vitest-environment jsdom
import { act, Activity, createRef, Fragment, StrictMode, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CominsTable, createCominsTableTransferCoordinator, createCominsViewportData, reduceCominsViewportData, type CominsTableRef, type CominsTreeNode,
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
  getGroupId: (group: Group) => group.id, getRowGroupId: (row: Row) => row.group,
  setRowGroupId: ({ row, toGroupId }: { row: Row; toGroupId: string }) => ({ ...row, group: toGroupId }), ...extra,
});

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
const paste = (id: string, text: string) => {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", { value: { types: ["text/plain"], getData: () => text } });
  find(id).dispatchEvent(event);
};
function Sibling() { useLayoutEffect(() => runHook("sibling")); return null; }
function Parent({ children }: { children: ReactNode }) {
  useLayoutEffect(() => runHook("parent"));
  useEffect(() => runHook("passive"));
  return <><Sibling />{children}</>;
}
function HookCell({ row }: { row: Row }) {
  useLayoutEffect(() => runHook("cellLayout"));
  useLayoutEffect(() => () => runHook("cellCleanup"));
  return <>{row.name}</>;
}
const hookColumns = [{ field: "name", width: 100, cell: { render: ({ row }: { row: { data: Row } }) => <HookCell row={row.data} /> } }, columns[1]!];

describe.each([false, true])("application callbacks and effects that change the table (StrictMode: %s)", strict => {
  const render = (content: ReactNode) => act(() => root.render(strict ? <StrictMode><Parent>{content}</Parent></StrictMode> : <Parent>{content}</Parent>));

  describe("an edit whose callback replaces the rows", () => {
    const more = "a:A b:A x:B new:B";
    const start = (props: (replace: () => void) => object) => {
      const changed = vi.fn(), after = vi.fn(), ref = createRef<CominsTableRef<Row>>();
      let replaced = false;
      const replace = vi.fn(() => {
        if (replaced) return;
        replaced = true;
        flushSync(() => setData(rows(more, "2")));
      });
      let setData!: (data: Row[]) => void;
      const extra = props(replace);
      function App() {
        const [data, set] = useState(() => rows("a:A b:A x:B"));
        setData = set;
        return <CominsTable {...{ ref, columns, data, getRowId, rowProps: { draggable: true }, clipboardPaste: true, fillHandle: true, onChangeData: changed, onAfterDragRow: after, ...extra } as never} />;
      }
      render(<App />);
      return { after, changed, ref, replace };
    };
    const kept = ({ changed, replace }: ReturnType<typeof start>) => {
      expect(replace).toHaveBeenCalled();
      expect(changed).not.toHaveBeenCalled();
      expect(find("cell-new-name").textContent).toBe("2new");
      expect(find("cell-a-name").textContent).toBe("2a");
    };

    it("keeps the new rows when setRowGroupId replaces them during a drop", () => {
      const table = start(replace => ({ rowGrouping: grouping("A B", {
        setRowGroupId: ({ row, toGroupId }: { row: Row; toGroupId: string }) => { replace(); return { ...row, group: toGroupId }; },
      }) }));
      hit = () => find("cell-x-name");
      fire(find("row-drag-handle-a"), "pointerdown");
      fire(window, "pointermove");
      fire(window, "pointerup");
      kept(table);
      expect(table.after).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ result: "rejected", reason: "stale-target" }));
      expect(table.after.mock.lastCall![0].row.data.name).toBe("2a");
    });

    it("does not move a row to a group that setRowGroupId removed", () => {
      const changed = vi.fn(), after = vi.fn(), data = rows("a:A b:A x:B");
      let setGroups!: (ids: string) => void;
      const setRowGroupId = vi.fn(({ row, toGroupId }: { row: Row; toGroupId: string }) => { flushSync(() => setGroups("A")); return { ...row, group: toGroupId }; });
      function App() {
        const [ids, set] = useState("A B");
        setGroups = set;
        return <CominsTable {...{ columns, data, getRowId, rowProps: { draggable: true }, onChangeData: changed, onAfterDragRow: after, rowGrouping: grouping(ids, { setRowGroupId }) } as never} />;
      }
      render(<App />);
      hit = () => find("cell-x-name");
      fire(find("row-drag-handle-a"), "pointerdown");
      fire(window, "pointermove");
      fire(window, "pointerup");
      expect(setRowGroupId).toHaveBeenCalledOnce();
      expect(changed).not.toHaveBeenCalled();
      expect(after).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ result: "rejected", reason: "stale-target" }));
    });

    it.each([["the row dropped on", { a: "A", b: "A", x: "A" }], ["the moved row", { a: "A", b: "A", x: "B", moved: "A" }], ["the row being moved", { a: "B", b: "A", x: "B", moved: "B" }]])("does not move a row when setRowGroupId changes the group of %s", (_, nextMembers) => {
      const changed = vi.fn(), after = vi.fn(), data = rows("a:A b:A x:B");
      let setMembers!: (members: Record<string, string>) => void;
      const setRowGroupId = vi.fn(({ row }: { row: Row }) => { flushSync(() => setMembers(nextMembers)); return { ...row, group: "moved" }; });
      function App() {
        const [members, set] = useState<Record<string, string>>({ a: "A", b: "A", x: "B", moved: "B" });
        setMembers = set;
        return <CominsTable {...{ columns, data, getRowId, rowProps: { draggable: true }, onChangeData: changed, onAfterDragRow: after,
          rowGrouping: grouping("A B", { setRowGroupId, getRowGroupId: (row: Row) => members[row.group === "moved" ? "moved" : row.id] }) } as never} />;
      }
      render(<App />);
      hit = () => find("cell-x-name");
      fire(find("row-drag-handle-a"), "pointerdown");
      fire(window, "pointermove");
      fire(window, "pointerup");
      expect(setRowGroupId).toHaveBeenCalledOnce();
      expect(changed).not.toHaveBeenCalled();
      expect(after).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ result: "rejected", reason: "stale-target" }));
    });

    it("keeps the new rows when parseClipboard replaces them during a paste", () => {
      const table = start(replace => ({ columns: [{ ...columns[0], cell: { parseClipboard: ({ text }: { text: string }) => { replace(); return text; } } }, columns[1]] }));
      act(() => paste("cell-a-name", "P"));
      kept(table);
    });

    it("keeps the new rows when validateFill replaces them during a fill", () => {
      const table = start(replace => ({ columns: [{ ...columns[0], cell: { validateFill: () => { replace(); return true; } } }, columns[1]] }));
      fire(find("cell-a-name"), "click");
      fire(find("cell-b-name"), "click", { shiftKey: true });
      let filled: boolean | undefined;
      act(() => { filled = table.ref.current!.fillSelection("down"); });
      kept(table);
      expect(filled).toBe(false);
    });
  });

  it("replaces an input value that onChange made the table discard", () => {
    const changed = vi.fn();
    let setData!: (data: Row[]) => void;
    const onChange = vi.fn(() => { flushSync(() => setData([...rows("a"), ...rows("b", "2")])); });
    const inputColumns = [{ field: "name", width: 100, cell: { components: [{ type: "input", onChange, props: ({ value }: { value: string }) => ({ value }) }] } }, columns[1]];
    function App() {
      const [data, set] = useState(() => rows("a b"));
      setData = set;
      return <CominsTable {...{ columns: inputColumns, data, getRowId, onChangeData: changed } as never} />;
    }
    render(<App />);
    fire(find("row-a"), "click");
    const input = find("cell-a-name").querySelector("input")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "typed");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    act(() => { key(input, "Enter"); });
    expect(onChange).toHaveBeenCalledOnce();
    const accepted = changed.mock.calls.length > 0;
    expect(input.value).toBe(accepted ? "typed" : "1a");
    if (accepted) expect(names(changed.mock.lastCall![0])).toBe("typed 2b");
  });

  describe("a transfer whose policy changes", () => {
    const setup = (kind: "row" | "group", config: (allow: () => boolean, rerender: () => void) => { source?: object; canTransfer: () => boolean }, targetColumns: object[] = columns) => {
      const transferred = vi.fn(), after = vi.fn();
      const coordinator = createCominsTableTransferCoordinator<Row, Group>({ onTransfer: transferred });
      const state = { allow: true, targetGroups: "A T" };
      const source = rows("a:A b:A"), target = rows("t:T");
      let update!: () => void;
      const getConfig = () => { const { allow } = state; return config(() => allow, () => flushSync(update)); };
      const sourceGrouping = kind === "group" ? grouping("A") : grouping("T A"), targetGrouping = grouping("T");
      function App() {
        const [, set] = useState(0);
        update = () => set(value => value + 1);
        const { canTransfer, source: sourceProps } = getConfig();
        const common = { getRowId, rowProps: { draggable: true } };
        return <Parent>
          <CominsTable {...{ ...common, columns, "data-testid": "source", data: source, rowGrouping: sourceGrouping, onAfterDragRow: after, tableTransfer: { coordinator, scope: "x", tableId: "source" }, ...sourceProps } as never} />
          <CominsTable {...{ ...common, columns: targetColumns, "data-testid": "target", data: target, rowGrouping: targetGrouping, tableTransfer: { coordinator, canTransfer, scope: "x", tableId: "target" } } as never} />
        </Parent>;
      }
      act(() => root.render(strict ? <StrictMode><App /></StrictMode> : <App />));
      hit = () => find(kind === "row" ? "row-t" : "group-row-T", "target");
      fire(find(kind === "row" ? "row-drag-handle-a" : "group-drag-handle-A", "source"), "pointerdown");
      return { after, state, transferred, update: () => act(() => update()) };
    };

    it("rejects a row when the last onRowDrag makes canTransfer refuse it", () => {
      const calls: boolean[] = [];
      let forbid = () => {};
      const { after, state, transferred } = setup("row", (allow, rerender) => ({ canTransfer: allow, source: { onRowDrag: ({ target }: { target: { tableId?: string; valid: boolean } }) => {
        if (target.tableId !== "target") return;
        calls.push(target.valid);
        forbid();
        rerender();
      } } }));
      hit = () => null;
      fire(window, "pointermove");
      forbid = () => { state.allow = false; };
      hit = () => find("row-t", "target");
      calls.length = 0;
      fire(window, "pointerup");
      expect(calls[0]).toBe(true);
      expect(transferred).not.toHaveBeenCalled();
      expect(after).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ result: "rejected" }));
    });

    it("rejects a group when canTransfer refuses it after the last check", () => {
      const { state, transferred } = setup("group", (allow, rerender) => ({ canTransfer: () => {
        const allowed = allow();
        if (allowed) { state.allow = false; rerender(); }
        return allowed;
      } }));
      fire(window, "pointerup");
      expect(state.allow).toBe(false);
      expect(transferred).not.toHaveBeenCalled();
    });

    it.each(["row", "group"] as const)("uses the new policy for a %s dropped from a cell's layout effect", kind => {
      const { state, transferred, update } = setup(kind, allow => ({ canTransfer: allow }), hookColumns);
      fire(window, "pointermove");
      const attempt = vi.fn(() => { send(window, "pointerup"); });
      state.allow = false;
      hooks.cellLayout = attempt;
      update();
      expect(attempt).toHaveBeenCalledOnce();
      expect(transferred).not.toHaveBeenCalled();
    });

    it("still transfers an allowed row", () => {
      const { after, transferred } = setup("row", allow => ({ canTransfer: allow }));
      fire(window, "pointermove");
      fire(window, "pointerup");
      expect(transferred).toHaveBeenCalledOnce();
      expect(after).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ result: "moved" }));
    });
  });

  it.each(["row", "group"] as const)("does not report a duplicate %s after canTransfer replaced the target's rows", kind => {
    const transferred = vi.fn(), refused = vi.fn(), after = vi.fn();
    const coordinator = createCominsTableTransferCoordinator<Row, Group>({ onTransfer: transferred, onTransferRejected: refused });
    const source = rows("a:A"), first = { data: rows("a:A t:T"), ids: "A T" }, next = { data: rows("t:T"), ids: "T" };
    let setTarget!: (value: typeof first) => void, armed = false, skip = 0, replaced = 0;
    const replace = () => { if (armed && skip-- <= 0) { armed = false; replaced++; flushSync(() => setTarget(next)); } };
    const canTransfer = () => { replace(); return true; };
    const resolveConflict = vi.fn(() => "reject" as const);
    const sourceGrouping = grouping("A T");
    function App() {
      const [target, set] = useState(first);
      setTarget = set;
      const common = { columns, getRowId, rowProps: { draggable: true } };
      return <>
        <CominsTable {...{ ...common, "data-testid": "source", data: source, rowGrouping: sourceGrouping, onAfterDragRow: after, tableTransfer: { coordinator, scope: "x", tableId: "source" } } as never} />
        <CominsTable {...{ ...common, "data-testid": "target", data: target.data, rowGrouping: grouping(target.ids), tableTransfer: { coordinator, canTransfer, resolveConflict, scope: "x", tableId: "target" } } as never} />
      </>;
    }
    render(<App />);
    hit = () => find(kind === "row" ? "row-t" : "group-row-T", "target");
    fire(find(kind === "row" ? "row-drag-handle-a" : "group-drag-handle-A", "source"), "pointerdown");
    fire(window, "pointermove");
    // canTransfer는 놓을 때 위치를 확인하며 한 번, 드롭 직전에 한 번 더 불린다.
    skip = 1;
    armed = true;
    fire(window, "pointerup");
    expect(replaced).toBe(1);
    expect(resolveConflict).not.toHaveBeenCalled();
    expect(transferred).not.toHaveBeenCalled();
    expect(refused).not.toHaveBeenCalled();
    if (kind === "row") expect(after).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ result: "rejected", reason: "stale-target" }));
  });

  it.each(["row", "group"] as const)("resolves a duplicate %s with the resolveConflict that the last canTransfer left", kind => {
    const transferred = vi.fn(), refused = vi.fn(), overwrite = vi.fn(() => "overwrite" as const), reject = vi.fn(() => "reject" as const);
    const coordinator = createCominsTableTransferCoordinator<Row, Group>({ onTransfer: transferred, onTransferRejected: refused });
    const source = rows("a:A"), target = rows("a:A t:T"), sourceGrouping = grouping("A T"), targetGrouping = grouping("A T");
    let setPolicy!: (policy: () => unknown) => void, calls = Infinity;
    const canTransfer = () => { if (calls-- === 0) flushSync(() => setPolicy(() => reject)); return true; };
    function App() {
      const [resolveConflict, set] = useState<() => unknown>(() => overwrite);
      setPolicy = set;
      const common = { columns, getRowId, rowProps: { draggable: true } };
      return <>
        <CominsTable {...{ ...common, "data-testid": "source", data: source, rowGrouping: sourceGrouping, tableTransfer: { coordinator, scope: "x", tableId: "source" } } as never} />
        <CominsTable {...{ ...common, "data-testid": "target", data: target, rowGrouping: targetGrouping, tableTransfer: { coordinator, canTransfer, resolveConflict, scope: "x", tableId: "target" } } as never} />
      </>;
    }
    render(<App />);
    hit = () => find(kind === "row" ? "row-t" : "group-row-T", "target");
    fire(find(kind === "row" ? "row-drag-handle-a" : "group-drag-handle-A", "source"), "pointerdown");
    fire(window, "pointermove");
    // 두 번째 호출은 드롭 직전의 마지막 확인이다.
    calls = 1;
    fire(window, "pointerup");
    expect(overwrite).not.toHaveBeenCalled();
    expect(reject).toHaveBeenCalled();
    expect(transferred).not.toHaveBeenCalled();
    expect(refused).toHaveBeenCalledOnce();
  });

  it.each([true, false])("transfers a row only when the last canTransfer keeps its group in the target (changed: %s)", change => {
    const transferred = vi.fn(), after = vi.fn(), coordinator = createCominsTableTransferCoordinator<Row, Group>({ onTransfer: transferred });
    const source = rows("a:A"), target = rows("t:A"), sourceGrouping = grouping("A"), targetGroups = grouping("A B");
    let setMember!: (group: string) => void, calls = Infinity;
    const canTransfer = () => { if (calls-- === 0) flushSync(() => setMember(change ? "B" : "A")); return true; };
    function App() {
      const [member, set] = useState("A");
      const [, update] = useState(0);
      setMember = group => { set(group); update(value => value + 1); };
      const common = { columns, getRowId, rowProps: { draggable: true } };
      return <>
        <CominsTable {...{ ...common, "data-testid": "source", data: source, rowGrouping: sourceGrouping, onAfterDragRow: after, tableTransfer: { coordinator, scope: "x", tableId: "source" } } as never} />
        <CominsTable {...{ ...common, "data-testid": "target", data: target, rowGrouping: { ...targetGroups, getRowGroupId: (row: Row) => row.id === "a" ? member : "A" }, tableTransfer: { coordinator, canTransfer, scope: "x", tableId: "target" } } as never} />
      </>;
    }
    render(<App />);
    hit = () => find("row-t", "target");
    fire(find("row-drag-handle-a", "source"), "pointerdown");
    fire(window, "pointermove");
    calls = 1;
    fire(window, "pointerup");
    expect(calls).toBeLessThan(0);
    expect(transferred).toHaveBeenCalledTimes(change ? 0 : 1);
    expect(after).toHaveBeenCalledExactlyOnceWith(expect.objectContaining(change ? { result: "rejected", reason: "stale-target" } : { result: "moved" }));
  });

  it.each([["A", "A", "A", 1], ["B", "A", "A", 0], ["B", "A", "B", 0], ["A", "A", "B", 0]] as const)(
    "transfers a group only when its row stays in the group before canTransfer (%s), after it (%s), and after resolveConflict (%s)", (before, checked, resolved, count) => {
      const transferred = vi.fn(), coordinator = createCominsTableTransferCoordinator<Row, Group>({ onTransfer: transferred });
      const source = rows("a"), target = rows("t"), sourceGroups = grouping("A"), targetGroups = grouping("A B");
      let setMember!: (group: string) => void, calls = Infinity;
      const canTransfer = () => { if (calls-- === 0) flushSync(() => setMember(checked)); return true; };
      const resolveConflict = vi.fn(() => { flushSync(() => setMember(resolved)); return "overwrite" as const; });
      function App() {
        const [member, set] = useState<string>(before);
        const [, update] = useState(0);
        setMember = group => { set(group); update(value => value + 1); };
        const common = { columns, getRowId };
        return <>
          <CominsTable {...{ ...common, "data-testid": "source", data: source, rowGrouping: { ...sourceGroups, getRowGroupId: () => "A" }, tableTransfer: { coordinator, scope: "x", tableId: "source" } } as never} />
          <CominsTable {...{ ...common, "data-testid": "target", data: target, rowGrouping: { ...targetGroups, getRowGroupId: (row: Row) => row.id === "a" ? member : "A" }, tableTransfer: { coordinator, canTransfer, resolveConflict, scope: "x", tableId: "target" } } as never} />
        </>;
      }
      render(<App />);
      hit = () => find("group-row-A", "target");
      fire(find("group-drag-handle-A", "source"), "pointerdown");
      fire(window, "pointermove");
      calls = 1;
      fire(window, "pointerup");
      expect(resolveConflict).toHaveBeenCalled();
      expect(transferred).toHaveBeenCalledTimes(count);
    });

  it.each([["A", "A", "A", 1], ["A", "B", "A", 0], ["A", "A", "B", 0]] as const)(
    "transfers a row only when it stays in the group before canTransfer (%s), after it (%s), and after resolveConflict (%s)", (before, checked, resolved, count) => {
      const transferred = vi.fn(), after = vi.fn(), coordinator = createCominsTableTransferCoordinator<Row, Group>({ onTransfer: transferred });
      const source = [{ id: "a", group: "A", name: "source" }] as Row[], target = [{ id: "a", group: "A", name: "target" }, ...rows("t:A")] as Row[];
      const sourceGrouping = grouping("A"), targetGroups = grouping("A B");
      let setMember!: (group: string) => void, calls = Infinity;
      const canTransfer = () => { if (calls-- === 0) flushSync(() => setMember(checked)); return true; };
      const resolveConflict = vi.fn(() => { flushSync(() => setMember(resolved)); return "overwrite" as const; });
      function App() {
        const [member, set] = useState<string>(before);
        const [, update] = useState(0);
        setMember = group => { set(group); update(value => value + 1); };
        const common = { columns, getRowId, rowProps: { draggable: true } };
        return <>
          <CominsTable {...{ ...common, "data-testid": "source", data: source, rowGrouping: sourceGrouping, onAfterDragRow: after, tableTransfer: { coordinator, scope: "x", tableId: "source" } } as never} />
          <CominsTable {...{ ...common, "data-testid": "target", data: target, rowGrouping: { ...targetGroups, getRowGroupId: (row: Row) => row === source[0] ? member : "A" }, tableTransfer: { coordinator, canTransfer, resolveConflict, scope: "x", tableId: "target" } } as never} />
        </>;
      }
      render(<App />);
      hit = () => find("row-t", "target");
      fire(find("row-drag-handle-a", "source"), "pointerdown");
      fire(window, "pointermove");
      calls = 1;
      fire(window, "pointerup");
      expect(resolveConflict).toHaveBeenCalledOnce();
      expect(transferred).toHaveBeenCalledTimes(count);
      expect(after).toHaveBeenCalledExactlyOnceWith(expect.objectContaining(count ? { result: "moved" } : { result: "rejected", reason: "stale-target" }));
    });

  it.each(["restores", "unmounts"])("stops comparing a drop when reading a target row %s the target", change => {
    const transferred = vi.fn(), after = vi.fn(), coordinator = createCominsTableTransferCoordinator<Row, Group>({ onTransfer: transferred });
    const source = [{ id: "a", group: "A", name: "source" }] as Row[], target = [{ id: "a", group: "A", name: "target" }, ...rows("t:A")] as Row[];
    const sourceGrouping = grouping("A"), targetGroups = grouping("A B");
    let use!: (step: number) => void, stage = 0, movedReads = 0;
    // 원래 함수(0) → resolveConflict 뒤 함수(1) → 첫 비교 중 다른 함수(2) → 다음 비교 중 원래 함수(0)
    const readers = [0, 1, 2].map(step => (row: Row) => {
      if (row === source[0]) { if (stage > 1) movedReads += 1; return step === 2 ? "B" : "A"; }
      if (row.id === "t" && step === 1 && stage === 1) { stage = -1; flushSync(() => use(change === "unmounts" ? -1 : 2)); stage = 2; }
      else if (row.id === "t" && step === 2 && stage === 2) { stage = -1; flushSync(() => use(1)); stage = 3; }
      return "A";
    });
    const resolveConflict = vi.fn(() => { flushSync(() => use(1)); stage = 1; return "overwrite" as const; });
    const canTransfer = () => true;
    function App() {
      const [step, set] = useState(0);
      use = set;
      const common = { columns, getRowId, rowProps: { draggable: true } };
      return <>
        <CominsTable {...{ ...common, "data-testid": "source", data: source, rowGrouping: sourceGrouping, onAfterDragRow: after, tableTransfer: { coordinator, scope: "x", tableId: "source" } } as never} />
        {step >= 0 && <CominsTable {...{ ...common, "data-testid": "target", data: target, rowGrouping: { ...targetGroups, getRowGroupId: readers[step] }, tableTransfer: { coordinator, canTransfer, resolveConflict, scope: "x", tableId: "target" } } as never} />}
      </>;
    }
    render(<App />);
    hit = () => find("row-t", "target");
    fire(find("row-drag-handle-a", "source"), "pointerdown");
    fire(window, "pointermove");
    fire(window, "pointerup");
    expect(resolveConflict).toHaveBeenCalledOnce();
    expect(stage).toBe(2);
    expect(movedReads).toBe(0);
    expect(transferred).not.toHaveBeenCalled();
    expect(after).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ result: "rejected", reason: "stale-target" }));
  });

  const targetChanges = ["unmounts", ...(Activity ? ["is hidden"] : []), "receives new data", "receives new groups", "turns row grouping off", "receives another getRowGroupId", "stays while the source receives another getRowGroupId"];
  it.each(targetChanges.flatMap(change => [["before the result", "t", change], ["with the result", "a", change]] as const))("rejects a drop when, while it is compared %s by reading %s, the target %s", (_when, readId, change) => {
    const transferred = vi.fn(), after = vi.fn(), coordinator = createCominsTableTransferCoordinator<Row, Group>({ onTransfer: transferred });
    const source = rows("a:A"), target = rows("t:A"), sourceGrouping = grouping("A"), targetGroups = grouping("A B");
    let replace!: () => void, remove!: () => void, calls = Infinity, reads = -1;
    const canTransfer = () => { if (calls-- === 0) { flushSync(replace); reads = 0; } return true; };
    const first = (row: Row) => { if (row.id === readId && reads >= 0 && ++reads === 1) flushSync(remove); return "A"; };
    const second = () => "A", newData = rows("x:A"), newGroups = [...targetGroups.groups].reverse();
    function App() {
      const [read, set] = useState(() => first);
      const [changed, apply] = useState(false);
      replace = () => set(() => second);
      remove = () => apply(true);
      const is = (name: string) => changed && change === name;
      const Boundary = change === "is hidden" ? Activity : Fragment;
      const boundaryProps = (change === "is hidden" ? { mode: changed ? "hidden" : "visible" } : {}) as object;
      const common = { columns, getRowId, rowProps: { draggable: true } };
      return <>
        <CominsTable {...{ ...common, "data-testid": "source", data: source, rowGrouping: is("stays while the source receives another getRowGroupId") ? { ...sourceGrouping, getRowGroupId: () => "B" } : sourceGrouping, onAfterDragRow: after, tableTransfer: { coordinator, scope: "x", tableId: "source" } } as never} />
        {!is("unmounts") && <Boundary {...boundaryProps}>
          <CominsTable {...{ ...common, "data-testid": "target", data: is("receives new data") ? newData : target,
            rowGrouping: is("turns row grouping off") ? undefined : { ...targetGroups, groups: is("receives new groups") ? newGroups : targetGroups.groups, getRowGroupId: is("receives another getRowGroupId") ? () => "B" : read },
            tableTransfer: { coordinator, canTransfer, scope: "x", tableId: "target" } } as never} />
        </Boundary>}
      </>;
    }
    render(<App />);
    hit = () => find("row-t", "target");
    fire(find("row-drag-handle-a", "source"), "pointerdown");
    fire(window, "pointermove");
    calls = 1;
    fire(window, "pointerup");
    expect(reads).toBeGreaterThan(0);
    expect(transferred).not.toHaveBeenCalled();
    expect(after).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ result: "rejected", reason: "stale-target" }));
  });

  it.each([true, false])("transfers a group only when the target still puts its rows in that group (changed: %s)", change => {
    const transferred = vi.fn(), coordinator = createCominsTableTransferCoordinator<Row, Group>({ onTransfer: transferred });
    const source = rows("a b"), target = rows("t"), sourceGroups = grouping("A"), targetGroups = grouping("A B");
    let setMember!: (group: string) => void;
    const resolveConflict = vi.fn(() => { flushSync(() => setMember(change ? "B" : "A")); return "overwrite" as const; });
    function App() {
      const [member, set] = useState("A");
      const [, update] = useState(0);
      setMember = group => { set(group); update(value => value + 1); };
      const common = { columns, getRowId };
      return <>
        <CominsTable {...{ ...common, "data-testid": "source", data: source, rowGrouping: { ...sourceGroups, getRowGroupId: () => "A" }, tableTransfer: { coordinator, scope: "x", tableId: "source" } } as never} />
        <CominsTable {...{ ...common, "data-testid": "target", data: target, rowGrouping: { ...targetGroups, getRowGroupId: (row: Row) => row.id === "b" ? member : "A" }, tableTransfer: { coordinator, resolveConflict, scope: "x", tableId: "target" } } as never} />
      </>;
    }
    render(<App />);
    hit = () => find("group-row-A", "target");
    fire(find("group-drag-handle-A", "source"), "pointerdown");
    fire(window, "pointermove");
    fire(window, "pointerup");
    expect(resolveConflict).toHaveBeenCalled();
    expect(transferred).toHaveBeenCalledTimes(change ? 0 : 1);
  });

  it.each([true, false])("transfers a group only when resolveConflict keeps its members (changed: %s)", change => {
    const transferred = vi.fn(), coordinator = createCominsTableTransferCoordinator<Row, Group>({ onTransfer: transferred });
    const source = rows("a b"), target = rows("t"), sourceGroups = grouping("A B"), targetGroups = grouping("A");
    let setMember!: (group: string) => void;
    const resolveConflict = vi.fn(() => { flushSync(() => setMember(change ? "B" : "A")); return "overwrite" as const; });
    function App() {
      const [member, set] = useState("A");
      const [, update] = useState(0);
      setMember = group => { set(group); update(value => value + 1); };
      const common = { columns, getRowId };
      return <>
        <CominsTable {...{ ...common, "data-testid": "source", data: source, rowGrouping: { ...sourceGroups, getRowGroupId: (row: Row) => row.id === "b" ? member : "A" }, tableTransfer: { coordinator, scope: "x", tableId: "source" } } as never} />
        <CominsTable {...{ ...common, "data-testid": "target", data: target, rowGrouping: { ...targetGroups, getRowGroupId: () => "A" }, tableTransfer: { coordinator, resolveConflict, scope: "x", tableId: "target" } } as never} />
      </>;
    }
    render(<App />);
    hit = () => find("group-row-A", "target");
    fire(find("group-drag-handle-A", "source"), "pointerdown");
    fire(window, "pointermove");
    fire(window, "pointerup");
    expect(resolveConflict).toHaveBeenCalled();
    expect(transferred).toHaveBeenCalledTimes(change ? 0 : 1);
  });

  it("does not copy cells of one Viewport row that a new block removed before it is displayed", () => {
    const signal = new AbortController().signal, ids = "a b c d e f g h".split(" "), indexes: number[] = [];
    const viewport = (blocks: readonly number[]) => blocks.reduce((data, block) => {
      const request = { startIndex: block * 2, endIndex: block * 2 + 2, requestId: `r${block}`, revision: "r", signal, retainRange: { startIndex: 0, endIndex: 8 } };
      return reduceCominsViewportData(reduceCominsViewportData(data, { type: "request", request }), { type: "success", request, rows: rows(ids.slice(block * 2, block * 2 + 2).join(" ")) });
    }, createCominsViewportData<Row>({ revision: "r", rowCount: 8, blockSize: 2 }));
    const datasource = { revision: "r" }, onViewportRequest = () => {};
    const table = (blocks: readonly number[]) => <CominsTable {...{ columns, data: viewport(blocks), getRowId, viewportDatasource: datasource, onViewportRequest,
      rowProps: { disabled: (_: Row, index: number) => { indexes.push(index); return false; } } } as never} />;
    render(table([1, 2]));
    fire(find("cell-c-name"), "click");
    fire(find("cell-c-id"), "click", { shiftKey: true });
    indexes.length = 0;
    const attempt = vi.fn(() => {
      indexes.length = 0;
      find("cell-e-name").dispatchEvent(new KeyboardEvent("keydown", { key: "c", ctrlKey: true, bubbles: true, cancelable: true }));
      expect(indexes).not.toContain(-1);
    });
    hooks.parent = attempt;
    render(table([2, 3]));
    expect(attempt).toHaveBeenCalledOnce();
    expect(attempt).toHaveReturned();
  });

  it.each([[[0, 1, 3], 0], [[1, 2], 1]] as const)("pastes only over adjacent Viewport rows before new blocks %j are displayed", (starts, count) => {
    const signal = new AbortController().signal, ids = "a b c d e f g h".split(" "), changed = vi.fn(), failed = vi.fn();
    const viewport = (blocks: readonly number[]) => blocks.reduce((data, block) => {
      const request = { startIndex: block * 2, endIndex: block * 2 + 2, requestId: `r${block}`, revision: "r", signal, retainRange: { startIndex: 0, endIndex: 8 } };
      return reduceCominsViewportData(reduceCominsViewportData(data, { type: "request", request }), { type: "success", request, rows: rows(ids.slice(block * 2, block * 2 + 2).join(" ")) });
    }, createCominsViewportData<Row>({ revision: "r", rowCount: 8, blockSize: 2 }));
    const datasource = { revision: "r" }, onViewportRequest = () => {};
    const table = (blocks: readonly number[]) => <CominsTable {...{ columns, data: viewport(blocks), getRowId, viewportDatasource: datasource, onViewportRequest, clipboardPaste: true, onChangeData: changed, onClipboardError: failed } as never} />;
    // d(3) 다음에 화면에 나온 행은 첫 화면에서 g(6), 둘째 화면에서 e(4)다.
    render(table(count ? [1, 2, 3] : [1, 3]));
    const attempt = vi.fn(() => paste("cell-d-name", "P\nQ"));
    hooks.passive = attempt;
    render(table(starts));
    expect(attempt).toHaveBeenCalledOnce();
    expect(changed).toHaveBeenCalledTimes(count);
    expect(failed).toHaveBeenCalledTimes(1 - count);
  });

  it("keeps groups added in the commit whose cell layout effect drops a group on another table", () => {
    const transferred = vi.fn(), coordinator = createCominsTableTransferCoordinator<Row, Group>({ onTransfer: transferred });
    const source = rows("a:A"), target = rows("t:T"), before = grouping("A"), next = grouping("A B"), targetGrouping = grouping("T");
    const tables = (sourceGrouping: object) => {
      const common = { getRowId, columns: hookColumns };
      return <>
        <CominsTable {...{ ...common, "data-testid": "source", data: source, rowGrouping: sourceGrouping, tableTransfer: { coordinator, scope: "x", tableId: "source" } } as never} />
        <CominsTable {...{ ...common, columns, "data-testid": "target", data: target, rowGrouping: targetGrouping, tableTransfer: { coordinator, scope: "x", tableId: "target" } } as never} />
      </>;
    };
    render(tables(before));
    hit = () => find("group-row-T", "target");
    fire(find("group-drag-handle-A", "source"), "pointerdown");
    fire(window, "pointermove");
    const attempt = vi.fn(() => { send(window, "pointerup"); });
    hooks.cellLayout = attempt;
    render(tables(next));
    expect(attempt).toHaveBeenCalledOnce();
    for (const [result] of transferred.mock.calls) expect(result.source.groups).toEqual([{ id: "B" }]);
  });

  describe("a row drag", () => {
    const table = (data: Row[], props: object = {}) => <CominsTable {...{ columns, data, getRowId, rowProps: { draggable: true }, rowGrouping: grouping("A B"), ...props } as never} />;

    it.each(["pointerup", "pointercancel"])("reports the new row and group on a %s sent before the table's layout effects", type => {
      const after = vi.fn(), dragged = vi.fn();
      const props = { onAfterDragRow: after, onRowDrag: dragged };
      render(table(rows("a:A b:A c:B"), props));
      hit = () => find("cell-b-name");
      fire(find("row-drag-handle-a"), "pointerdown");
      fire(window, "pointermove");
      dragged.mockClear();
      const next = rows("b:A a:B c:B", "2"), attempt = vi.fn(() => { hit = () => find("cell-c-name"); send(window, type); });
      hooks.sibling = attempt;
      render(table(next, props));
      expect(attempt).toHaveBeenCalledOnce();
      expect(after).toHaveBeenCalledOnce();
      const expected = { row: { data: next[1], dataIndex: 1 }, sourceGroupId: "B" };
      expect(after.mock.lastCall![0]).toMatchObject(expected);
      expect(after.mock.lastCall![0].row.data).toBe(next[1]);
      for (const [payload] of dragged.mock.calls) expect(payload).toMatchObject(expected);
    });

    it("keeps dragging a row whose ID is NaN until the row is removed", () => {
      const after = vi.fn(), dragged = vi.fn();
      const nanId = (row: Row) => row.id === "a" ? Number.NaN : row.id;
      const show = (data: Row[]) => render(table(data, { rowGrouping: undefined, getRowId: nanId, onRowDrag: dragged, onAfterDragRow: after, onChangeData: () => {} }));
      show(rows("a b c"));
      hit = () => find("cell-c-name");
      fire(find("row-drag-handle-NaN"), "pointerdown");
      expect(after).not.toHaveBeenCalled();
      fire(window, "pointermove");
      expect(dragged).toHaveBeenCalled();
      show(rows("c b a", "2"));
      expect(after).not.toHaveBeenCalled();
      show(rows("c b", "3"));
      expect(after).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ result: "cancelled", reason: "stale-target" }));
    });
  });

  it("moves a column group before a group whose columns are replaced during the move", () => {
    const ref = createRef<CominsTableRef<Row>>(), data = rows("a");
    const table = (second: string) => <CominsTable {...{ ref, columns: ["a", second].map(id => ({ id, field: "name", label: id, width: 100 })), data, getRowId, showColumnMoveHandle: true,
      columnGroups: [{ id: "one", label: "One", children: ["a"] }, { id: "two", label: "Two", children: [second] }] } as never} />;
    render(table("b"));
    const header = (id: string) => host.querySelector<HTMLElement>(`[data-comins-column-group-id='${id}']`)!;
    hit = () => header("one");
    fire(header("two").querySelector("[data-testid^='column-group-move'], .comins-column-move-handle") ?? header("two"), "pointerdown");
    fire(window, "pointermove", { clientX: 20 });
    render(table("c"));
    hit = () => header("one");
    fire(window, "pointermove", { clientX: 30 });
    fire(window, "pointerup", { clientX: 30 });
    expect(ref.current!.getColumnLayout().order).toEqual(["c", "a"]);
  });

  it.each(["fillHandle", "loading"])("does not fill from a sibling's layout effect in the commit that turns filling off with %s", by => {
    const changed = vi.fn(), ref = createRef<CominsTableRef<Row>>(), data = rows("a b");
    const table = (off: boolean) => <CominsTable {...{ ref, columns, data, getRowId, onChangeData: changed, fillHandle: !(off && by === "fillHandle"), loading: off && by === "loading" } as never} />;
    render(table(false));
    fire(find("cell-a-name"), "click");
    fire(find("cell-b-name"), "click", { shiftKey: true });
    const { fillSelection } = ref.current!;
    const attempt = vi.fn(() => fillSelection("down"));
    hooks.sibling = attempt;
    render(table(true));
    expect(attempt).toHaveReturnedWith(false);
    expect(changed).not.toHaveBeenCalled();
  });

  it.each([true, false])("fills from a sibling's layout effect with the validateFill of that commit (allowed: %s)", allowed => {
    const changed = vi.fn(), ref = createRef<CominsTableRef<Row>>(), data = rows("a b");
    const table = (on: boolean) => {
      const next = [{ ...columns[0], cell: { validateFill: () => on === allowed } }, columns[1]];
      return <CominsTable {...{ ref, columns: next, data, getRowId, onChangeData: changed, fillHandle: on } as never} />;
    };
    render(table(false));
    fire(find("cell-a-name"), "click");
    fire(find("cell-b-name"), "click", { shiftKey: true });
    const { fillSelection } = ref.current!;
    const attempt = vi.fn(() => fillSelection("down"));
    hooks.sibling = attempt;
    render(table(true));
    expect(attempt).toHaveReturnedWith(allowed);
    expect(changed).toHaveBeenCalledTimes(allowed ? 1 : 0);
  });

  it.each(["fill", "paste"])("keeps a %s in the commit that removes only a hidden column", by => {
    const changed = vi.fn(), ref = createRef<CominsTableRef<Row>>(), data = rows("a b");
    const table = (removed: boolean) => <CominsTable {...{ ref, columns: removed ? [columns[0]] : [columns[0], { ...columns[1], hidden: true }], data, getRowId, onChangeData: changed, fillHandle: true, clipboardPaste: true } as never} />;
    render(table(false));
    expect(find("cell-a-id")).toBeNull();
    fire(find("cell-a-name"), "click");
    fire(find("cell-b-name"), "click", { shiftKey: true });
    const { fillSelection } = ref.current!;
    const attempt = vi.fn(() => { if (by === "fill") fillSelection("down"); else paste("cell-a-name", "P"); });
    hooks.parent = attempt;
    render(table(true));
    expect(attempt).toHaveBeenCalledOnce();
    expect(changed).toHaveBeenCalledOnce();
  });

  it("does not paste over a hidden column that the commit removing it shows", () => {
    const changed = vi.fn(), ref = createRef<CominsTableRef<Row>>(), data = rows("a b");
    const table = (removed: boolean) => <CominsTable {...{ ref, columns: removed ? [columns[0]] : [columns[0], { ...columns[1], hidden: true }], data, getRowId, onChangeData: changed, clipboardPaste: true } as never} />;
    render(table(false));
    fire(find("cell-a-name"), "click");
    const attempt = vi.fn(() => {
      ref.current!.setColumnLayout({ order: ["name", "id"], columns: { name: {}, id: { hidden: false } } } as never);
      paste("cell-a-name", "P\tQ");
    });
    hooks.parent = attempt;
    render(table(true));
    expect(attempt).toHaveBeenCalledOnce();
    expect(attempt).toHaveReturned();
    expect(changed).not.toHaveBeenCalled();
  });

  it.each(["fill", "paste"])("discards a %s whose callback removes a column", by => {
    const changed = vi.fn(), ref = createRef<CominsTableRef<Row>>(), data = rows("a b");
    let remove = () => {};
    const callback = vi.fn(() => remove());
    const all = [{ ...columns[0], cell: { validateFill: () => { callback(); return true; }, parseClipboard: ({ text }: { text: string }) => { callback(); return text; } } }, columns[1]];
    function App() {
      const [current, set] = useState(all);
      remove = () => flushSync(() => set(all.slice(0, 1)));
      return <CominsTable {...{ ref, columns: current, data, getRowId, onChangeData: changed, fillHandle: true, clipboardPaste: true } as never} />;
    }
    render(<App />);
    fire(find("cell-a-name"), "click");
    fire(find("cell-b-id"), "click", { shiftKey: true });
    act(() => { if (by === "fill") expect(ref.current!.fillSelection("down")).toBe(false); else paste("cell-a-name", "P\tQ"); });
    expect(callback).toHaveBeenCalled();
    expect(changed).not.toHaveBeenCalled();
  });

  it("does not paste copied cells with Ctrl+V in the commit that removes one of their columns", () => {
    const changed = vi.fn(), data = rows("a b");
    const table = (removed: boolean) => <CominsTable {...{ columns: removed ? [columns[0]] : columns, data, getRowId, onChangeData: changed } as never} />;
    const press = (id: string, value: string) => find(id).dispatchEvent(new KeyboardEvent("keydown", { key: value, ctrlKey: true, bubbles: true, cancelable: true }));
    render(table(false));
    fire(find("cell-a-name"), "click");
    fire(find("cell-a-id"), "click", { shiftKey: true });
    act(() => { press("cell-a-name", "c"); });
    const attempt = vi.fn(() => { press("cell-b-name", "v"); });
    hooks.parent = attempt;
    render(table(true));
    expect(attempt).toHaveBeenCalledOnce();
    expect(changed).not.toHaveBeenCalled();
  });

  it.each(["fill", "paste"])("does not %s over columns from a parent's layout effect in the commit that removes one of them", by => {
    const changed = vi.fn(), ref = createRef<CominsTableRef<Row>>(), data = rows("a b");
    const table = (removed: boolean) => {
      const last = { ...columns[1], cell: { validateFill: () => removed } };
      return <CominsTable {...{ ref, columns: removed ? [last] : [columns[0], last], data, getRowId, onChangeData: changed, fillHandle: true, clipboardPaste: true } as never} />;
    };
    render(table(false));
    fire(find("cell-a-name"), "click");
    fire(find("cell-a-id"), "click", { shiftKey: true });
    const { fillSelection } = ref.current!;
    const attempt = vi.fn(() => { if (by === "fill") expect(fillSelection("right")).toBe(false); else paste("cell-a-name", "P\tQ"); });
    hooks.parent = attempt;
    render(table(true));
    expect(attempt).toHaveBeenCalledOnce();
    expect(attempt).toHaveReturned();
    expect(changed).not.toHaveBeenCalled();
  });

  describe("a tree", () => {
    const tree = (version: string, expand = false): CominsTreeNode<Row>[] => [
      { item: rows("p")[0]!, expand, children: rows("x y", version).map(item => ({ item })) }, { item: rows("c")[0]! },
    ] as CominsTreeNode<Row>[];
    const list = (nodes: readonly CominsTreeNode<Row>[]): string[] => nodes.flatMap(({ item, children }) => [item.name, ...list(children ?? [])]);

    it("keeps new hidden rows when a cell cleanup edits a visible row", () => {
      const old = vi.fn(), changed = vi.fn(), first = tree("1"), next = [{ ...first[0]!, children: tree("2")[0]!.children }, first[1]!] as CominsTreeNode<Row>[];
      const ref = createRef<CominsTableRef<Row>>();
      const table = (data: CominsTreeNode<Row>[], onChangeData: () => void) => <CominsTable {...{ ref, tree: true, columns: hookColumns, data, getRowId, fillHandle: true, onChangeData } as never} />;
      render(table(first, old));
      fire(find("cell-p-name"), "click");
      fire(find("cell-c-name"), "click", { shiftKey: true });
      // React는 커밋 중 자기 이벤트를 막지만 앱이 보관한 ref 메서드는 실행된다.
      const { fillSelection } = ref.current!, attempt = vi.fn(() => { fillSelection("down"); });
      hooks.cellCleanup = attempt;
      render(table(next, changed));
      expect(attempt).toHaveBeenCalledOnce();
      expect(old).not.toHaveBeenCalled();
      expect(changed).toHaveBeenCalledOnce();
      expect(list(changed.mock.lastCall![0])).toEqual(["1p", "2x", "2y", "1p"]);
    });

    it("calls the callbacks of the commit that replaced only them", () => {
      const old = vi.fn(), changed = vi.fn(), after = vi.fn(), data = tree("1", true), treeRowDrag = {};
      const table = (onChangeData: () => void, onAfterDragRow: () => void) => <CominsTable {...{ tree: true, columns, data, getRowId, treeRowDrag, onChangeData, onAfterDragRow } as never} />;
      render(table(old, old));
      act(() => { key(find("row-drag-handle-y"), " "); });
      act(() => { key(window, "ArrowUp"); });
      hooks.sibling = () => { key(window, "Enter"); };
      render(table(changed, after));
      expect(old).not.toHaveBeenCalled();
      expect(changed).toHaveBeenCalledOnce();
      expect(after).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ result: "moved" }));
    });

    it("keeps an unapplied checkbox while another row folds and restores it when a row changes", () => {
      const checkColumns = [{ field: "name", width: 100, cell: { components: [{ type: "checkbox", props: { checked: false } }] } }];
      const table = (data: CominsTreeNode<Row>[]) => <CominsTable {...{ tree: true, columns: checkColumns, data, getRowId, onChangeData: () => {} } as never} />;
      const first = tree("1", true), box = () => find("cell-c-name").querySelector<HTMLInputElement>("input, [role='checkbox']")!;
      const isChecked = () => box().checked ?? box().getAttribute("aria-checked") === "true";
      render(table(first));
      act(() => box().click());
      expect(isChecked()).toBe(true);
      render(table([{ ...first[0]!, expand: false }, first[1]!] as CominsTreeNode<Row>[]));
      expect(isChecked()).toBe(true);
      render(table([{ ...first[0]!, expand: false, children: tree("2")[0]!.children }, first[1]!] as CominsTreeNode<Row>[]));
      expect(isChecked()).toBe(false);
    });
  });

  it("checks disabled rows by their displayed index when pasting before new rows are displayed", () => {
    const changed = vi.fn(), sorted = [{ ...columns[0] }, columns[1]];
    const disabled = (_: Row, index: number) => index === 2;
    const ref = createRef<CominsTableRef<Row>>();
    const table = (data: Row[]) => <CominsTable {...{ ref, columns: sorted, data, getRowId, rowProps: { disabled }, clipboardPaste: true, onChangeData: changed } as never} />;
    render(table(rows("a b c")));
    act(() => ref.current!.setSortModel([{ columnId: "id", direction: "asc" }] as never));
    changed.mockClear();
    // 화면에서는 c가 세 번째라 막혀 있고, 새 배열에서는 b가 세 번째다.
    hooks.passive = () => paste("cell-a-name", "P\nQ\nR");
    render(table(rows("c a b")));
    expect(changed).toHaveBeenCalledOnce();
    expect(names(changed.mock.lastCall![0])).toBe("1c P Q");
  });

  describe("a selection in a grouped table that has not applied its new rows", () => {
    const table = (ref: React.Ref<CominsTableRef<Row>>, data: Row[], selected = () => {}) =>
      <CominsTable {...{ ref, columns, data, getRowId, rowGrouping: grouping("A"), onChangeSelection: selected } as never} />;
    const values = (ref: React.RefObject<CominsTableRef<Row> | null>) => ref.current!.getSelectedCells().map(cell => cell.value);
    const select = () => { fire(find("cell-a-name"), "click"); fire(find("cell-c-name"), "click", { shiftKey: true }); };
    const named = (spec: string): Row[] => spec.split(" ").map(item => { const [id, name] = item.split("="); return { id: id!, name: name!, group: "A" }; });

    it("reads values and their order from the same rows after sorting", () => {
      const ref = createRef<CominsTableRef<Row>>();
      render(table(ref, named("a=1 b=2 c=3")));
      select();
      let read: unknown[] = [];
      hooks.parent = () => { ref.current!.setSortModel([{ columnId: "name", direction: "desc" }]); read = values(ref); };
      render(table(ref, named("a=3 b=1 c=2")));
      expect(read).toEqual(["3", "2", "1"]);
    });

    it("keeps the previous values when the anchor row is gone", () => {
      const ref = createRef<CominsTableRef<Row>>();
      render(table(ref, named("a=1 b=2 c=3")));
      select();
      let read: unknown[] = [];
      hooks.parent = () => { read = values(ref); };
      render(table(ref, named("b=2 c=3")));
      expect(read).toEqual(["1", "2", "3"]);
    });
  });

  describe("a click before a new filter result is displayed", () => {
    const filterable = columns.map(column => ({ ...column, filter: { kind: "text" } }));
    const table = (ref: React.Ref<CominsTableRef<Row>>, data: Row[]) => <CominsTable {...{ ref, columns: filterable, data, getRowId,
      columnFiltering: { model: [{ columnId: "name", operator: "notEquals", value: "hidden" }], onChangeModel: () => {} } } as never} />;

    it("starts a new selection when Shift+click finds its anchor filtered out", () => {
      const ref = createRef<CominsTableRef<Row>>(), [a, b, c] = rows("a b c") as [Row, Row, Row];
      render(table(ref, [a, b, c]));
      fire(find("cell-a-name"), "click");
      hooks.passive = () => { send(find("cell-b-name"), "click", { shiftKey: true }); };
      render(table(ref, [{ ...a, name: "hidden" }, b, c]));
      expect(ref.current!.getSelectedCells().map(cell => cell.rowId)).toEqual(["b"]);
    });

    it("keeps a range when the context menu opens on a row the new sorting puts in it", () => {
      const ref = createRef<CominsTableRef<Row>>();
      const data = [["a", "3"], ["b", "1"], ["c", "2"]].map(([id, name]) => ({ id: id!, name: name!, group: "g" }));
      render(table(ref, data));
      fire(find("cell-a-name"), "click");
      fire(find("cell-b-name"), "click", { shiftKey: true });
      act(() => {
        ref.current!.setSortModel([{ columnId: "name", direction: "asc" }]);
        send(find("cell-c-name"), "contextmenu");
      });
      expect(ref.current!.getSelectedCells().map(cell => cell.rowId).sort()).toEqual(["a", "b", "c"]);
    });
  });
});
