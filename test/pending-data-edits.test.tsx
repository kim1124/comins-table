// @vitest-environment jsdom
import * as React from "react";
import { act, createRef, StrictMode, useEffect, useLayoutEffect, type ComponentProps, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  CominsTable, createCominsViewportData, reduceCominsViewportData, type CominsTableColumn, type CominsTableRef, type CominsTreeNode,
} from "../src";

type Row = { id: string; name: string };
type Props = Partial<ComponentProps<typeof CominsTable<Row>>>;

const createRows = (version: string, ids = ["a", "b", "c"]): Row[] => ids.map(id => ({ id, name: `${version}-${id}` }));
const createColumns = (label = "Name"): CominsTableColumn<Row>[] => [{ field: "name", label, sort: true }];
const columns = createColumns();
const getRowId = (row: Row) => row.id;
const pagination = { pageIndex: 0, pageSize: 20 };

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

const cell = (id: string) => host.querySelector<HTMLElement>(`[data-testid='cell-${id}-name']`)!;
const shown = () => [...host.querySelectorAll("[data-comins-cell-column-id='name']")].map(node => node.textContent);
const click = (target: Element, init: MouseEventInit = {}) => { target.dispatchEvent(new MouseEvent("click", { bubbles: true, ...init })); };
const press = (target: Element, key: string) => {
  target.dispatchEvent(new KeyboardEvent("keydown", { key, ctrlKey: true, bubbles: true, cancelable: true }));
};
const paste = (target: Element, text: string) => {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", { value: { types: ["text/plain"], getData: () => text } });
  target.dispatchEvent(event);
};
const selectRange = () => { act(() => click(cell("a"))); act(() => click(cell("b"), { shiftKey: true })); };

type Table = () => CominsTableRef<Row>;
type Edit = {
  action: string;
  props?: Props;
  prepare: () => void;
  run: (table: Table) => void;
  /** 이름 순서로 적은 기대 결과. */
  result: (rows: Row[]) => string[];
  /** 새 행을 그리기 전의 결과가 다르면 적는다. 복사한 값은 그대로이고, 사라진 범위 선택은 쓰지 않는다. */
  beforeDisplay?: string[];
};
const names = (rows: Row[]) => rows.map(row => row.name);
const edits: Edit[] = [
  { action: "fillSelection", prepare: selectRange, run: table => { table().fillSelection("down"); },
    result: ([a, , ...rest]) => [a!.name, a!.name, ...names(rest)] },
  { action: "the fill menu", prepare: () => { selectRange(); act(() => click(host.querySelector("[data-testid='fill-handle']")!)); },
    run: () => { click([...host.querySelectorAll(".comins-fill-menu button")].find(node => node.textContent === "Fill down")!); },
    result: ([a, , ...rest]) => [a!.name, a!.name, ...names(rest)] },
  { action: "a clipboard paste", props: { clipboardPaste: true }, prepare: () => {}, run: () => paste(cell("a"), "P"),
    result: ([, ...rest]) => ["P", ...names(rest)] },
  { action: "a clipboard paste into a range", props: { clipboardPaste: true }, prepare: selectRange, run: () => paste(cell("b"), "P\nQ"),
    result: ([, , ...rest]) => ["P", "Q", ...names(rest)], beforeDisplay: ["2-a", "P", "Q", "2-d"] },
  { action: "a cell paste key", prepare: () => act(() => press(cell("c"), "c")), run: () => press(cell("a"), "v"),
    result: ([, ...rest]) => [rest[1]!.name, ...names(rest)], beforeDisplay: ["1-c", "2-b", "2-c", "2-d"] },
  { action: "a row paste key", prepare: () => act(() => press(cell("c").closest("tr")!, "c")), run: () => press(cell("a").closest("tr")!, "v"),
    result: ([a, ...rest]) => [a!.name, rest[1]!.name, ...names(rest)], beforeDisplay: ["2-a", "1-c", "2-b", "2-c", "2-d"] },
  { action: "setMoveTargetRow", prepare: () => {}, run: table => table().setMoveTargetRow(1, 0),
    result: ([a, b, ...rest]) => [b!.name, a!.name, ...names(rest)] },
];

describe.each([false, true])("editing rows while an ungrouped table receives new data (StrictMode: %s)", strict => {
  const changed = vi.fn<(rows: Row[]) => void>();
  const ref = createRef<CominsTableRef<Row>>();
  let beforeTable: (() => void) | null = null, inFirstCommit: (() => void) | null = null;
  /** 부모의 effect는 표가 새 data를 조정한 뒤, 새 행을 그리기 전에 실행된다. */
  let beforeDisplay: (() => void) | null = null;
  /** 표보다 먼저 놓인 형제의 layout effect는 표의 layout effect보다 먼저 실행된다. */
  function Sibling() {
    useLayoutEffect(() => { const run = beforeTable; beforeTable = null; run?.(); });
    return null;
  }
  function Parent(props: Props) {
    useLayoutEffect(() => { const run = inFirstCommit; inFirstCommit = null; run?.(); });
    useEffect(() => { const run = beforeDisplay; beforeDisplay = null; run?.(); });
    // onChangeData와 columns가 그대로면 표는 첫 커밋에서 ref 메서드를 새로 게시하지 않는다.
    return <><Sibling /><CominsTable<Row> {...{ ref, columns, data: [], getRowId, pagination, fillHandle: true, onChangeData: changed, ...props } as ComponentProps<typeof CominsTable<Row>>} /></>;
  }
  const show = (props: Props) => act(() => root.render(strict ? <StrictMode><Parent {...props} /></StrictMode> : <Parent {...props} />));
  const table = () => ref.current!;
  const lastRows = () => names(changed.mock.calls.at(-1)![0]);
  beforeEach(() => { changed.mockReset(); beforeTable = inFirstCommit = beforeDisplay = null; });

  describe.each(edits)("$action", ({ props, prepare, run, result, beforeDisplay: early }) => {
    it.each(["the parent layout effect", "an earlier sibling layout effect"])("keeps the new data when called from %s", source => {
      show({ ...props, data: createRows("1") });
      prepare();
      // 이전 렌더에서 꺼내 둔 메서드로 불러도 같다.
      const { fillSelection, setMoveTargetRow } = table();
      const retained = { fillSelection, setMoveTargetRow } as CominsTableRef<Row>;
      const attempt = vi.fn(() => {
        run(table);
        run(() => retained);
        expect(retained.fillSelection("down")).toBe(false);
      });
      if (source === "the parent layout effect") inFirstCommit = attempt; else beforeTable = attempt;
      const data = createRows("2", ["a", "b", "c", "d"]);
      show({ ...props, data });
      expect(attempt).toHaveBeenCalledOnce();
      expect(changed).not.toHaveBeenCalled();
      expect(shown()).toEqual(names(data));

      // 조정 뒤 같은 동작은 새 data로 한 번 반영한다.
      prepare();
      act(() => run(() => retained));
      expect(changed).toHaveBeenCalledOnce();
      expect(lastRows()).toEqual(result(data));
      expect(shown()).toEqual(result(data));
    });

    it("works in the commit where the app passes back the rows the table already has", () => {
      show({ ...props, data: createRows("1", ["b", "a", "c"]) });
      act(() => table().setMoveTargetRow(1, 0));
      const data = changed.mock.calls[0]![0];
      changed.mockClear();
      prepare();
      inFirstCommit = () => run(table);
      show({ ...props, data });
      expect(changed).toHaveBeenCalledOnce();
      expect(lastRows()).toEqual(result(data));
    });

    it.each([
      { change: "columns and callbacks", next: () => ({ columns: createColumns("Title"), onChangeData: (rows: Row[]) => changed(rows) }) },
      { change: "pagination", next: () => ({ pagination: { pageIndex: 0, pageSize: 50 } }) },
    ])("works in a commit that only replaces $change, even while the app ignores an earlier change", ({ next }) => {
      const data = createRows("1");
      show({ ...props, data });
      act(() => table().setMoveTargetRow(1, 0));
      act(() => table().setMoveTargetRow(1, 0));
      changed.mockClear();
      prepare();
      inFirstCommit = () => run(table);
      show({ ...props, data, ...next() });
      expect(changed).toHaveBeenCalledOnce();
      expect(lastRows()).toEqual(result(data));
    });

    it("works right after only the sorting and selection change", () => {
      const data = createRows("1");
      show({ ...props, data });
      act(() => table().setSortState({ columnId: "name", direction: "desc" }));
      act(() => table().setSelectedRow(2));
      act(() => table().clearSort());
      prepare();
      act(() => run(table));
      expect(changed).toHaveBeenCalledOnce();
      expect(lastRows()).toEqual(result(data));
    });

    // 조정이 끝나면 화면이 이전 행이어도 새 행을 기준으로 쓴다.
    it("edits the new rows after they are applied but before they are displayed", () => {
      show({ ...props, data: createRows("1") });
      prepare();
      const attempt = vi.fn(() => { expect(shown()[0]).toBe("1-a"); run(table); });
      beforeDisplay = attempt;
      const data = createRows("2", ["a", "b", "c", "d"]);
      show({ ...props, data });
      expect(attempt).toHaveBeenCalledOnce();
      expect(changed).toHaveBeenCalledOnce();
      expect(lastRows()).toEqual(early ?? result(data));
    });
  });

  it.each([
    { change: "adds a row", next: (rows: Row[]) => [...rows, ...createRows("2", ["d"])] },
    { change: "removes a row", next: (rows: Row[]) => rows.slice(0, 2) },
  ])("does not move a row when the new data only $change", ({ next }) => {
    const data = createRows("1");
    show({ data });
    inFirstCommit = () => table().setMoveTargetRow(1, 0);
    show({ data: next(data) });
    expect(changed).not.toHaveBeenCalled();
    expect(shown()).toEqual(names(next(data)));
  });

  it.each([
    { order: "moves the row", ids: ["b", "a", "c"], expected: ["2-b", "P", "2-c"] },
    { order: "removes the row", ids: ["b", "c"], expected: null },
  ])("pastes into the cell on screen before new data that $order is displayed", ({ ids, expected }) => {
    show({ clipboardPaste: true, data: createRows("1") });
    const attempt = vi.fn(() => { expect(shown()[0]).toBe("1-a"); paste(cell("a"), "P"); });
    beforeDisplay = attempt;
    show({ clipboardPaste: true, data: createRows("2", ids) });
    expect(attempt).toHaveBeenCalledOnce();
    expect(changed.mock.calls.map(([rows]) => names(rows))).toEqual(expected ? [expected] : []);
  });
});

describe("fill and paste targets while new data arrives", () => {
  const changed = vi.fn<(rows: Row[]) => void>();
  let inFirstCommit: (() => void) | null = null, beforeDisplay: (() => void) | null = null;
  const ref = createRef<CominsTableRef<Row>>();
  beforeEach(() => { changed.mockReset(); inFirstCommit = beforeDisplay = null; });
  function Parent(props: Props) {
    useLayoutEffect(() => { const run = inFirstCommit; inFirstCommit = null; run?.(); });
    useEffect(() => { const run = beforeDisplay; beforeDisplay = null; run?.(); });
    return <CominsTable<Row> {...{ ref, columns, data: [], getRowId, onChangeData: changed, ...props } as ComponentProps<typeof CominsTable<Row>>} />;
  }
  const show = (props: Props) => act(() => root.render(<Parent {...props} />));

  it.each(["new data", "the same data"])("handles a fill handle released in the commit that receives %s", input => {
    const pointer = (type: string, target: EventTarget, clientY: number) => {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: 5, clientY });
      Object.defineProperty(event, "pointerId", { value: 7 });
      target.dispatchEvent(event);
    };
    const data = createRows("1");
    show({ data, fillHandle: true });
    act(() => click(cell("a")));
    const handle = host.querySelector<HTMLElement>("[data-testid='fill-handle']")!;
    Object.assign(handle, { setPointerCapture: () => {}, releasePointerCapture: () => {} });
    const original = document.elementFromPoint;
    document.elementFromPoint = () => cell("b");
    try {
      act(() => pointer("pointerdown", handle, 0));
      act(() => pointer("pointermove", window, 30));
      const release = vi.fn(() => pointer("pointerup", window, 30));
      inFirstCommit = release;
      const next = input === "new data" ? createRows("2") : data;
      show({ data: next, fillHandle: true });
      expect(release).toHaveBeenCalledOnce();
      expect(changed.mock.calls.map(([rows]) => names(rows))).toEqual(input === "new data" ? [] : [["1-a", "1-a", "1-c"]]);
      expect(shown()).toEqual(input === "new data" ? names(next) : ["1-a", "1-a", "1-c"]);
    } finally { document.elementFromPoint = original; }
  });

  it("pastes into the row on screen on a sorted second page before the new data is displayed", () => {
    const props = { clipboardPaste: true, pagination: { pageIndex: 1, pageSize: 2 } };
    show({ ...props, data: createRows("1", ["d", "b", "a", "c"]) });
    act(() => ref.current!.setSortState({ columnId: "name", direction: "asc" }));
    expect(shown()).toEqual(["1-c", "1-d"]);
    const attempt = vi.fn(() => { expect(shown()).toEqual(["1-c", "1-d"]); paste(cell("d"), "P"); });
    beforeDisplay = attempt;
    show({ ...props, data: createRows("2", ["a", "c", "d", "b"]) });
    expect(attempt).toHaveBeenCalledOnce();
    expect(changed.mock.calls.map(([rows]) => names(rows))).toEqual([["2-a", "2-c", "P", "2-b"]]);
  });

  // React 18은 조정된 행의 갱신보다 동기 렌더를 먼저 커밋할 수 있다.
  it("keeps data that returns before the rows applied in between are displayed", () => {
    const first = createRows("1"), second = createRows("2");
    const render = (data: Row[]) => root.render(<Parent data={data} />);
    act(() => render(first));
    const attempt = vi.fn(() => ref.current!.setMoveTargetRow(1, 0));
    act(() => {
      flushSync(() => render(second));
      inFirstCommit = attempt;
      flushSync(() => render(first));
    });
    expect(attempt).toHaveBeenCalledOnce();
    expect(changed).not.toHaveBeenCalled();
    expect(shown()).toEqual(names(first));
  });
});

// React 18에는 Activity가 없다.
const Activity = (React as { Activity?: typeof React.Activity }).Activity;
describe.skipIf(!Activity)("editing after data changes and returns while the table is hidden", () => {
  type GroupedRow = Row & { groupId: string };
  const grouping = {
    expandedGroupIds: ["g"], getGroupId: (group: { id: string }) => group.id, getRowGroupId: (row: GroupedRow) => row.groupId, groups: [{ id: "g" }],
  };
  describe.each([{ kind: "an ungrouped", grouped: false }, { kind: "a grouped", grouped: true }])("$kind table", ({ grouped }) => {
    it.each([{ strict: false, ids: ["a", "b", "c"] }, { strict: true, ids: ["a", "b", "c"] }, { strict: false, ids: ["a", "b"] }])(
      "accepts edits after it is shown again (StrictMode: $strict, hidden rows: $ids)", ({ strict, ids }) => {
        const changed = vi.fn<(rows: Row[]) => void>();
        const ref = createRef<CominsTableRef<Row>>();
        const rows = (version: string, rowIds?: string[]) => createRows(version, rowIds).map(row => ({ ...row, groupId: "g" }));
        const first = rows("1"), second = rows("2", ids);
        const Hidden = Activity!;
        const render = (data: Row[], mode: "hidden" | "visible") => {
          const content = <Hidden mode={mode}><CominsTable<Row> {...{
            ref, columns, data, getRowId, fillHandle: true, clipboardPaste: true, onChangeData: changed, ...(grouped ? { rowGrouping: grouping } : {}),
          } as never} /></Hidden>;
          act(() => root.render(strict ? <StrictMode>{content}</StrictMode> : content));
        };
        render(first, "visible");
        render(first, "hidden");
        render(second, "hidden");
        render(first, "hidden");
        render(first, "visible");
        expect(shown()).toEqual(names(first));

        selectRange();
        act(() => { expect(ref.current!.fillSelection("down")).toBe(true); });
        act(() => paste(cell("a"), "P\nQ"));
        expect(changed.mock.calls.map(([next]) => names(next))).toEqual([["1-a", "1-a", "1-c"], ["P", "Q", "1-c"]]);
        if (grouped) return;
        act(() => ref.current!.setMoveTargetRow(1, 0));
        expect(names(changed.mock.lastCall![0])).toEqual(["Q", "P", "1-c"]);
      });
  });
});

describe.each([false, true])("committing a cell input while the table receives new data (StrictMode: %s)", strict => {
  type GroupedRow = Row & { groupId: string };
  const grouping = {
    expandedGroupIds: ["g"], getGroupId: (group: { id: string }) => group.id, getRowGroupId: (row: GroupedRow) => row.groupId, groups: [{ id: "g" }],
  };
  const input = () => cell("a").querySelector("input")!;
  const type = () => act(() => {
    input().focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input(), "typed");
    input().dispatchEvent(new Event("input", { bubbles: true }));
  });
  const commits = {
    Enter: () => { input().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); },
    blur: () => input().blur(),
  };

  it.each([
    { by: "Enter", grouped: false }, { by: "blur", grouped: false }, { by: "Enter", grouped: true }, { by: "blur", grouped: true },
  ] as const)("keeps the new data and still reports the value on $by (grouped: $grouped)", ({ by, grouped }) => {
    const changed = vi.fn<(rows: Row[]) => void>(), valueChanged = vi.fn(), componentChanged = vi.fn();
    let inFirstCommit: (() => void) | null = null;
    const inputColumns = [{ field: "name", cell: { components: [
      { type: "input", props: ({ value }: { value: unknown }) => ({ value: String(value) }), onChange: () => componentChanged(),
        onValueChange: ({ value }: { value: string }) => valueChanged(value) },
    ] } }, { field: "id" }];
    function Parent({ data }: { data: Row[] }) {
      useLayoutEffect(() => { const run = inFirstCommit; inFirstCommit = null; run?.(); });
      return <CominsTable<Row> {...{
        columns: inputColumns, data, getRowId, onChangeData: changed, ...(grouped ? { rowGrouping: grouping } : {}),
      } as never} />;
    }
    const show = (data: Row[]) => act(() => root.render(strict ? <StrictMode><Parent data={data} /></StrictMode> : <Parent data={data} />));
    const rows = (version: string) => createRows(version).map(row => ({ ...row, groupId: "g" }));
    show(rows("1"));
    act(() => click(host.querySelector("[data-testid='cell-a-id']")!));
    type();
    const commit = vi.fn(commits[by]);
    inFirstCommit = commit;
    show(rows("2"));
    expect(commit).toHaveBeenCalledOnce();
    expect(changed).not.toHaveBeenCalled();
    expect(valueChanged.mock.calls).toEqual([["typed"]]);
    expect(componentChanged).toHaveBeenCalledOnce();

    // 조정 뒤의 같은 편집은 새 data에 한 번 반영한다.
    act(() => click(host.querySelector("[data-testid='cell-a-id']")!));
    expect(input().value).toBe("2-a");
    type();
    act(commits[by]);
    expect(valueChanged).toHaveBeenCalledTimes(2);
    expect(changed.mock.calls.map(([next]) => names(next))).toEqual([["typed", "2-b", "2-c"]]);
  });
});

describe("editing tree and Viewport tables while they receive new data", () => {
  let inFirstCommit: (() => void) | null = null;
  const ref = createRef<CominsTableRef<Row>>();
  beforeEach(() => { inFirstCommit = null; });
  function Parent({ children }: { children: ReactNode }) {
    useLayoutEffect(() => { const run = inFirstCommit; inFirstCommit = null; run?.(); });
    return children;
  }
  const show = (table: ReactNode) => act(() => root.render(<Parent>{table}</Parent>));
  const attempt = () => { ref.current!.fillSelection("down"); paste(cell("a"), "P\nQ"); };

  const tree = (version: string): CominsTreeNode<Row>[] => createRows(version).map(item => ({ item }) as CominsTreeNode<Row>);
  const viewport = (version: string) => {
    const request = {
      startIndex: 0, endIndex: 3, requestId: version, revision: "r", signal: new AbortController().signal, retainRange: { startIndex: 0, endIndex: 3 },
    };
    const loading = reduceCominsViewportData(createCominsViewportData<Row>({ revision: "r", rowCount: 3, blockSize: 3 }), { type: "request", request });
    return reduceCominsViewportData(loading, { type: "success", request, rows: createRows(version) });
  };
  const datasource = { revision: "r" };

  it.each([
    { kind: "tree", create: tree, render: (data: unknown, onChangeData: (data: never) => void, label?: string) =>
      <CominsTable<Row> {...{ ref, tree: true, data, columns: createColumns(label), getRowId, onChangeData, fillHandle: true, clipboardPaste: true } as never} /> },
    { kind: "Viewport", create: viewport, render: (data: unknown, onChangeData: (data: never) => void, label?: string) =>
      <CominsTable<Row> {...{ ref, viewportDatasource: datasource, onViewportRequest: () => {}, data, columns: createColumns(label), getRowId, onChangeData, fillHandle: true, clipboardPaste: true } as never} /> },
  ])("keeps new $kind data and does not block commits without new rows", ({ create, render }) => {
    const changed = vi.fn();
    const first = create("1"), second = create("2");
    show(render(first, changed));
    selectRange();
    inFirstCommit = attempt;
    show(render(second, changed));
    expect(changed).not.toHaveBeenCalled();
    expect(shown()).toEqual(["2-a", "2-b", "2-c"]);

    // 열만 바뀐 커밋과, 표가 알린 결과를 앱이 돌려준 커밋에서는 막지 않는다.
    inFirstCommit = () => { ref.current!.fillSelection("down"); };
    show(render(second, changed, "Title"));
    expect(changed).toHaveBeenCalledOnce();
    act(() => { ref.current!.fillSelection("down"); });
    const filled = changed.mock.lastCall![0];
    changed.mockClear();
    inFirstCommit = () => paste(cell("a"), "P\nQ");
    show(render(filled, changed));
    expect(changed).toHaveBeenCalledOnce();
    show(render(changed.mock.lastCall![0], changed));
    expect(shown()).toEqual(["P", "Q", "2-c"]);
  });
});
