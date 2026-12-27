// @vitest-environment jsdom
import { act, createRef, useCallback, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { CominsTable, type CominsTableColumn, type CominsTableRef } from "../src";

type Row = { id: string; name: string; group: string };
const initial: Row[] = [
  { id: "a", name: "Alpha", group: "same" },
  { id: "b", name: "Beta", group: "same" },
];
const replacement: Row[] = [
  { id: "a", name: "After Alpha", group: "same" },
  { id: "c", name: "After Charlie", group: "same" },
];
const reordered: Row[] = [
  { id: "b", name: "Bravo", group: "same" },
  { id: "a", name: "Zulu", group: "same" },
];
const getRowId = (row: Row) => row.id;
const grouping = {
  groups: [{ id: "same" }],
  expandedGroupIds: ["same"],
  getGroupId: (value: { id: string }) => value.id,
  getRowGroupId: (row: Row) => row.group,
};

// 그룹 표는 행을 조정하기 전의 첫 커밋부터 새 행을 그리므로, 이전 셀의 정리도 조정 전에 실행된다.
// 이때 고른 선택은 이전 행 기준(groupedRead)으로 알린 뒤, 조정에서 행 ID 순서가 달라져 지워진다.
const modes = [
  { mode: "removes the only requested ID", after: replacement, indexes: [1], expected: [], groupedRead: { ids: ["b"], data: ["b"] } },
  { mode: "retains valid IDs in a mixed request", after: replacement, indexes: [1, 0, 1], expected: ["a"], groupedRead: { ids: ["b", "a", "b"], data: ["a", "b"] } },
  { mode: "keeps a surviving ID through row reorder", after: reordered, indexes: [1], expected: ["b"], groupedRead: { ids: ["b"], data: ["b"] } },
  { mode: "keeps the original ID order during sorted replacement", after: reordered, indexes: [1, 0], expected: ["b", "a"], groupedRead: { ids: ["b", "a"], data: ["a", "b"] }, sort: true },
] as const;
const boundaries = ["layout cleanup", "callback ref detach"] as const;
const cases = modes.flatMap((mode) => boundaries.flatMap((boundary) => (
  [false, true].map((grouped) => ({ ...mode, boundary, grouped }))
)));

it.each(cases)("$mode from $boundary (grouped $grouped)", (scenario) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const ref = createRef<CominsTableRef<Row>>();
  const onChangeSelection = vi.fn();
  const reads: Array<{ ids: (string | number)[]; data: string[] }> = [];
  let armed = false;

  function select(value: string) {
    if (!armed || value !== "Alpha") return;
    armed = false;
    const live = ref.current!;
    live.setSelectedRows([...scenario.indexes]);
    reads.push({
      ids: [...live.getSelection().rowIds],
      data: live.getSelectedRows().map(getRowId),
    });
  }

  function Cell({ value }: { value: string }) {
    const attach = useCallback((node: HTMLSpanElement | null) => {
      if (node === null && scenario.boundary === "callback ref detach") select(value);
    }, [value]);
    useLayoutEffect(() => () => {
      if (scenario.boundary === "layout cleanup") select(value);
    }, [value]);
    return <span ref={attach}>{value}</span>;
  }

  const columns: CominsTableColumn<Row>[] = [{
    field: "name",
    label: "Name",
    sort: true,
    cell: { renderer: ({ value }) => <Cell value={String(value)} /> },
  }];
  const render = (data: readonly Row[]) => {
    const props = { columns, data, getRowId, onChangeSelection, ref };
    return scenario.grouped
      ? <CominsTable {...props} rowGrouping={grouping} />
      : <CominsTable {...props} />;
  };

  try {
    act(() => root.render(render(initial)));
    if ("sort" in scenario) {
      act(() => ref.current!.setSortState({ columnId: "name", direction: "asc" }));
    }
    armed = true;
    act(() => root.render(render(scenario.after)));
    const final = ref.current!;
    const expectedData = scenario.after.map(getRowId)
      .filter((rowId) => scenario.expected.some((expected) => expected === rowId));
    if (scenario.grouped) {
      expect.soft(reads).toEqual([scenario.groupedRead]);
      expect.soft(final.getSelection().rowIds).toEqual([]);
      expect(final.getSelectedRows().map(getRowId)).toEqual([]);
      expect.soft(onChangeSelection.mock.calls.map(([selection]) => selection.rowIds)).toEqual([scenario.groupedRead.ids, []]);
    } else {
      expect.soft(reads).toEqual([{ ids: scenario.expected, data: expectedData }]);
      expect.soft(final.getSelection().rowIds).toEqual(scenario.expected);
      expect(final.getSelectedRows().map(getRowId)).toEqual(expectedData);
      expect.soft(onChangeSelection.mock.calls.map(([selection]) => selection.rowIds)).toEqual([scenario.expected]);
    }
    expect([...host.querySelectorAll("[data-comins-row-data-index]")]
      .map((node) => node.textContent?.trim())).toEqual(scenario.after.map((row) => row.name));
  } finally {
    armed = false;
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("selects the row on the current page through a handle taken on another page", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const ref = createRef<CominsTableRef<Row>>();
  const onChangeSelection = vi.fn();
  const data = [...initial, replacement[1]!];
  const columns: CominsTableColumn<Row>[] = [{ field: "name", label: "Name" }];
  const render = (rows: Row[], pageIndex: number) => <CominsTable
    columns={columns}
    data={rows}
    getRowId={getRowId}
    onChangeSelection={onChangeSelection}
    pagination={{ pageIndex, pageSize: 1 }}
    ref={ref}
  />;

  try {
    act(() => root.render(render(data, 1)));
    const previousHandle = ref.current!;
    const updated = data.map((row) => ({ ...row, name: `Edited ${row.name}` }));
    act(() => root.render(render(updated, 0)));
    expect(host.querySelector("[data-comins-row-data-index]")?.textContent?.trim()).toBe("Edited Alpha");
    act(() => previousHandle.setSelectedRow(0));
    expect(ref.current!.getSelection().rowIds).toEqual(["a"]);
    expect(ref.current!.getSelectedRows()).toEqual([updated[0]]);
    expect(onChangeSelection.mock.calls.map(([selection]) => selection.rowIds)).toEqual([["a"]]);
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
