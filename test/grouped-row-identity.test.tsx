// @vitest-environment jsdom
import { act, createRef, StrictMode, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CominsTable, createCominsTableTransferCoordinator, type CominsTableRef } from "../src";

type Row = { group: string; id: string; name: string };
type Group = { id: string };
const getRowId = (row: Row) => row.id;
const columns = [{ field: "name", label: "Name", sort: true }];
/** "a:g1"은 그룹 g1의 행 a이다. */
const rows = (spec: string): Row[] => spec.split(" ").map(item => {
  const [id, group] = item.split(":");
  return { id: id!, group: group!, name: id! };
});
const grouping = (groupIds: string[], expandedGroupIds = groupIds) => ({
  groups: groupIds.map(id => ({ id })), expandedGroupIds, onChangeExpandedGroupIds: () => {}, groupDraggable: true,
  getGroupId: (group: Group) => group.id, getRowGroupId: (row: Row) => row.group,
});

let host: HTMLDivElement;
let root: Root;
const elementFromPoint = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  if (elementFromPoint) Object.defineProperty(document, "elementFromPoint", elementFromPoint);
  else Reflect.deleteProperty(document, "elementFromPoint");
  vi.unstubAllGlobals();
});
const find = (testId: string) => host.querySelector<HTMLElement>(`[data-testid='${testId}']`)!;
const fire = (target: EventTarget, type: string, init: MouseEventInit = {}) =>
  target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons: type === "pointerup" ? 0 : 1, ...init }));
const pointAt = (testId: string) => Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => find(testId) });

describe.each([false, true])("grouped rows after their position changes (StrictMode: %s)", strict => {
  const render = (content: ReactNode) => act(() => root.render(strict ? <StrictMode>{content}</StrictMode> : content));

  describe("focus after a group is folded", () => {
    const show = (spec: string, expanded: string[], extra: object = {}) =>
      render(<><button data-testid="outside" /><CominsTable {...{ columns, data: rows(spec), getRowId, rowGrouping: grouping(["g1", "g2"], expanded), ...extra } as never} /></>);
    const focused = () => (document.activeElement as HTMLElement).dataset.testid;
    const before = "a:g1 b:g1 x:g2 y:g2";
    it.each([
      ["unchanged rows", before],
      ["rows added above", "n:g1 m:g1 a:g1 b:g1 x:g2 y:g2"],
      ["a row removed above", "b:g1 x:g2 y:g2"],
      ["reordered groups of rows", "x:g2 y:g2 a:g1 b:g1"],
    ])("stays on a visible row or moves to the group that hid it: %s", (_, after) => {
      for (const target of ["cell-x-name", "row-x"]) {
        show(before, ["g1", "g2"]);
        act(() => find(target).focus());
        show(after, ["g1", "g2"]);
        expect(focused()).toBe(target);
        show(after, ["g2"]);
        expect(focused()).toBe(target);
        show(after, ["g1"]);
        expect(focused()).toBe("group-toggle-g2");
        // 사용자가 다른 곳으로 옮긴 포커스는 다시 접어도 가져오지 않는다.
        show(after, ["g1", "g2"]);
        act(() => find("outside").focus());
        show(after, ["g1"]);
        expect(focused()).toBe("outside");
      }
    });

    it("moves to the row's new group when the row changes group and is hidden in one update", () => {
      show(before, ["g1", "g2"]);
      act(() => find("cell-y-name").focus());
      show("y:g1 a:g1 b:g1 x:g2 n:g2", ["g2"]);
      expect(focused()).toBe("group-toggle-g1");
    });

    it("moves to the group of the focused row after sorting changed the order", () => {
      const ref = createRef<CominsTableRef<Row>>();
      show(before, ["g1", "g2"], { ref });
      act(() => find("cell-y-name").focus());
      act(() => ref.current!.setSortState({ columnId: "name", direction: "desc" }));
      show(before, ["g2"], { ref });
      expect(focused()).toBe("cell-y-name");
      show(before, ["g1"], { ref });
      expect(focused()).toBe("group-toggle-g2");
    });
  });

  describe("focus in a virtualized table that reuses row elements", () => {
    const show = (spec: string, expanded: string[]) =>
      render(<CominsTable {...{ columns, data: rows(spec), getRowId, rowGrouping: grouping(["g1", "g2"], expanded), virtualized: true } as never} />);
    const focused = () => (document.activeElement as HTMLElement).dataset.testid;
    const before = "a:g1 b:g1 c:g1 x:g2 y:g2 z:g2";
    it.each([
      ["rows removed above", "row-c", "c:g1 x:g2 y:g2 z:g2"],
      ["the focused row removed", "row-x", "a:g1 b:g1 c:g1 y:g2 z:g2"],
    ])("follows the row that now has the focus: %s", (_, target, after) => {
      for (const hidden of ["g1", "g2"]) {
        show(before, ["g1", "g2"]);
        act(() => { (document.activeElement as HTMLElement).blur(); find(target).focus(); });
        show(after, ["g1", "g2"]);
        // 포커스는 같은 DOM에 남고, 그 DOM은 g2의 행이 된다.
        expect(focused()).toMatch(/^row-[xy]$/);
        show(after, hidden === "g1" ? ["g2"] : ["g1"]);
        // g1을 접으면 행 수가 줄어 포커스가 있던 DOM이 없어질 수 있지만, g1 버튼이 가져가지는 않는다.
        if (hidden === "g1") expect(focused()).not.toBe("group-toggle-g1");
        else expect(focused()).toBe("group-toggle-g2");
      }
    });
  });

  it.each([false, true])("does not take focus from a table nested in a row detail (virtualized: %s)", virtualized => {
    const nested = () => <CominsTable columns={columns as never} data={rows("n:none m:none")} getRowId={getRowId} />;
    const show = (spec: string, expanded: string[]) => render(<CominsTable {...{
      columns, data: rows(spec), getRowId, rowGrouping: grouping(["g1", "g2"], expanded), virtualized,
      expandedRowIds: ["x"], onChangeExpandedRowIds: () => {}, renderRowDetail: nested,
    } as never} />);
    for (const after of ["a:g1 b:g1 x:g2 y:g2", "b:g1 x:g2 y:g2"]) {
      show("a:g1 b:g1 x:g2 y:g2", ["g1", "g2"]);
      act(() => { (document.activeElement as HTMLElement).blur(); find("row-n").focus(); });
      show(after, ["g1", "g2"]);
      show(after, ["g2"]);
      expect((document.activeElement as HTMLElement).dataset.testid).toBe("row-n");
    }
  });

  describe("a drop on another table right after an edit", () => {
    /** 채우기로 s2를 s1 값으로 바꾸고 놓는다. */
    const drop = (kind: "row" | "group", edit: "none" | "displayed" | "same event") => {
      const transferred = vi.fn();
      const after = vi.fn();
      const changedGroups = vi.fn();
      const ref = createRef<CominsTableRef<Row>>();
      const coordinator = createCominsTableTransferCoordinator<Row, Group>({ onTransfer: transferred });
      const sourceGrouping = { ...grouping(["A"]), onChangeGroups: changedGroups }, targetGrouping = grouping([kind === "row" ? "A" : "T"]);
      const targetRows = rows(kind === "row" ? "t1:A" : "t1:T");
      function App() {
        const [data, setData] = useState(() => rows("s1:A s2:A s3:A"));
        const common = { columns, getRowId, rowProps: { draggable: true } };
        return <>
          <CominsTable {...{ ...common, ref, "data-testid": "source", data, onChangeData: setData, onAfterDragRow: after, fillHandle: true, rowGrouping: sourceGrouping, tableTransfer: { coordinator, scope: "x", tableId: "source" } } as never} />
          <CominsTable {...{ ...common, "data-testid": "target", data: targetRows, rowGrouping: targetGrouping, tableTransfer: { coordinator, scope: "x", tableId: "target" } } as never} />
        </>;
      }
      render(<App />);
      act(() => { fire(find("cell-s1-name"), "click"); });
      act(() => { fire(find("cell-s2-name"), "click", { shiftKey: true }); });
      const pickUp = () => {
        pointAt(kind === "row" ? "row-t1" : "group-row-T");
        act(() => { fire(find(kind === "row" ? "row-drag-handle-s3" : "group-drag-handle-A"), "pointerdown"); });
        act(() => { fire(window, "pointermove"); });
      };
      const fill = () => { expect(ref.current!.fillSelection("down")).toBe(true); };
      pickUp();
      if (edit === "displayed") act(fill);
      act(() => { if (edit === "same event") fill(); fire(window, "pointerup"); });
      const names = () => {
        const result = transferred.mock.lastCall?.[0];
        return result && (kind === "row" ? result.source : result.target).data.map((row: Row) => row.name).join(" ");
      };
      const first = { result: after.mock.lastCall?.[0].result, reason: after.mock.lastCall?.[0].reason, names: names() };
      // 거절한 뒤 다시 끌면 바뀐 행을 보낸다.
      if (!transferred.mock.calls.length) { pickUp(); act(() => { fire(window, "pointerup"); }); }
      expect(changedGroups).not.toHaveBeenCalled();
      return { ...first, last: names() };
    };
    it("moves a row only with the edited rows", () => {
      expect(drop("row", "none")).toMatchObject({ result: "moved", names: "s1 s2" });
      expect(drop("row", "displayed")).toMatchObject({ result: "moved", names: "s1 s1" });
      expect(drop("row", "same event")).toEqual({ result: "rejected", reason: "stale-target", names: undefined, last: "s1 s1" });
    });
    it("moves a group only with the edited rows", () => {
      expect(drop("group", "none")).toMatchObject({ names: "t1 s1 s2 s3" });
      expect(drop("group", "displayed")).toMatchObject({ names: "t1 s1 s1 s3" });
      expect(drop("group", "same event")).toMatchObject({ names: undefined, last: "t1 s1 s1 s3" });
    });
  });
});
