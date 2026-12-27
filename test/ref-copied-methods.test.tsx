// @vitest-environment jsdom
import * as React from "react";
import { act, createRef, StrictMode, useEffect, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  CominsTable, createCominsViewportData, reduceCominsViewportData, type CominsTableRef, type CominsViewportData,
} from "../src";

type Row = { group: string; id: string; name: string };
type Handle = CominsTableRef<Row>;
const getRowId = (row: Row) => row.id;
const columns = [{ field: "name", sort: true, filter: { kind: "text" } }, { field: "id" }];
/** `ids`의 각 글자가 행 하나이다. x, y는 그룹 x, 나머지는 그룹 a이다. */
const rows = (ids: string, version = "1"): Row[] =>
  [...ids].map(id => ({ id, name: `${version}${id}`, group: id === "x" || id === "y" ? "x" : "a" }));
const names = (data: readonly Row[]) => data.map(row => row.name).join(" ");
const rowGrouping = {
  expandedGroupIds: ["a", "x"], getGroupId: (group: { id: string }) => group.id, getRowGroupId: (row: Row) => row.group,
  groups: [{ id: "x" }, { id: "a" }], onChangeExpandedGroupIds: () => {},
};
const without = (value: string) => ({ model: [{ columnId: "name", operator: "notEquals", value }], onChangeModel: () => {} });
const signal = new AbortController().signal;
const names8 = "abcdefgh";
/** 두 행짜리 블록들을 읽은 Viewport snapshot. */
const viewport = (...starts: number[]) => starts.reduce<CominsViewportData<Row>>((data, startIndex) => {
  const request = { startIndex, endIndex: startIndex + 2, requestId: `r${startIndex}`, revision: "r", signal, retainRange: { startIndex: 0, endIndex: 8 } };
  return reduceCominsViewportData(
    reduceCominsViewportData(data, { type: "request", request }),
    { type: "success", request, rows: rows(names8.slice(startIndex, startIndex + 2)) },
  );
}, createCominsViewportData<Row>({ revision: "r", rowCount: 8, blockSize: 2 }));
const viewportDatasource = { revision: "r" };
const onViewportRequest = () => {};

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let ref: React.RefObject<Handle | null>;
let clipboard: string[];
let writeText: (text: string) => Promise<void>;
/** 표보다 먼저 놓인 형제의 layout effect, 부모의 layout effect, 부모의 passive effect(표가 새 data를 조정한 뒤, 다시 그리기 전). */
let hooks: Partial<Record<"sibling" | "parent" | "passive", () => void>>;
const runHook = (name: keyof typeof hooks) => { const run = hooks[name]; delete hooks[name]; run?.(); };
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  hooks = {};
  clipboard = [];
  writeText = async text => { clipboard.push(text); };
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: (text: string) => writeText(text) } });
  ref = createRef<Handle>();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  Reflect.deleteProperty(navigator, "clipboard");
  vi.unstubAllGlobals();
});
function Sibling() {
  useLayoutEffect(() => runHook("sibling"));
  return null;
}
function Parent({ children }: { children: React.ReactNode }) {
  useLayoutEffect(() => runHook("parent"));
  useEffect(() => runHook("passive"));
  return <><Sibling />{children}</>;
}
const click = (id: string, column = "name", init: MouseEventInit = {}) => act(() => {
  host.querySelector(`[data-testid='cell-${id}-${column}']`)!.dispatchEvent(new MouseEvent("click", { bubbles: true, ...init }));
});

describe.each([false, true])("ref methods called later (StrictMode: %s)", strict => {
  const changed = vi.fn<(data: Row[]) => void>(), selected = vi.fn();
  beforeEach(() => { changed.mockReset(); selected.mockReset(); });
  const show = (props: object, mode?: "visible" | "hidden") => act(() => {
    const table = <CominsTable<Row> {...{ ref, columns, getRowId, onChangeData: changed, onChangeSelection: selected, ...props } as never} />;
    const Activity = (React as { Activity?: typeof React.Activity }).Activity!;
    const content = <Parent>{mode ? <Activity mode={mode}>{table}</Activity> : table}</Parent>;
    root.render(strict ? <StrictMode>{content}</StrictMode> : content);
  });
  const selection = () => ref.current!.getSelection().rowIds.join("");
  const copy = async (handle: Pick<Handle, "copySelection">, target?: "auto" | "cells" | "rows") => {
    clipboard = [];
    await act(async () => { await handle.copySelection(target); });
    return clipboard[0]?.replaceAll("\t", ",").replaceAll("\n", " ") ?? null;
  };
  const page = (pageIndex: number) => ({ pagination: { pageIndex, pageSize: 2 } });

  /** move는 (0, 1) 이동 뒤의 행, select는 0번 행, copied는 a와 d를 고른 뒤의 복사 결과이다. 두 행이 한 페이지에 없으면 비운다. */
  const changes: { name: string; before: object; after: object; move: string | null; select: string; copied?: string }[] = [
    { name: "reordered, added, and deleted rows", before: { data: rows("abc") }, after: { data: rows("cda", "2") }, move: "2d 2c 2a", select: "c", copied: "2d,d 2a,a" },
    { name: "a new page", before: { data: rows("abcd"), ...page(0) }, after: { data: rows("abcd"), ...page(1) }, move: "1a 1b 1d 1c", select: "c" },
    { name: "row grouping turned on", before: { data: rows("axd") }, after: { data: rows("axd"), rowGrouping }, move: null, select: "x", copied: "1a,a 1d,d" },
    { name: "row grouping turned off", before: { data: rows("axd"), rowGrouping }, after: { data: rows("axd") }, move: "1x 1a 1d", select: "a", copied: "1a,a 1d,d" },
    { name: "filtering turned on", before: { data: rows("bad") }, after: { data: rows("bad"), columnFiltering: without("1b") }, move: null, select: "a", copied: "1a,a 1d,d" },
    { name: "filtering turned off", before: { data: rows("bad"), columnFiltering: without("1b") }, after: { data: rows("bad") }, move: "1a 1b 1d", select: "b", copied: "1a,a 1d,d" },
    { name: "virtualization turned on", before: { data: rows("abcd"), ...page(1) }, after: { data: rows("abcd"), ...page(1), virtualized: true }, move: "1b 1a 1c 1d", select: "a", copied: "1a,a 1d,d" },
    { name: "virtualization turned off", before: { data: rows("abcd"), ...page(1), virtualized: true }, after: { data: rows("abcd"), ...page(1) }, move: "1a 1b 1d 1c", select: "c" },
    { name: "new columns", before: { data: rows("ad") }, after: { data: rows("ad"), columns: [{ field: "id" }, { field: "group" }] }, move: "1d 1a", select: "a", copied: "a,a d,a" },
  ];
  describe.each(["copied before the update", "read from ref.current"])("%s", how => {
    /** 꺼내 둔 함수이거나, 부를 때 읽는 ref이다. */
    const keep = () => {
      const { copySelection, setMoveTargetRow, setSelectedRow, setSelectedRows } = ref.current!;
      return how === "read from ref.current" ? () => ref.current! : () => ({ copySelection, setMoveTargetRow, setSelectedRow, setSelectedRows });
    };

    it.each(changes)("uses the latest table after $name", async ({ before, after, move, select, copied }) => {
      show(before);
      const get = keep();
      show(after);
      act(() => get().setSelectedRow(0));
      expect(selection()).toBe(select);
      act(() => get().setSelectedRows([0, 1]));
      expect(selection()).toHaveLength(2);

      if (copied) {
        click("a", "id");
        click("d", "id", { ctrlKey: true });
        expect(await copy(get(), "rows")).toBe(copied);
      }

      changed.mockClear();
      act(() => get().setMoveTargetRow(0, 1));
      expect(changed.mock.calls.map(([data]) => names(data))).toEqual(move === null ? [] : [move]);
      act(() => { get().setMoveTargetRow(0, 9); get().setMoveTargetRow(-1, 0); });
      expect(changed).toHaveBeenCalledTimes(move === null ? 0 : 1);
    });

    it("follows sorting changed after the methods were taken", async () => {
      show({ data: rows("abc") });
      const get = keep();
      act(() => ref.current!.setSortState({ columnId: "name", direction: "desc" }));
      act(() => get().setSelectedRow(0));
      expect(selection()).toBe("c");
      act(() => get().setSelectedRows([0, 1, 2]));
      expect(await copy(get(), "rows")).toBe("1c,c 1b,b 1a,a");
      act(() => get().setMoveTargetRow(0, 1));
      expect(names(changed.mock.lastCall![0])).toBe("1b 1c 1a");
    });

    it("copies the latest cells and ranges and leaves a started copy alone", async () => {
      const data = rows("abc");
      show({ data });
      const get = keep();
      click("a");
      let finish!: () => void;
      const started: string[] = [];
      writeText = text => new Promise(resolve => { started.push(text); finish = resolve; });
      const pending = get().copySelection("cells");
      writeText = async text => { clipboard.push(text); };

      show({ data: rows("cbad", "2") });
      click("b");
      click("d", "id", { shiftKey: true });
      expect(await copy(get())).toBe("2b,b 2a,a 2d,d");
      expect(await copy(get(), "cells")).toBe("2b,b 2a,a 2d,d");
      finish();
      await expect(pending).resolves.toBe("1a");
      expect(started).toEqual(["1a"]);
    });

    it("selects and copies Viewport rows loaded later", async () => {
      const table = (...starts: number[]) => ({ data: viewport(...starts), viewportDatasource, onViewportRequest });
      show(table(2));
      const get = keep();
      show(table(0, 2));
      act(() => get().setSelectedRow(0));
      expect(selection()).toBe("a");
      act(() => get().setSelectedRows([1, 2, 6]));
      expect(selection()).toBe("bc");
      expect(await copy(get(), "rows")).toBe("1b,b 1c,c");
      click("b");
      click("c", "id", { shiftKey: true });
      expect(await copy(get(), "cells")).toBe("1b,b 1c,c");
      changed.mockClear();
      act(() => get().setMoveTargetRow(0, 1));
      expect(changed).not.toHaveBeenCalled();
    });

    it("reports to the latest callbacks", () => {
      const data = rows("ab"), next = [vi.fn(), vi.fn()];
      show({ data });
      const get = keep();
      show({ data, onChangeData: next[0], onChangeSelection: next[1] });
      act(() => get().setSelectedRow(1));
      act(() => get().setMoveTargetRow(0, 1));
      expect(next.map(call => call.mock.calls.length)).toEqual([1, 1]);
      expect(changed).not.toHaveBeenCalled();
      expect(selected).not.toHaveBeenCalled();
    });
  });

  describe("called while the table takes in an update", () => {
    const during = (at: keyof typeof hooks, run: () => void) => { const call = vi.fn(run); hooks[at] = call; return call; };
    const places = ["sibling", "parent", "passive"] as const;

    it.each(places)("does not move rows of the previous data (%s)", at => {
      show({ data: rows("abc") });
      const { setMoveTargetRow } = ref.current!;
      const call = during(at, () => setMoveTargetRow(0, 1));
      show({ data: rows("cabd", "2") });
      expect(call).toHaveBeenCalledOnce();
      // 조정 뒤에는 새 data를 옮긴다.
      expect(changed.mock.calls.map(([data]) => names(data))).toEqual(at === "passive" ? ["2a 2c 2b 2d"] : []);
    });

    it.each(places)("does not move rows when row grouping or filtering is turned on (%s)", at => {
      const data = rows("axd");
      for (const next of [{ rowGrouping }, { columnFiltering: without("1x") }]) {
        show({ data });
        const { setMoveTargetRow } = ref.current!;
        const call = during(at, () => setMoveTargetRow(0, 1));
        show({ data, ...next });
        expect(call).toHaveBeenCalledOnce();
      }
      expect(changed).not.toHaveBeenCalled();
    });

    it.each(places)("selects the row shown at the index when grouping is turned on or groups get new data (%s)", at => {
      const data = rows("axd");
      show({ data });
      const { setSelectedRow } = ref.current!;
      during(at, () => setSelectedRow(0));
      show({ data, rowGrouping });
      expect(selection()).toBe("x");
      // y가 x 앞에 추가된다. 아직 조정하지 않은 새 행은 고르지 않고, 다른 행으로 바꾸지도 않는다.
      // 행 순서가 바뀌면 조정하면서 선택을 비우므로 알림으로 확인한다.
      const reported = () => selected.mock.calls.map(([{ rowIds }]) => rowIds.join("")).filter(Boolean);
      selected.mockClear();
      during(at, () => setSelectedRow(0));
      show({ data: rows("yxad", "2"), rowGrouping });
      expect(reported()).toEqual(at === "passive" ? ["y"] : []);
      selected.mockClear();
      during(at, () => setSelectedRow(1));
      show({ data: rows("xyad", "3"), rowGrouping });
      expect(reported()).toEqual(["y"]);
    });

    it.each(places)("checks disabled rows by their place in the new groups when copying (%s)", at => {
      const seen: string[] = [];
      const disabled = (row: Row, index: number) => { seen.push(`${row.id}${index}`); return false; };
      show({ data: rows("xad"), rowGrouping });
      act(() => ref.current!.setSelectedRows([0, 1]));
      const { copySelection } = ref.current!;
      during(at, () => { seen.length = 0; void copySelection("rows"); seen.push("end"); });
      show({ data: rows("yxad", "2"), rowGrouping, rowProps: { disabled } });
      // 조정하면 행 순서가 바뀐 선택은 비워진다.
      const copied = seen.slice(0, seen.indexOf("end"));
      expect([...new Set(copied)]).toEqual(at === "passive" ? [] : ["x1", "a2"]);
    });

    it.each(places)("never selects another Viewport row (%s)", at => {
      const table = (...starts: number[]) => ({ data: viewport(...starts), viewportDatasource, onViewportRequest });
      for (const [before, after] of [[[0], [2]], [[2], [0, 2]], [[0, 2], [2]], [[0, 4], [0, 2]]] as const) {
        for (let index = 0; index < 6; index++) {
          show(table(...before));
          const { setSelectedRow } = ref.current!;
          const call = during(at, () => setSelectedRow(index));
          show(table(...after));
          expect(call).toHaveBeenCalledOnce();
          expect(["", names8[index]]).toContain(selection());
          act(() => root.render(null));
        }
      }
    });

    it.each(places)("does not copy a Viewport range across rows that are not loaded (%s)", at => {
      const table = (...starts: number[]) => ({ data: viewport(...starts), viewportDatasource, onViewportRequest });
      show(table(0, 2));
      click("b");
      click("c", "name", { shiftKey: true });
      const { copySelection } = ref.current!;
      // b(1)와 c(2)는 이어져 있다. 0, 4번 블록만 남으면 b(1)와 e(4)는 이어져 있지 않다.
      const results: (string | undefined)[] = [];
      const call = during(at, () => { void copySelection("cells"); results.push(clipboard.at(-1)); });
      show(table(0, 4));
      expect(call).toHaveBeenCalledOnce();
      expect(results).toEqual([at === "passive" ? undefined : "1b\n1c"]);
    });
  });

  it("ignores calls after the table unmounts", async () => {
    show({ data: rows("ab") });
    const old = { ...ref.current! };
    act(() => old.setSelectedRow(0));
    selected.mockClear();
    act(() => root.render(null));
    act(() => { old.setSelectedRow(1); old.setSelectedRows([0]); old.setMoveTargetRow(0, 1); });
    expect(await copy(old, "rows")).toBeNull();
    show({ data: rows("ab", "2") });
    act(() => { old.setSelectedRow(1); old.setMoveTargetRow(0, 1); });
    expect(await copy(old, "rows")).toBeNull();
    expect(changed).not.toHaveBeenCalled();
    expect(selected).not.toHaveBeenCalled();
  });

  it("keeps methods taken in the first layout effect working", async () => {
    let old: Handle | null = null;
    hooks.parent = () => { old = { ...ref.current! }; };
    show({ data: rows("ab") });
    act(() => old!.setSelectedRow(1));
    expect(selection()).toBe("b");
    expect(await copy(old!, "rows")).toBe("1b,b");
    act(() => old!.setMoveTargetRow(0, 1));
    expect(names(changed.mock.lastCall![0])).toBe("1b 1a");
  });

  it.skipIf(!("Activity" in React))("ignores calls while hidden and uses the latest table when displayed again", async () => {
    const first = rows("ab");
    show({ data: first }, "visible");
    const old = { ...ref.current! };
    show({ data: first }, "hidden");
    const ignored = async () => {
      act(() => { old.setSelectedRow(1); old.setMoveTargetRow(0, 1); });
      expect(await copy(old, "rows")).toBeNull();
      expect(changed).not.toHaveBeenCalled();
      expect(selected).not.toHaveBeenCalled();
    };
    await ignored();
    show({ data: rows("cab", "2") }, "hidden");
    await ignored();
    // 숨긴 동안 처음 data로 돌아온 경우와 새 data로 다시 보인 경우.
    for (const [data, expected] of [[first, ["b", "1b,b", "1b 1a"]], [rows("cab", "3"), ["a", "3a,a", "3a 3c 3b"]]] as const) {
      show({ data }, "hidden");
      show({ data }, "visible");
      act(() => old.setSelectedRow(1));
      expect(selection()).toBe(expected[0]);
      expect(await copy(old, "rows")).toBe(expected[1]);
      act(() => old.setMoveTargetRow(0, 1));
      expect(names(changed.mock.lastCall![0])).toBe(expected[2]);
      // 앱이 이동을 받아들이지 않은 표를 다시 맞춘다.
      show({ data: [...data] }, "visible");
    }
  });

  // 앞선 형제의 layout effect에서는 React가 ref를 비워 두므로 부를 수 없다.
  it.each(["parent", "passive"] as const)("never selects another Viewport row through ref.current while a block arrives (%s)", at => {
    const table = (...starts: number[]) => ({ data: viewport(...starts), viewportDatasource, onViewportRequest });
    for (const [before, after] of [[[0], [2]], [[2], [0, 2]], [[0, 2], [2]], [[0, 4], [0, 2]]] as const) {
      for (let index = 0; index < 6; index++) {
        show(table(...before));
        const call = vi.fn(() => ref.current!.setSelectedRow(index));
        hooks[at] = call;
        show(table(...after));
        expect(call).toHaveBeenCalledOnce();
        expect(["", names8[index]]).toContain(selection());
        // 조정한 뒤에는 새 블록의 행도 고른다.
        act(() => ref.current!.setSelectedRow(index));
        expect(selection()).toBe(after.some(start => index === start || index === start + 1) ? names8[index] : "");
        act(() => root.render(null));
      }
    }
  });

  describe("after only rowProps.disabled changed", () => {
    const data = rows("abc");
    const disable = (id: string) => ({ data, rowProps: { disabled: (row: Row) => row.id === id } });

    it("leaves the cells of rows that are disabled now empty", async () => {
      show({ data });
      act(() => ref.current!.setSelectedRows([0, 1, 2]));
      const { copySelection } = ref.current!;
      // 비활성 행의 셀은 빈 값으로 복사한다.
      for (const [next, expected] of [[disable("a"), ", 1b,b 1c,c"], [disable("b"), "1a,a , 1c,c"], [{ data }, "1a,a 1b,b 1c,c"]] as const) {
        show(next);
        expect(await copy(ref.current!, "rows")).toBe(expected);
        expect(await copy({ copySelection }, "rows")).toBe(expected);
      }
    });

    it.each(["sibling", "parent", "passive"] as const)("leaves the cells of rows disabled in the new render empty (%s)", at => {
      show({ data });
      act(() => ref.current!.setSelectedRows([0, 1, 2]));
      const { copySelection } = ref.current!;
      hooks[at] = () => { void ref.current!.copySelection("rows"); void copySelection("rows"); };
      show(disable("a"));
      expect(clipboard.map(text => text.replaceAll("\t", ",").replaceAll("\n", " "))).toEqual([", 1b,b 1c,c", ", 1b,b 1c,c"]);
    });

    it("keeps the same handle", () => {
      show(disable("a"));
      const handle = ref.current;
      show(disable("b"));
      expect(ref.current).toBe(handle);
    });
  });

  it.skipIf(!("Activity" in React))("keep working after the ref is removed and the table is hidden and displayed again", async () => {
    show({ data: rows("ab") }, "visible");
    const old = { ...ref.current! };
    const removed = (version: string) => ({ data: rows("ab", version), ref: null });
    show(removed("2"), "visible");
    show(removed("2"), "hidden");
    expect(old.getColumnLayout().order).toEqual([]);
    show(removed("3"), "hidden");
    show(removed("3"), "visible");
    act(() => old.setSelectedRow(1));
    expect(old.getSelectedRows().map(row => row.name)).toEqual(["3b"]);
    expect(await copy(old, "rows")).toBe("3b,b");
  });

  describe.skipIf(!("Activity" in React))("the other methods taken before Activity hides the table", () => {
    const layout = { columns: { name: { width: 222 } }, order: ["id", "name"] };
    const sort = { columnId: "name", direction: "desc" as const };
    const reopen = (props: object) => { show(props, "hidden"); show(props, "visible"); };

    it("work on the latest table when it is displayed again", () => {
      const before = { data: rows("ab"), cellSelection: true, fillHandle: true };
      show(before, "visible");
      const old = { ...ref.current! };
      for (const version of ["2", "3"]) {
        const data = rows("abc", version);
        reopen({ ...before, data });
        changed.mockClear();

        act(() => old.setSortModel([sort]));
        expect(ref.current!.getSortModel()).toEqual([sort]);
        expect([old.getSortModel(), old.getSortState()]).toEqual([[sort], sort]);
        act(() => old.clearSort());
        expect(ref.current!.getSortModel()).toEqual([]);
        act(() => old.setSortState(sort));
        expect(ref.current!.getSortState()).toEqual(sort);
        act(() => old.setSortState(null));

        act(() => old.setColumnLayout(layout));
        expect(ref.current!.getColumnLayout()).toMatchObject(layout);
        expect(old.getColumnLayout()).toEqual(ref.current!.getColumnLayout());

        click("b");
        click("c", "name", { shiftKey: true });
        expect(old.getSelection()).toEqual(ref.current!.getSelection());
        expect(old.getSelectedRows()).toEqual(ref.current!.getSelectedRows());
        expect(old.getSelectedCells().map(cell => cell.rowId)).toEqual(["b", "c"]);
        let filled: boolean | undefined;
        act(() => { filled = old.fillSelection("down"); });
        expect(filled).toBe(true);
        expect(names(changed.mock.lastCall![0])).toBe(`${version}a ${version}b ${version}b`);

        act(() => host.querySelector<HTMLElement>("[data-testid='cell-b-name']")!.focus());
        expect(old.releaseFocus()).toBe(true);
      }
    });

    it("stay inactive while it is hidden and after it unmounts", () => {
      const props = { data: rows("abc"), cellSelection: true, fillHandle: true };
      show(props, "visible");
      const old = { ...ref.current! };
      click("a");
      click("b", "name", { shiftKey: true });
      const inactive = () => {
        changed.mockClear();
        selected.mockClear();
        act(() => { old.setSortModel([sort]); old.setSortState(sort); old.setColumnLayout(layout); });
        expect([old.getSortModel(), old.getSortState(), old.getColumnLayout()]).toEqual([[], null, { columns: {}, order: [] }]);
        expect([old.getSelection().rowIds, old.getSelectedRows(), old.getSelectedCells()]).toEqual([[], [], []]);
        expect([old.fillSelection("down"), old.releaseFocus()]).toEqual([false, false]);
        expect(changed).not.toHaveBeenCalled();
        expect(selected).not.toHaveBeenCalled();
      };
      show(props, "hidden");
      inactive();
      show(props, "visible");
      expect(ref.current!.getSortModel()).toEqual([]);
      act(() => root.render(null));
      inactive();
    });

    it("return the latest layout and sort, before and after the table is hidden", () => {
      const props = { data: rows("ab") };
      show(props, "visible");
      const old = { ...ref.current! };
      act(() => { ref.current!.setSortModel([sort]); ref.current!.setColumnLayout(layout); });
      expect([old.getSortModel(), old.getSortState(), old.getColumnLayout().order]).toEqual([[sort], sort, ["id", "name"]]);
      reopen(props);
      expect([old.getSortModel(), old.getSortState(), old.getColumnLayout().order]).toEqual([[sort], sort, ["id", "name"]]);
    });
  });
});
