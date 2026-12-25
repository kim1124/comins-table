// @vitest-environment jsdom
import { act, createRef, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CominsTable, type CominsSelectionState, type CominsSortModel, type CominsSortState, type CominsTableRef } from "../src";
import { createCominsTableState, selectRow } from "../src/react/core-compat";
import { notifyReactStateChanges } from "../src/react/state";

type Row = { id: string; name: string; value: string };
const getRowId = (row: Row) => row.id;
const data: Row[] = [{ id: "a", name: "3", value: "x" }, { id: "b", name: "1", value: "y" }, { id: "c", name: "2", value: "z" }];
const columns = [{ field: "name", label: "Name", sort: true }, { field: "value", label: "Value", sort: true }];
const asc = { columnId: "name", direction: "asc" as const };
const desc = { columnId: "name", direction: "desc" as const };

let host: HTMLDivElement;
let root: Root;
let ref: React.RefObject<CominsTableRef<Row> | null>;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  ref = createRef();
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });
const shown = () => [...host.querySelectorAll("[data-comins-cell-column-id='name']")].map(node => node.textContent).join("");

describe.each([false, true])("a change callback that changes the table again (StrictMode: %s)", strict => {
  const render = (props: object) => {
    const table = <CominsTable<Row> {...{ ref, columns, data, getRowId, ...props } as never} />;
    root.render(strict ? <StrictMode>{table}</StrictMode> : table);
  };

  it.each(["flat", "tree"])("reports the restored sort last and displays it (%s)", kind => {
    const sorts: (CominsSortState | null)[] = [], models: CominsSortModel[] = [];
    act(() => render({
      ...(kind === "tree" ? { tree: true, data: data.map(item => ({ item })) } : {}),
      onChangeSort: (sort: CominsSortState | null) => { sorts.push(sort); if (sort === null) ref.current!.setSortState(asc); },
      onChangeSortModel: (model: CominsSortModel) => { models.push(model); },
    }));
    act(() => ref.current!.setSortState(desc));
    expect(shown()).toBe("321");
    act(() => ref.current!.clearSort());
    expect(ref.current!.getSortModel()).toEqual([asc]);
    expect(shown()).toBe("123");
    expect(sorts).toEqual([desc, null, asc]);
    expect(models).toEqual([[desc], [asc]]);
  });

  it("still reports the sort model when the callback only changes the selection", () => {
    const models: CominsSortModel[] = [];
    act(() => render({ onChangeSort: () => ref.current!.setSelectedRow(0), onChangeSortModel: (model: CominsSortModel) => { models.push(model); } }));
    act(() => ref.current!.setSortState(asc));
    expect(models).toEqual([[asc]]);
  });

  it("still reports the sort model when the callback sets the same sort again", () => {
    const models: CominsSortModel[] = [];
    act(() => render({ onChangeSort: (sort: CominsSortState | null) => ref.current!.setSortModel(sort ? [{ ...sort }] : []), onChangeSortModel: (model: CominsSortModel) => { models.push(model); } }));
    act(() => ref.current!.setSortState(asc));
    expect(models).toEqual([[asc]]);
  });

  it("reports the sort set in onChangeData last after a move clears the sort", () => {
    const sorts: (CominsSortState | null)[] = [], models: CominsSortModel[] = [];
    let live: readonly Row[] = data;
    const paint = () => render({
      data: live,
      onChangeData: (next: Row[]) => { live = next; paint(); ref.current!.setSortState(desc); },
      onChangeSort: (sort: CominsSortState | null) => { sorts.push(sort); },
      onChangeSortModel: (model: CominsSortModel) => { models.push(model); },
    });
    act(paint);
    act(() => ref.current!.setSortState(asc));
    act(() => ref.current!.setMoveTargetRow(0, 2));
    expect(ref.current!.getSortModel()).toEqual([desc]);
    expect(shown()).toBe("321");
    expect(sorts).toEqual([asc, desc]);
    expect(models).toEqual([[asc], [desc]]);
  });

  it("does not report an older sort model after onChangeSelection sorts again during an update", () => {
    const models: CominsSortModel[] = [];
    const show = (nextColumns: object[], rows: Row[]) => act(() => render({
      columns: nextColumns, data: rows,
      onChangeSelection: (selection: CominsSelectionState) => { if (!selection.rowIds.length) ref.current!.setSortState({ columnId: "value", direction: "asc" }); },
      onChangeSortModel: (model: CominsSortModel) => { models.push(model); },
    }));
    show(columns, data);
    act(() => ref.current!.setSortState(asc));
    act(() => ref.current!.setSelectedRow(0));
    models.length = 0;
    // 정렬한 열과 고른 행이 함께 사라진다.
    show([columns[1]!], [data[0]!]);
    expect(ref.current!.getSortModel()).toEqual([{ columnId: "value", direction: "asc" }]);
    expect(models).toEqual([[{ columnId: "value", direction: "asc" }]]);
  });
});

it("does not report a selection that onChangeData already replaced", () => {
  const input = { columns, data, rows: data, getRowId };
  const current = createCominsTableState(input), changed = { ...createCominsTableState(input), rows: [...data] };
  const newer = selectRow(changed, "b");
  let latest = changed;
  const reported: unknown[] = [];
  const callbacks = { onChangeData: () => { latest = newer; reported.push(newer.selection); }, onChangeSelection: (selection: unknown) => { reported.push(selection); } };
  notifyReactStateChanges(current, changed, callbacks, {}, () => latest);
  expect(reported).toEqual([newer.selection]);
});
