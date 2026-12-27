// @vitest-environment jsdom
import { act, createRef, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CominsTable, type CominsAfterDragRowPayload, type CominsColumnLayout, type CominsRowDragPayload, type CominsTableRef } from "../src";

type Row = { id: string; name: string; age: string; city: string; team: string };
const getRowId = (row: Row) => row.id;
/** "a:g1 b" 형식이며 그룹을 적지 않으면 g1이다. */
const rows = (spec: string): Row[] => spec.split(" ").map(item => {
  const [id, team = "g1"] = item.split(":");
  return { id: id!, name: id!, age: "1", city: `c${id}`, team };
});
const columns = (...ids: string[]) => ids.map(field => ({ field, width: 100 }));

let host: HTMLDivElement;
let root: Root;
let hit: Element | null;
const elementFromPoint = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  hit = null;
  Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => hit });
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  if (elementFromPoint) Object.defineProperty(document, "elementFromPoint", elementFromPoint);
  else Reflect.deleteProperty(document, "elementFromPoint");
  vi.unstubAllGlobals();
});
const find = (id: string) => host.querySelector<HTMLElement>(`[data-testid="${id}"]`)!;
const fire = (target: EventTarget, type: string, clientX = 0) => act(() => {
  target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons: type === "pointerup" ? 0 : 1, clientX }));
});

describe.each([false, true])("pointer gestures use the current table (StrictMode: %s)", strict => {
  const show = (props: object) => act(() => {
    const table = <CominsTable<Row> {...{ columns: columns("name", "age", "city"), data: rows("a b c"), getRowId, ...props } as never} />;
    root.render(strict ? <StrictMode>{table}</StrictMode> : table);
  });

  describe("a row drag that leaves the rows of its own table", () => {
    const grouping = { groups: [{ id: "g1" }], expandedGroupIds: ["g1"], onChangeExpandedGroupIds: () => {}, getGroupId: (group: { id: string }) => group.id, getRowGroupId: (row: Row) => row.team };
    it.each([["the header", {}], ["the header", { rowGrouping: grouping }], ["the empty body", {}]])("reports an invalid target over %s %o", (place, extra) => {
      const dragged = vi.fn<(payload: CominsRowDragPayload<Row>) => void>(), dropped = vi.fn<(payload: CominsAfterDragRowPayload<Row>) => void>();
      show({ rowProps: { draggable: true }, onRowDrag: dragged, onAfterDragRow: dropped, ...extra });
      hit = find("cell-c-name");
      fire(find("row-drag-handle-a"), "pointerdown");
      fire(window, "pointermove");
      expect(dragged.mock.lastCall![0].target).toMatchObject({ rowId: "c", valid: true });
      dragged.mockClear();

      hit = place === "the header" ? find("header-name") : host.querySelector(".comins-table__body-viewport");
      fire(window, "pointermove");
      fire(window, "pointermove");
      expect(dragged).toHaveBeenCalledOnce();
      expect(dragged.mock.lastCall![0].target).toMatchObject({ valid: false });
      expect(dragged.mock.lastCall![0].target.rowId).toBeUndefined();

      fire(window, "pointerup");
      expect(dropped).toHaveBeenCalledOnce();
      expect(dropped.mock.lastCall![0]).toMatchObject({ result: "rejected", reason: "invalid-target", target: { valid: false } });
      expect(dropped.mock.lastCall![0].target?.rowId).toBeUndefined();
    });

    it("reports the row again after the pointer returns", () => {
      const dragged = vi.fn<(payload: CominsRowDragPayload<Row>) => void>(), dropped = vi.fn(), changed = vi.fn();
      show({ rowProps: { draggable: true }, onRowDrag: dragged, onAfterDragRow: dropped, onChangeData: changed });
      hit = find("cell-c-name");
      fire(find("row-drag-handle-a"), "pointerdown");
      fire(window, "pointermove");
      hit = find("header-name");
      fire(window, "pointermove");
      hit = find("cell-c-name");
      fire(window, "pointermove");
      expect(dragged.mock.calls.map(([payload]) => payload.target.valid)).toEqual([true, false, true]);
      fire(window, "pointerup");
      expect(dropped.mock.lastCall![0]).toMatchObject({ result: "moved", target: { rowId: "c" } });
      expect(changed).toHaveBeenCalledOnce();
    });
  });

  // 기본 CSS에서는 자리표시가 pointer를 받지 않는다. 앱의 CSS가 받게 하면 생기는 경우이다.
  describe("a row drop on the placeholder after the rows change", () => {
    const grouping = {
      groups: [{ id: "g1" }, { id: "g2" }], expandedGroupIds: ["g1", "g2"], onChangeExpandedGroupIds: () => {}, getGroupId: (group: { id: string }) => group.id,
      getRowGroupId: (row: Row) => row.team, setRowGroupId: ({ row, toGroupId }: { row: Row; toGroupId: string }) => ({ ...row, team: toGroupId }),
    };
    it.each([
      ["the same rows", "a b c d", "a b c d", {}, "c"],
      ["reordered rows", "a b c d", "a b d c", {}, "d"],
      ["the same grouped rows", "a b c x:g2", "a b c x:g2", { rowGrouping: grouping }, "c"],
      ["reordered grouped rows", "a b c x:g2", "a b x:g2 c", { rowGrouping: grouping }, "x"],
    ])("moves the row to the place it shows: %s", (_, first, next, extra, target) => {
      const dropped = vi.fn();
      const props = { rowProps: { draggable: true }, onChangeData: () => {}, onAfterDragRow: dropped, ...extra };
      show({ ...props, data: rows(first) });
      hit = find("cell-c-name");
      fire(find("row-drag-handle-a"), "pointerdown");
      fire(window, "pointermove");
      show({ ...props, data: rows(next) });
      hit = find("row-move-placeholder");
      expect(hit.closest("tr")!.nextElementSibling!.getAttribute("data-testid")).toBe(`row-${target}`);
      fire(window, "pointerup");
      expect(dropped.mock.lastCall![0]).toMatchObject({ result: "moved", target: { rowId: target } });
    });
  });

  describe("a resize while the columns change", () => {
    it.each([["the resized column", ["age", "city"], 0], ["another column", ["name", "age"], 1]])("does not report %s after it is removed", (_, ids, calls) => {
      const ref = createRef<CominsTableRef<Row>>(), layouts: CominsColumnLayout[] = [];
      const props = { ref, onChangeColumnLayout: (layout: CominsColumnLayout) => { layouts.push(layout); } };
      show(props);
      fire(find("resize-name"), "pointerdown", 100);
      fire(window, "pointermove", 110);
      show({ ...props, columns: columns(...ids) });
      layouts.length = 0;
      fire(window, "pointermove", 150);
      expect(layouts).toHaveLength(calls);
      for (const layout of layouts) expect(Object.keys(layout.columns).sort()).toEqual([...ids].sort());
      expect(Object.keys(ref.current!.getColumnLayout().columns).every(id => ids.includes(id))).toBe(true);

      // 같은 열이 돌아오면 이어서 조절한다.
      show(props);
      fire(window, "pointermove", 130);
      expect(ref.current!.getColumnLayout().columns.name?.width).toBe(130);
      fire(window, "pointerup", 130);
      expect(host.querySelector("[data-resizing]")).toBeNull();
    });

    it("does not report a column group after it is removed", () => {
      const changed = vi.fn(), ref = createRef<CominsTableRef<Row>>();
      show({ ref, columnGroups: [{ id: "info", label: "Info", children: ["name", "age"] }], onChangeColumnLayout: changed });
      fire(find("resize-group-info"), "pointerdown", 100);
      show({ ref, columnGroups: [], onChangeColumnLayout: changed });
      const before = ref.current!.getColumnLayout();
      changed.mockClear();
      fire(window, "pointermove", 150);
      fire(window, "pointerup", 150);
      expect(changed).not.toHaveBeenCalled();
      expect(ref.current!.getColumnLayout()).toEqual(before);
    });
  });
});
