// @vitest-environment jsdom
import { act, createRef, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CominsTable, type CominsTableColumn, type CominsTableRef } from "../src";

type Row = { id: string; name: string; value: string; group: string };
const make = (id: string, name: string, group = "g"): Row => ({ id, name, value: `v${id}`, group });
// 이름순은 b, c, a이다.
const data = [make("a", "3"), make("b", "1"), make("c", "2")];
const columns: CominsTableColumn<Row>[] = [
  { field: "name", label: "Name", sort: true, width: 100 },
  { field: "value", label: "Value", sort: true, width: 100 },
];
const getRowId = (row: Row) => row.id;
const asc = { columnId: "name", direction: "asc" as const };

let host: HTMLDivElement;
let root: Root;
const ref = createRef<CominsTableRef<Row>>();
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

const table = () => ref.current!;
const cellIds = (handle = table()) => handle.getSelectedCells().filter(cell => cell.columnId === "name").map(cell => cell.rowId);
const click = (id: string, shiftKey = false) => act(() => {
  host.querySelector(`[data-testid='cell-${id}-name']`)!.dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey }));
});
const selectRange = (from: string, to: string) => { click(from); click(to, true); };

describe.each([false, true])("ref reads return the latest values (StrictMode: %s)", strict => {
  const show = (props: object = {}) => act(() => {
    const element = <CominsTable<Row> {...{ ref, columns, data, getRowId, cellSelection: true, ...props } as never} />;
    root.render(strict ? <StrictMode>{element}</StrictMode> : element);
  });
  const resize = (id: string, width: number) => {
    const layout = table().getColumnLayout();
    table().setColumnLayout({ ...layout, columns: { ...layout.columns, [id]: { ...layout.columns[id], width } } });
  };

  it("in the event that changed the sort", () => {
    show();
    act(() => {
      table().setSortModel([asc]);
      expect([table().getSortModel(), table().getSortState()]).toEqual([[asc], asc]);
      table().clearSort();
      expect([table().getSortModel(), table().getSortState()]).toEqual([[], null]);
    });
  });
  it("in the event that changed column widths, so both changes are kept", () => {
    show();
    act(() => { resize("name", 200); resize("value", 300); });
    const { columns: result } = table().getColumnLayout();
    expect([result.name?.width, result.value?.width]).toEqual([200, 300]);
  });
  it("inside the change callbacks", () => {
    const reads: unknown[] = [];
    show({
      onChangeSortModel: () => reads.push(table().getSortModel()),
      onChangeColumnLayout: () => reads.push(table().getColumnLayout().order),
    });
    act(() => table().setSortModel([asc]));
    act(() => table().setColumnLayout({ columns: {}, order: ["value", "name"] }));
    expect(reads).toEqual([[asc], ["value", "name"]]);
  });
  it("through methods taken from ref.current earlier", () => {
    show();
    const old = { ...table() };
    act(() => { table().setSortModel([asc]); table().setColumnLayout({ columns: {}, order: ["value", "name"] }); });
    expect([old.getSortModel(), old.getSortState(), old.getColumnLayout().order]).toEqual([[asc], asc, ["value", "name"]]);
    selectRange("b", "c");
    expect(cellIds(old as CominsTableRef<Row>)).toEqual(["b", "c"]);
    show({ data: [make("d", "0"), ...data] });
    selectRange("d", "b");
    expect(cellIds(old as CominsTableRef<Row>)).toEqual(["d", "b"]);
  });

  describe("selected cells follow a sort made in the same event", () => {
    const readAfterSort = async () => {
      let read: string[] = [];
      let copied: Promise<string | null> | undefined;
      act(() => {
        table().setSortModel([asc]);
        read = cellIds();
        copied = table().copySelection("cells");
      });
      return { read, copied: await copied };
    };
    beforeEach(() => { vi.stubGlobal("navigator", { clipboard: { writeText: async () => {} } }); });

    it("in a flat table", async () => {
      show();
      selectRange("a", "b");
      expect(cellIds()).toEqual(["a", "b"]);
      const { read, copied } = await readAfterSort();
      expect(read).toEqual(["b", "c", "a"]);
      expect(copied).toBe("1\n2\n3");
      expect(cellIds()).toEqual(read);
    });
    it("in a filtered table", async () => {
      show({
        data: [...data, make("x", "1.5", "hidden")],
        columns: [...columns, { field: "group", label: "Group", filter: { kind: "text" } }],
        columnFiltering: { model: [{ columnId: "group", kind: "text", operator: "equals", value: "g" }], onChangeModel: () => {} },
      });
      expect(host.querySelector("[data-testid='cell-x-name']")).toBeNull();
      selectRange("a", "b");
      const { read } = await readAfterSort();
      expect(read).toEqual(["b", "c", "a"]);
      expect(cellIds()).toEqual(read);
    });
    it("in a grouped table", async () => {
      show({
        rowGrouping: {
          groups: [{ id: "g" }], getGroupId: (group: { id: string }) => group.id, getGroupLabel: () => "G", getRowGroupId: (row: Row) => row.group,
          expandedGroupIds: ["g"], onChangeExpandedGroupIds: () => {},
        },
      });
      selectRange("a", "b");
      const { read } = await readAfterSort();
      expect(read).toEqual(["b", "c", "a"]);
      expect(cellIds()).toEqual(read);
    });
    it("and copySelection checks disabled rows at their new positions", async () => {
      show({ rowProps: { disabled: (_row: Row, index: number) => index === 0 } });
      selectRange("b", "c");
      const { copied } = await readAfterSort();
      expect(copied).toBe("\n2");
    });
  });
});
