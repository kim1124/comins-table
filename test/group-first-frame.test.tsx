// @vitest-environment jsdom
import {
  act, createRef, Profiler, startTransition, StrictMode, useEffect, useLayoutEffect, useState, version,
  type ComponentProps, type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { createRoot, hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  CominsTable, createCominsTableTransferCoordinator, type CominsTableColumn, type CominsTableRef,
} from "../src";
import { getCominsTableTransferRegistration } from "../src/react/table-transfer";

type Row = { id: string; groupId: string; name: string; age: number };
type Group = { id: string };
type Snapshot = { groups: string[]; rows: string[] };
type TableProps = ComponentProps<typeof CominsTable<Row, Group>>;

const row = (id: string, groupId: string, name = id, age = 1): Row => ({ id, groupId, name, age });
const group = (id: string): Group => ({ id });
const columns: CominsTableColumn<Row>[] = [{ field: "name", sort: true }, { field: "age", sort: true }];
const filterColumns = [{ field: "name", filter: { kind: "text" } }, { field: "age" }] as CominsTableColumn<Row>[];
const getRowId = (value: Row) => value.id;
const getGroupId = (value: Group) => value.id;
const getRowGroupId = (value: Row) => value.groupId;
const setRowGroupId = ({ row: value, toGroupId }: { row: Row; toGroupId: string | number }) => ({
  ...value, groupId: String(toGroupId),
});
const grouping = (groups: Group[], expandedGroupIds = groups.map(getGroupId)) => ({
  expandedGroupIds, getGroupId, getRowGroupId, groupDraggable: true, groups, setRowGroupId,
});

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot> | undefined;
let commits: Snapshot[];

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  commits = [];
});
afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  host.remove();
  vi.unstubAllGlobals();
});

function read(view: Element = host): Snapshot {
  return {
    groups: [...view.querySelectorAll<HTMLElement>("tr[data-testid^='group-row-']")].map(node => node.dataset.testid!.slice(10)),
    rows: [...view.querySelectorAll<HTMLElement>("tr[data-comins-row-data-index]")]
      .map(node => `${node.dataset.testid!.slice(4)}:${node.querySelector("[data-comins-cell-column-id='name']")?.textContent ?? ""}`),
  };
}
const recorded = (children: ReactNode) => <Profiler id="table" onRender={() => commits.push(read())}>{children}</Profiler>;
const table = (props: Partial<TableProps>) => (
  <CominsTable<Row, Group> {...{ columns, data: [], getRowId, ...props } as TableProps} />
);
function render(node: ReactNode) {
  root ??= createRoot(host);
  act(() => root!.render(node));
}
/** 마지막 입력 교체 뒤의 커밋만 남긴다. */
function replace(node: ReactNode) {
  commits = [];
  render(node);
  expect(commits.length).toBeGreaterThan(0);
  return commits;
}
const cell = (rowId: string, columnId = "name") => host.querySelector<HTMLElement>(`[data-testid='cell-${rowId}-${columnId}']`)!;
function click(target: Element, init: MouseEventInit = {}) {
  act(() => target.dispatchEvent(new MouseEvent("click", { bubbles: true, ...init })));
}
function pasteEvent(text: string) {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", { value: { types: ["text/plain"], getData: () => text } });
  return event;
}

const before = { data: [row("a", "g1"), row("b", "g2")], groups: [group("g1"), group("g2")] };
const after = { data: [row("b", "g2"), row("c", "g3")], groups: [group("g3"), group("g2")] };
const afterView = { groups: ["g3", "g2"], rows: ["c:c", "b:b"] };

describe("replacing data and groups in one batch", () => {
  it.each([false, true])("draws rows and groups of the current input in every commit (StrictMode: %s)", strict => {
    const wrap = (node: ReactNode) => strict ? <StrictMode>{recorded(node)}</StrictMode> : recorded(node);
    render(wrap(table({ data: before.data, rowGrouping: grouping(before.groups) })));
    const seen = replace(wrap(table({ data: after.data, rowGrouping: grouping(after.groups) })));

    expect(seen.length).toBeGreaterThan(0);
    expect(new Set(seen.map(value => JSON.stringify(value)))).toEqual(new Set([JSON.stringify(afterView)]));
  });

  it("shows a moved bundle in the target table from the first commit in both directions", () => {
    const member = row("m", "moved");
    const moved = group("moved");
    const other = { data: [row("x", "left")], groups: [group("left")] };
    const target = { data: [row("y", "right")], groups: [group("right")] };
    const withBundle = (side: typeof other) => ({ data: [...side.data, member], groups: [moved, ...side.groups] });
    const view = (left: typeof other, right: typeof other) => recorded(<>
      <section>{table({ data: left.data, rowGrouping: grouping(left.groups) })}</section>
      <section>{table({ data: right.data, rowGrouping: grouping(right.groups) })}</section>
    </>);
    const stay = { left: view(withBundle(other), target), right: view(other, withBundle(target)) };
    const expected = { left: { groups: ["moved", "left", "right"], rows: ["m:m", "x:x", "y:y"] },
      right: { groups: ["left", "moved", "right"], rows: ["x:x", "m:m", "y:y"] } };

    render(stay.left);
    for (const side of ["right", "left", "right"] as const) {
      const seen = replace(stay[side]);
      expect(seen.length).toBeGreaterThan(0);
      for (const value of seen) expect(value).toEqual(expected[side]);
    }
  });

  it("uses current rows with an external row-to-group mapping", () => {
    const rows = [row("a", ""), row("b", "")];
    const mapped = (data: Row[], groups: Group[], map: Record<string, string>) => recorded(table({
      data, rowGrouping: { ...grouping(groups), getRowGroupId: (value: Row) => map[value.id] ?? null },
    }));
    render(mapped(rows, [group("g1")], { a: "g1", b: "g1" }));
    const seen = replace(mapped([row("c", ""), row("d", "")], [group("g2")], { c: "g2", d: "g2" }));

    for (const value of seen) expect(value).toEqual({ groups: ["g2"], rows: ["c:c", "d:d"] });
  });

  it("draws an empty replacement and refills it", () => {
    const view = (value: { data: Row[]; groups: Group[] }) => recorded(table({ data: value.data, rowGrouping: grouping(value.groups) }));
    render(view(before));
    for (const value of replace(view({ data: [], groups: before.groups }))) expect(value).toEqual({ groups: ["g1", "g2"], rows: [] });
    for (const value of replace(view(after))) expect(value).toEqual(afterView);
  });

  it("follows A to B to A data and keeps virtualized rows in the same generation", () => {
    const view = (value: typeof before) => recorded(table({ data: value.data, rowGrouping: grouping(value.groups), virtualized: true, style: { height: 400 } }));
    render(view(before));
    for (const value of replace(view(after))) expect(value).toEqual(afterView);
    for (const value of replace(view(before))) expect(value).toEqual({ groups: ["g1", "g2"], rows: ["a:a", "b:b"] });
  });

  it("never passes new rows to previous column renderers, sorters, or aggregates", () => {
    const mixed: string[] = [], compared: string[] = [];
    const generation = (name: string): Partial<TableProps> => {
      const check = (value: Row) => { if (!value.name.startsWith(name)) mixed.push(`${name} received ${value.name}`); };
      const id = name.toLowerCase();
      return {
        columns: [{
          field: "name",
          sort: (_left: unknown, _right: unknown, left: Row, right: Row) => { compared.push(name); check(left); check(right); return 0; },
          cell: { renderer: ({ row: value }: { row: { data: Row } }) => { check(value.data); return value.data.name; } },
        }, { field: "age", sort: true }] as unknown as CominsTableColumn<Row>[],
        data: [row(`${id}1`, id, `${name}1`, name === "A" ? 1 : 10), row(`${id}2`, id, `${name}2`, name === "A" ? 1 : 10)],
        rowGrouping: {
          ...grouping([group(id)]),
          aggregations: { age: "sum" },
        } as TableProps["rowGrouping"],
      };
    };
    const ref = createRef<CominsTableRef<Row>>();
    render(recorded(table({ ...generation("A"), ref } as Partial<TableProps>)));
    act(() => ref.current!.setSortModel([{ columnId: "name", direction: "asc" }]));
    expect(mixed).toEqual([]);
    expect(compared).toContain("A");
    compared.length = 0;
    const totals: (string | null | undefined)[] = [];
    const seen = replace(<Profiler id="totals" onRender={() => {
      commits.push(read());
      totals.push(host.querySelector(".comins-row-group-aggregate")?.textContent);
    }}>
      {table({ ...generation("B"), ref } as Partial<TableProps>)}
    </Profiler>);

    expect(mixed).toEqual([]);
    expect(new Set(compared)).toEqual(new Set(["B"]));
    expect(seen.length).toBeGreaterThan(0);
    for (const total of totals) expect(total).toContain("20");
    for (const value of seen) expect(value).toEqual({ groups: ["b"], rows: ["b1:B1", "b2:B2"] });
    expect(ref.current!.getSortModel()).toEqual([{ columnId: "name", direction: "asc" }]);
  });

  it("uses the current getRowId when it changes together with data", () => {
    render(recorded(table({ data: before.data, rowGrouping: grouping(before.groups) })));
    const seen = replace(recorded(table({ data: after.data, getRowId: value => `next-${value.id}`, rowGrouping: grouping(after.groups) })));

    for (const value of seen) expect(value).toEqual({ groups: ["g3", "g2"], rows: ["next-c:c", "next-b:b"] });
  });

  it("draws a replacement right after hydration from its first commit", () => {
    const node = (value: typeof before) => recorded(table({ data: value.data, rowGrouping: grouping(value.groups) }));
    host.innerHTML = renderToString(node(before));
    act(() => { root = hydrateRoot(host, node(before)) as ReturnType<typeof createRoot>; });
    for (const value of replace(node(after))) expect(value).toEqual(afterView);
  });

  it("draws current rows when filtering a grouped table", () => {
    const view = (value: typeof before) => recorded(table({
      columns: filterColumns, data: value.data, rowGrouping: grouping(value.groups),
      columnFiltering: { model: [{ columnId: "name", operator: "notEquals", value: "zzz" }], onChangeModel: () => {} },
    } as unknown as Partial<TableProps>));
    render(view(before));
    for (const value of replace(view(after))) expect(value).toEqual(afterView);
  });
});

// 지운 열을 data와 함께 다시 넣으면 첫 커밋은 선언 위치에, 다음 커밋은 기억한 위치에 그린다.
// 렌더가 이력 ref를 읽지 않기 때문이다. 수정 전 첫 커밋에는 이 열이 없었다.
it("draws a column restored with new data at its declared position for only one commit", () => {
  const ref = createRef<CominsTableRef<Row>>();
  const all = [{ field: "name" }, { field: "age" }, { field: "groupId" }] as CominsTableColumn<Row>[];
  const groups = [group("g1")];
  const orders: string[][] = [];
  const readOrder = () => orders.push([...host.querySelectorAll<HTMLElement>("tr[data-testid='row-a'] [data-comins-cell-column-id]")]
    .map(node => node.dataset.cominsCellColumnId!));
  const view = (data: Row[], nextColumns: CominsTableColumn<Row>[]) => (
    <Profiler id="columns" onRender={readOrder}>{table({ columns: nextColumns, data, ref, rowGrouping: grouping(groups) } as Partial<TableProps>)}</Profiler>
  );
  const first = [row("a", "g1")];
  render(view(first, all));
  act(() => ref.current!.setColumnLayout({ ...ref.current!.getColumnLayout(), order: ["groupId", "name", "age"] }));
  render(view(first, all.slice(0, 2)));
  orders.length = 0;
  render(view([row("a", "g1", "A2")], all));

  expect(orders).toEqual([["name", "age", "groupId"], ["groupId", "name", "age"]]);
});

describe("commit counts", () => {
  it("draws a groups-only change at once without adding a commit", () => {
    render(recorded(table({ data: before.data, rowGrouping: grouping(before.groups) })));
    const seen = replace(recorded(table({ data: before.data, rowGrouping: grouping([group("g2"), group("g1")]) })));

    // 수정 전과 같은 커밋 수다. 행 조정이 없으므로 이 수정이 더하는 커밋은 0회다.
    expect(seen).toEqual(Array.from({ length: 2 }, () => ({ groups: ["g2", "g1"], rows: ["b:b", "a:a"] })));
  });

  it("keeps the ungrouped commit count and its existing update order", () => {
    const ref = createRef<CominsTableRef<Row>>();
    render(recorded(table({ data: before.data, ref } as Partial<TableProps>)));
    // 이 수정 전에도 같은 커밋이다. React 18은 다른 우선순위의 내부 갱신을 따로 커밋해 이전 행 커밋이 한 번 더 있다.
    const previousCommits = version.startsWith("18.") ? 2 : 1;
    expect(replace(recorded(table({ data: after.data, ref } as Partial<TableProps>)))).toEqual([
      ...Array.from({ length: previousCommits }, () => ({ groups: [], rows: ["a:a", "b:b"] })),
      { groups: [], rows: ["b:b", "c:c"] },
    ]);
  });

  it.each([false, true])("does not commit for a no-op setter (grouped: %s)", grouped => {
    const ref = createRef<CominsTableRef<Row>>();
    render(recorded(table({ data: before.data, ref, ...(grouped ? { rowGrouping: grouping(before.groups) } : {}) } as Partial<TableProps>)));
    const missing = () => ref.current!.setMoveTargetRow(-1, -1);
    act(missing);
    commits = [];
    act(missing);
    expect(commits).toEqual([]);
  });
});

describe("input change notifications", () => {
  function Phases({ children, log }: { children: ReactNode; log: string[] }) {
    useLayoutEffect(() => { log.push("layout"); });
    useEffect(() => { log.push("passive"); });
    return <Profiler id="table" onRender={() => log.push("commit")}>{children}</Profiler>;
  }
  const withLog = (log: string[], node: ReactNode) => <Phases log={log}>{node}</Phases>;

  it.each([false, true])("sends selection and sort once from the first passive phase (StrictMode: %s)", strict => {
    const log: string[] = [];
    const ref = createRef<CominsTableRef<Row>>();
    const callbacks = {
      onChangeData: () => log.push("data"),
      onChangeColumnLayout: () => log.push("layout-change"),
      onChangeSelection: (value: { rowIds: unknown[] }) => log.push(`selection:${value.rowIds.join()}`),
      onChangeSort: (value: unknown) => log.push(`sort:${JSON.stringify(value)}`),
      onChangeSortModel: (value: unknown) => log.push(`sortModel:${JSON.stringify(value)}`),
    };
    const view = (value: typeof before, nextColumns: CominsTableColumn<Row>[]) => {
      const node = withLog(log, table({ ...callbacks, ref, columns: nextColumns, data: value.data, rowGrouping: grouping(value.groups) } as Partial<TableProps>));
      return strict ? <StrictMode>{node}</StrictMode> : node;
    };
    render(view(before, columns));
    act(() => { ref.current!.setSelectedRow(0); ref.current!.setSortModel([{ columnId: "age", direction: "desc" }]); });
    expect(ref.current!.getSelection().rowIds).toEqual(["a"]);
    log.length = 0;
    render(view(after, [columns[0]!]));

    expect(log).toEqual(["commit", "layout", "selection:", "sort:null", "sortModel:[]", "passive", "commit"]);
  });

  // 행 ID가 바뀌어 조정이 셀 선택을 지우는 경우다. 선택 정리 effect가 따로 알리지 않고 순서도 수정 전과 같다.
  it.each([false, true])("clears a cell selection with the input notifications when row IDs change (StrictMode: %s)", strict => {
    const log: string[] = [];
    const ref = createRef<CominsTableRef<Row>>();
    const view = (value: typeof before, nextColumns: CominsTableColumn<Row>[]) => {
      const node = withLog(log, table({
        columns: nextColumns, data: value.data, ref, rowGrouping: grouping(value.groups),
        onChangeSelection: (selection: { cell: unknown }) => log.push(`cell:${JSON.stringify(selection.cell)}`),
        onChangeSortModel: (model: unknown) => log.push(`sortModel:${JSON.stringify(model)}`),
      } as unknown as Partial<TableProps>));
      return strict ? <StrictMode>{node}</StrictMode> : node;
    };
    render(view(before, columns));
    act(() => ref.current!.setSortModel([{ columnId: "age", direction: "desc" }]));
    click(cell("a"));
    log.length = 0;
    render(view(after, [columns[0]!]));

    expect(log).toEqual(["commit", "layout", "cell:null", "sortModel:[]", "passive", "commit"]);
  });

  // 요구사항 3 예외: 수정 전에는 두 번째 커밋 뒤에 알렸다.
  it("clears a cell hidden by a membership change once, right after the first commit", () => {
    const log: string[] = [];
    const view = (groupId: string) => withLog(log, table({
      data: [row("a", groupId), row("b", "g2")],
      rowGrouping: grouping([group("g1"), group("g2"), group("closed")], ["g1", "g2"]),
      onChangeSelection: value => log.push(`cell:${JSON.stringify(value.cell)}`),
    }));
    render(view("g1"));
    click(cell("a"));
    log.length = 0;
    render(view("closed"));

    expect(log.filter(entry => entry.startsWith("cell:"))).toEqual(["cell:null"]);
    expect(log.slice(0, log.indexOf("cell:null")).filter(entry => entry === "commit")).toHaveLength(1);
  });

  // 요구사항 3 예외: 새 그룹과 이전 행을 섞은 투영이 지우던 선택이 이제 남는다.
  it("keeps a cell whose row stays visible when its group is replaced", () => {
    const changes: unknown[] = [];
    const view = (groupId: string) => table({
      data: [row("a", groupId)], rowGrouping: grouping([group(groupId)]), onChangeSelection: value => changes.push(value.cell),
    });
    render(view("g1"));
    click(cell("a"));
    changes.length = 0;
    render(view("g2"));

    expect(changes).toEqual([]);
    expect(cell("a").dataset.selected).toBe("true");
  });

  it("clears a cell filtered out by a value change once, right after the first commit", () => {
    const log: string[] = [];
    const view = (name: string) => withLog(log, table({
      columns: filterColumns, data: [row("a", "g1", name), row("b", "g1", "keep")], rowGrouping: grouping([group("g1")]),
      columnFiltering: { model: [{ columnId: "name", operator: "equals", value: "keep" }], onChangeModel: () => {} },
      onChangeSelection: (value: { cell: unknown }) => log.push(`cell:${JSON.stringify(value.cell)}`),
    } as unknown as Partial<TableProps>));
    render(view("keep"));
    click(cell("a"));
    expect(log).toContain('cell:{"columnId":"name","rowId":"a"}');
    log.length = 0;
    render(view("drop"));

    expect(log.filter(entry => entry.startsWith("cell:"))).toEqual(["cell:null"]);
    expect(log.slice(0, log.indexOf("cell:null")).filter(entry => entry === "commit")).toHaveLength(1);
    expect(read().rows).toEqual(["b:keep"]);
  });
});

describe("before the row reconciliation effect", () => {
  type Published = { ref: CominsTableRef<Row> | null };

  it("shows current DOM and endpoint with the previous getters", () => {
    const coordinator = createCominsTableTransferCoordinator<Row, Group>({ onTransfer: vi.fn() });
    const reads: unknown[] = [];
    const published: Published = { ref: null };
    let active = false;
    const note = (phase: string) => {
      if (!active) return;
      const endpoint = getCominsTableTransferRegistration(coordinator, "s", "t")?.getSnapshot()?.endpoint;
      reads.push([phase, read().rows.join(), published.ref?.getSelectedRows().map(value => value.name).join(),
        endpoint ? endpoint.data.map(value => value.name).join() : null]);
    };
    function Name({ value }: { value: string }) {
      useLayoutEffect(() => note(`child layout ${value}`), [value]);
      useEffect(() => note(`child passive ${value}`), [value]);
      return value;
    }
    const custom = [{ field: "name", cell: { renderer: ({ value }: { value: unknown }) => <Name value={String(value)} /> } }] as CominsTableColumn<Row>[];
    function Parent(props: { name: string; groupId: string }) {
      useLayoutEffect(() => note("parent layout"));
      return table({
        columns: custom, data: [row("a", props.groupId, props.name)], rowGrouping: grouping([group(props.groupId)]),
        tableTransfer: { coordinator, scope: "s", tableId: "t" },
        ref: (value: CominsTableRef<Row> | null) => { if (value) { published.ref = value; note("table ref"); } },
      } as unknown as Partial<TableProps>);
    }
    render(<Parent groupId="g1" name="Old" />);
    act(() => published.ref!.setSelectedRow(0));
    active = true;
    render(<Parent groupId="g2" name="New" />);

    // 등록은 Table의 마지막 자식이 하므로 앞선 자식의 layout effect에서는 비어 있다(수정 전과 같다).
    expect(reads).toEqual([
      ["child layout New", "a:New", "Old", null],
      ["table ref", "a:New", "Old", "New"],
      ["parent layout", "a:New", "Old", "New"],
      ["child passive New", "a:New", "Old", "New"],
      ["table ref", "a:New", "New", "New"],
    ]);
  });

  it("gives a value-driven cell layout effect the previous selected row", () => {
    const reads: string[][] = [];
    const ref = createRef<CominsTableRef<Row>>();
    let published: CominsTableRef<Row> | null = null;
    function Name({ value }: { value: string }) {
      useLayoutEffect(() => { if (value === "Updated") reads.push([value, ...published!.getSelectedRows().map(item => item.name)]); }, [value]);
      return value;
    }
    const custom = [{ field: "name", cell: { renderer: ({ value }: { value: unknown }) => <Name value={String(value)} /> } }] as CominsTableColumn<Row>[];
    const view = (name: string) => table({ columns: custom, data: [row("a", "g1", name)], ref, rowGrouping: grouping([group("g1")]) } as Partial<TableProps>);
    render(view("Alpha"));
    published = ref.current;
    act(() => published!.setSelectedRow(0));
    render(view("Updated"));

    // 요구사항 3-1. 그룹 미사용 표의 계약은 controlled-data-commit-ref가 고정한다.
    expect(reads).toEqual([["Updated", "Alpha"]]);
    expect(published!.getSelectedRows().map(item => item.name)).toEqual(["Updated"]);
  });

  it.each([
    { ids: "same", expected: ["b"] },
    { ids: "changed", expected: [] },
  ])("accepts a selection made from a cell layout cleanup when row IDs are $ids", ({ ids, expected }) => {
    const ref = createRef<CominsTableRef<Row>>();
    let published: CominsTableRef<Row> | null = null;
    let done = false;
    function Name({ value }: { value: string }) {
      useLayoutEffect(() => () => {
        if (published && !done && value === "Alpha") { done = true; published.setSelectedRows([1]); }
      }, [value]);
      return value;
    }
    const custom = [{ field: "name", cell: { renderer: ({ value }: { value: unknown }) => <Name value={String(value)} /> } }] as CominsTableColumn<Row>[];
    const view = (rows: Row[]) => table({ columns: custom, data: rows, ref, rowGrouping: grouping([group("g1")]) } as Partial<TableProps>);
    render(view([row("a", "g1", "Alpha"), row("b", "g1", "Beta")]));
    published = ref.current;
    act(() => published!.setSelectedRows([0]));
    render(view(ids === "same"
      ? [row("a", "g1", "Alpha 2"), row("b", "g1", "Beta 2")]
      : [row("a", "g1", "Alpha 2"), row("c", "g1", "Gamma")]));

    expect(done).toBe(true);
    expect(published!.getSelection().rowIds).toEqual(expected);
  });

  it.each(["cell layout", "cell layout cleanup", "cell ref detach", "parent layout"])("blocks fill and paste from %s and allows them afterwards", source => {
    const changed = vi.fn();
    const ref = createRef<CominsTableRef<Row>>();
    const results: boolean[] = [];
    let retained: CominsTableRef<Row> | null = null;
    let live = false;
    const attempt = (from: string) => {
      if (!live || from !== source || results.length) return;
      results.push(retained!.fillSelection("down"));
      cell("b").dispatchEvent(pasteEvent("pasted"));
    };
    function Name({ value }: { value: string }) {
      useLayoutEffect(() => { attempt("cell layout"); return () => attempt("cell layout cleanup"); }, [value]);
      return <span key={value} ref={node => { if (!node) attempt("cell ref detach"); }}>{value}</span>;
    }
    const custom = [{ field: "name", cell: { renderer: ({ value }: { value: unknown }) => <Name value={String(value)} /> } }] as CominsTableColumn<Row>[];
    function Parent({ rows }: { rows: Row[] }) {
      useLayoutEffect(() => attempt("parent layout"));
      return table({ columns: custom, data: rows, ref, onChangeData: changed, clipboardPaste: true, fillHandle: true, rowGrouping: grouping([group("g1")]) } as Partial<TableProps>);
    }
    render(<Parent rows={[row("a", "g1", "A1"), row("b", "g1", "B1")]} />);
    click(cell("a"));
    click(cell("b"), { shiftKey: true });
    retained = ref.current;
    live = true;
    render(<Parent rows={[row("a", "g1", "A2"), row("b", "g1", "B2")]} />);

    expect(results).toEqual([false]);
    expect(changed).not.toHaveBeenCalled();
    expect(read().rows).toEqual(["a:A2", "b:B2"]);
    // 이전 렌더의 핸들도 조정 뒤에는 새 행으로 동작한다.
    act(() => expect(retained!.fillSelection("down")).toBe(true));
    expect(changed.mock.calls.map(([rows]) => (rows as Row[]).map(value => value.name))).toEqual([["A2", "A2"]]);
    act(() => { cell("b").dispatchEvent(pasteEvent("P1\nP2")); });
    expect(changed).toHaveBeenCalledTimes(2);
    expect((changed.mock.calls[1]![0] as Row[]).map(value => value.name)).toEqual(["P1", "P2"]);
  });

  it.each([
    { selection: "survives", rows: [row("a", "g1", "A2"), row("b", "g1", "B2"), row("c", "g1", "C2")], filled: true, names: ["A2", "A2", "C2"] },
    // 렌더 선택도 새 행으로 정리되므로 이미 지워진 범위를 채우지 않는다. 수정 전에는 이전 범위로 채웠다.
    { selection: "is cleared", rows: [row("a", "g1", "A2"), row("b", "g1", "B2")], filled: false, names: ["A2", "B2"] },
  ])("does not block fill from the reconciliation notification when the selection $selection", ({ rows, filled, names }) => {
    const changed = vi.fn();
    const ref = createRef<CominsTableRef<Row>>();
    const results: boolean[] = [];
    let live = false;
    const view = (data: Row[], nextColumns: CominsTableColumn<Row>[]) => table({
      columns: nextColumns, data, ref, onChangeData: changed, fillHandle: true, rowGrouping: grouping([group("g1")]),
      onChangeSortModel: () => { if (live && !results.length) results.push(ref.current!.fillSelection("down")); },
    } as Partial<TableProps>);
    render(view([row("a", "g1", "A1"), row("b", "g1", "B1"), row("c", "g1", "C1")], columns));
    act(() => ref.current!.setSortModel([{ columnId: "age", direction: "asc" }]));
    click(cell("a"));
    click(cell("b"), { shiftKey: true });
    live = true;
    // 정렬 열이 사라져 조정 effect 안에서 알림이 온다. 이때 조정된 행은 이미 공개됐다.
    render(view(rows, [columns[0]!, { field: "age" }]));

    expect(results).toEqual([filled]);
    expect(changed).toHaveBeenCalledTimes(filled ? 1 : 0);
    expect(read().rows.map(value => value.split(":")[1])).toEqual(names);
  });

  // 전환 커밋의 layout effect가 setState를 부르면 React 18은 조정 effect를 실행한 뒤, 그 갱신(Default)보다
  // 동기 렌더(Sync)를 먼저 커밋한다. 이 커밋은 아직 미조정으로 보이지만 차단을 풀 effect는 다시 돌지 않는다.
  // React 19는 두 우선순위를 함께 렌더하므로 이 순서가 생기지 않는다.
  it("does not stay blocked when an urgent render precedes the reconciled update", async () => {
    const changed = vi.fn();
    const ref = createRef<CominsTableRef<Row>>();
    const first = [row("a", "g1", "A1"), row("b", "g1", "B1")];
    let set!: (rows: Row[]) => void;
    function Consumer() {
      const [rows, setRows] = useState(first);
      const [, rerender] = useState(0);
      set = setRows;
      useLayoutEffect(() => { if (rows !== first) rerender(value => value + 1); }, [rows]);
      return recorded(table({ data: rows, ref, onChangeData: changed, fillHandle: true, rowGrouping: grouping([group("g1")]) } as Partial<TableProps>));
    }
    render(<Consumer />);
    click(cell("a"));
    click(cell("b"), { shiftKey: true });
    commits = [];
    await act(async () => { startTransition(() => set([row("a", "g1", "A2"), row("b", "g1", "B2")])); });

    expect(commits.length).toBeGreaterThan(1);
    for (const value of commits) expect(value.rows).toEqual(["a:A2", "b:B2"]);
    act(() => expect(ref.current!.fillSelection("down")).toBe(true));
    expect(changed.mock.calls.map(([rows]) => (rows as Row[]).map(value => value.name))).toEqual([["A2", "A2"]]);
  });

  // 표 안 행 드롭은 첫 커밋의 layout 단계에 오면 이전 행 기준이므로 적용하지 않고 한 번만 거절로 알린다.
  it.each([
    { target: "a row in the same group", hit: "row-b", late: false },
    { target: "a collapsed group", hit: "group-row-g2", late: false },
    { target: "a row in the same group", hit: "row-b", late: true },
    { target: "a collapsed group", hit: "group-row-g2", late: true },
  ])("settles a row drop on $target when data was replaced during the drag (after reconciliation: $late)", ({ hit, late }) => {
    const changed = vi.fn();
    const dropped = vi.fn();
    const point = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
    const drop = () => { window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, button: 0 })); };
    const rows = (suffix: string) => [row("a", "g1", `A${suffix}`), row("b", "g1", `B${suffix}`), row("c", "g2", `C${suffix}`)];
    const first = rows("1"), next = rows("2");
    let release = false;
    function Consumer({ data }: { data: Row[] }) {
      useLayoutEffect(() => { if (release) { release = false; drop(); } });
      return table({
        data, onAfterDragRow: dropped, onChangeData: changed,
        rowGrouping: { ...grouping([group("g1"), group("g2")], ["g1"]), onChangeExpandedGroupIds: () => {} }, rowProps: { draggable: true },
      } as Partial<TableProps>);
    }
    try {
      render(<Consumer data={first} />);
      const source = host.querySelector<HTMLElement>("[data-testid='row-drag-handle-a']")!;
      let element = source;
      Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => element });
      act(() => source.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0, buttons: 1 })));
      element = host.querySelector<HTMLElement>(`[data-testid='${hit}']`)!;
      act(() => window.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, buttons: 1 })));
      expect(host.querySelector("[data-comins-row-drop-valid='true']")).not.toBeNull();
      release = !late;
      render(<Consumer data={next} />);
      if (late) act(drop);

      const focused = () => (document.activeElement as HTMLElement | null)?.dataset.testid;
      expect(dropped).toHaveBeenCalledOnce();
      if (late) {
        expect(dropped.mock.calls[0]![0]).toMatchObject({ reason: "drop", result: "moved" });
        expect(changed.mock.calls.map(([value]) => (value as Row[]).map(item => `${item.id}:${item.groupId}:${item.name}`)))
          .toEqual([hit === "row-b" ? ["b:g1:B2", "a:g1:A2", "c:g2:C2"] : ["b:g1:B2", "c:g2:C2", "a:g2:A2"]]);
        if (hit !== "row-b") expect(focused()).toBe("group-toggle-g2");
      } else {
        expect(dropped.mock.calls[0]![0]).toMatchObject({ reason: "stale-target", result: "rejected" });
        expect(changed).not.toHaveBeenCalled();
        expect(read()).toEqual({ groups: ["g1", "g2"], rows: ["a:A2", "b:B2"] });
        // 이후 그룹 투영이 다시 바뀌어도 거절된 대상 헤더로 포커스를 옮기지 않는다.
        render(<Consumer data={rows("3")} />);
        expect(focused()).not.toBe("group-toggle-g2");
      }
    } finally {
      if (point) Object.defineProperty(document, "elementFromPoint", point);
      else Reflect.deleteProperty(document, "elementFromPoint");
    }
  });

  // 수정 전 소스에서도 통과한다. 이 수정의 증거가 아니라 기존 동작을 유지하는지 보는 시험이다.
  it("does not revive a group deleted while it was being dragged", () => {
    const onTransfer = vi.fn();
    const coordinator = createCominsTableTransferCoordinator<Row, Group>({ onTransfer });
    const point = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
    let release = false;
    function Tables({ removed }: { removed: boolean }) {
      useLayoutEffect(() => {
        if (release) window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, button: 0 }));
      });
      return <>
        {table({
          data: removed ? [row("k", "keep")] : [row("a", "g1"), row("k", "keep")],
          rowGrouping: grouping(removed ? [group("keep")] : [group("g1"), group("keep")]),
          tableTransfer: { coordinator, scope: "s", tableId: "source" },
        } as unknown as Partial<TableProps>)}
        {table({
          data: [row("t", "target")], rowGrouping: grouping([group("target")]),
          tableTransfer: { coordinator, scope: "s", tableId: "target" },
        } as unknown as Partial<TableProps>)}
      </>;
    }
    try {
      render(<Tables removed={false} />);
      const source = host.querySelector<HTMLElement>("[data-testid='group-drag-handle-g1']")!;
      const target = host.querySelector<HTMLElement>("[data-testid='group-row-target']")!;
      let hit = source;
      Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => hit });
      act(() => source.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0, buttons: 1 })));
      hit = target;
      act(() => window.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, buttons: 1 })));
      expect(target.hasAttribute("data-comins-group-drop-valid")).toBe(true);
      release = true;
      render(<Tables removed />);

      expect(onTransfer).not.toHaveBeenCalled();
      expect(read()).toEqual({ groups: ["keep", "target"], rows: ["k:k", "t:t"] });
    } finally {
      if (point) Object.defineProperty(document, "elementFromPoint", point);
      else Reflect.deleteProperty(document, "elementFromPoint");
    }
  });
});

describe("uncontrolled row edits", () => {
  const rows = [row("a", "g1", "A"), row("b", "g1", "B")];
  const groups = [group("g1")];
  const names = () => read().rows.map(value => value.split(":")[1]);
  const editable = { clipboardPaste: true, onChangeData: () => {} };
  const edit = (text: string) => act(() => { cell("a").dispatchEvent(pasteEvent(text)); });

  it("keeps an edit across re-renders with the same data and drops it for new data at once", () => {
    const view = (data: Row[], nextGroups = groups) => recorded(table({ ...editable, data, rowGrouping: grouping(nextGroups) }));
    render(view(rows));
    edit("Edited");
    expect(names()).toEqual(["Edited", "B"]);
    for (const value of replace(view(rows))) expect(value.rows).toEqual(["a:Edited", "b:B"]);
    for (const value of replace(view(rows, [group("g1"), group("g2")]))) expect(value.rows).toEqual(["a:Edited", "b:B"]);
    for (const value of replace(view([row("a", "g1", "New"), row("b", "g1", "B")]))) expect(value.rows).toEqual(["a:New", "b:B"]);
  });

  it("does not redraw when a controlled parent echoes the edited rows", () => {
    let owner: Row[] = rows;
    const view = () => recorded(table({ data: owner, clipboardPaste: true, onChangeData: next => { owner = next; }, rowGrouping: grouping(groups) }));
    render(view());
    edit("Edited");
    for (const value of replace(view())) expect(value.rows).toEqual(["a:Edited", "b:B"]);
    owner = rows;
    for (const value of replace(view())) expect(value.rows).toEqual(["a:A", "b:B"]);
  });

  // 요구사항 3-3: 그룹을 켠 첫 커밋만 원본 data를 그린다.
  it("shows source data for only the commit that turns grouping on", () => {
    const view = (grouped: boolean) => recorded(table({ ...editable, data: rows, ...(grouped ? { rowGrouping: grouping(groups) } : {}) }));
    render(view(false));
    edit("Edited");
    const seen = replace(view(true));
    expect(seen.map(value => value.rows[0])).toEqual(["a:A", "a:Edited"]);
    for (const value of replace(view(false))) expect(value.rows).toEqual(["a:Edited", "b:B"]);
  });

  it("uses new data and groups when grouping is turned on or off with a data change", () => {
    render(recorded(table({ data: before.data })));
    for (const value of replace(recorded(table({ data: after.data, rowGrouping: grouping(after.groups) })))) expect(value).toEqual(afterView);
    replace(recorded(table({ data: before.data })));
    expect(read()).toEqual({ groups: [], rows: ["a:a", "b:b"] });
  });

  it("keeps the edit when a handle or a resize from before grouping updates the table", () => {
    const ref = createRef<CominsTableRef<Row>>();
    const view = (grouped: boolean) => recorded(table({
      ...editable, columns: [{ field: "name", width: 120 }, { field: "age", width: 120, sort: true }], data: rows, ref,
      ...(grouped ? { rowGrouping: grouping(groups) } : {}),
    } as Partial<TableProps>));
    render(view(false));
    edit("Edited");
    const retained = ref.current!;
    const handle = host.querySelector<HTMLElement>("[data-testid='resize-name']")!;
    act(() => { handle.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, clientX: 0 })); });
    render(view(true));
    expect(names()).toEqual(["Edited", "B"]);

    act(() => { window.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, clientX: 30 })); });
    expect(ref.current!.getColumnLayout().columns.name?.width).toBeGreaterThan(120);
    expect(names()).toEqual(["Edited", "B"]);
    act(() => { window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, clientX: 30 })); });
    act(() => retained.setSortModel([{ columnId: "age", direction: "asc" }]));
    expect(names()).toEqual(["Edited", "B"]);
    render(view(true));
    expect(names()).toEqual(["Edited", "B"]);
  });
});

describe("mixed update priorities", () => {
  it("draws a transition replacement in one generation and keeps an urgent operation", async () => {
    const ref = createRef<CominsTableRef<Row>>();
    let set!: (value: typeof before) => void;
    function Consumer() {
      const [value, setValue] = useState(before);
      set = setValue;
      return recorded(table({ data: value.data, ref, rowGrouping: grouping(value.groups) } as Partial<TableProps>));
    }
    render(<Consumer />);
    commits = [];
    await act(async () => {
      startTransition(() => set(after));
      ref.current!.setSortModel([{ columnId: "name", direction: "desc" }]);
    });

    const allowed = [JSON.stringify(read()), JSON.stringify({ groups: ["g1", "g2"], rows: ["a:a", "b:b"] })];
    for (const value of commits) expect(allowed).toContain(JSON.stringify(value));
    expect(read()).toEqual(afterView);
    expect(ref.current!.getSortModel()).toEqual([{ columnId: "name", direction: "desc" }]);
  });

  it("applies an operation queued in a transition together with a synchronous replacement", async () => {
    const ref = createRef<CominsTableRef<Row>>();
    let set!: (value: typeof before) => void;
    function Consumer() {
      const [value, setValue] = useState(before);
      set = setValue;
      return recorded(table({ data: value.data, ref, rowGrouping: grouping(value.groups) } as Partial<TableProps>));
    }
    render(<Consumer />);
    commits = [];
    await act(async () => {
      startTransition(() => ref.current!.setSortModel([{ columnId: "name", direction: "desc" }]));
      flushSync(() => set(after));
    });

    for (const value of commits) expect(value).toEqual(afterView);
    expect(ref.current!.getSortModel()).toEqual([{ columnId: "name", direction: "desc" }]);
  });

  it.each([
    { does: "keeps", order: ["a", "b"], selected: ["b"] },
    { does: "clears, when the row order changes,", order: ["b", "a"], selected: [] },
  ])("$does a selection made in the same event as a replacement", ({ order, selected }) => {
    const ref = createRef<CominsTableRef<Row>>();
    let set!: (value: typeof before) => void;
    function Consumer() {
      const [value, setValue] = useState(before);
      set = setValue;
      return recorded(table({ data: value.data, ref, rowGrouping: grouping(value.groups) } as Partial<TableProps>));
    }
    render(<Consumer />);
    commits = [];
    act(() => { ref.current!.setSelectedRow(1); set({ ...after, data: order.map(id => row(id, id === "a" ? "g3" : "g2")) }); });

    for (const value of commits) expect(value).toEqual({ groups: ["g3", "g2"], rows: ["a:a", "b:b"] });
    expect(ref.current!.getSelection().rowIds).toEqual(selected);
  });

  it("never mixes generations when a selection notification requests sorting and another replacement", () => {
    const ref = createRef<CominsTableRef<Row>>();
    const last = { data: [row("z", "g9"), row("y", "g9")], groups: [group("g9")] };
    let set!: (value: typeof before) => void;
    let requested = false;
    function Consumer() {
      const [value, setValue] = useState(before);
      set = setValue;
      return recorded(table({
        data: value.data, ref, rowGrouping: grouping(value.groups),
        onChangeSelection: () => {
          if (requested || value !== after) return;
          requested = true;
          ref.current!.setSortModel([{ columnId: "name", direction: "asc" }]);
          set(last);
        },
      } as Partial<TableProps>));
    }
    render(<Consumer />);
    act(() => ref.current!.setSelectedRow(0));
    commits = [];
    act(() => set(after));

    expect(requested).toBe(true);
    const generations = [afterView, { groups: ["g9"], rows: ["y:y", "z:z"] }].map(value => JSON.stringify(value));
    for (const value of commits) expect(generations).toContain(JSON.stringify(value));
    expect(JSON.stringify(read())).toBe(generations[1]);
  });
});
