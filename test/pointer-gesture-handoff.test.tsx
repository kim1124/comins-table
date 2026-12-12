// @vitest-environment jsdom
import { act, StrictMode } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CominsTable } from "../src";

const columns = [{ field: "name" }, { field: "age" }];
const columnGroups = [{ id: "profile", children: ["name", "age"] }];
const rows = [{ id: "a", name: "A", age: 20 }, { id: "b", name: "B", age: 30 }];
const rowGroups = [{ id: "people" }];
const rowGestureEvents = ["pointermove", "pointerup", "pointercancel", "blur", "keydown"];
const cell = (id: string) => `[data-testid="cell-${id}-name"]`;
const rowHandle = (id: string) => `[data-testid="row-drag-handle-${id}"]`;
const groupHandle = '[data-testid="group-drag-handle-people"]';
const resizeHandle = '[data-testid="resize-name"]';
const fillHandle = '[data-testid="fill-handle"]';

let host: HTMLDivElement;
let root: Root;
let liveGestureEvents: () => string[];
let frames: Set<number>;
let originalHitTest: PropertyDescriptor | undefined;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  originalHitTest = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
  Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => host.querySelector(cell("a")) });
  const added = vi.spyOn(window, "addEventListener");
  const removed = vi.spyOn(window, "removeEventListener");
  liveGestureEvents = () => added.mock.calls.filter(([type, listener]) => rowGestureEvents.includes(type) &&
    !removed.mock.calls.some(([removedType, removedListener]) => type === removedType && listener === removedListener))
    .map(([type]) => type);
  frames = new Set();
  let frameId = 0;
  vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => {
    frames.add(++frameId);
    return frameId;
  });
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation(id => { frames.delete(id); });
});

afterEach(() => {
  act(() => window.dispatchEvent(new Event("pointercancel")));
  act(() => root.unmount());
  host.remove();
  if (originalHitTest) Object.defineProperty(document, "elementFromPoint", originalHitTest);
  else Reflect.deleteProperty(document, "elementFromPoint");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function pointerDown(selector: string) {
  const target = host.querySelector<HTMLElement>(selector);
  expect(target).not.toBeNull();
  const event = new MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, buttons: 1 });
  Object.defineProperty(event, "pointerId", { value: 7 });
  act(() => target!.dispatchEvent(event));
}

function mount({ afterRowDrag = vi.fn(), onFocus, grouped = false }:
  { afterRowDrag?: ReturnType<typeof vi.fn>; onFocus?: React.FocusEventHandler; grouped?: boolean } = {}) {
  act(() => root.render(<StrictMode><div onFocus={onFocus}>
    <CominsTable columns={columns} columnGroups={columnGroups} data={rows} getRowId={row => row.id}
      rowProps={{ draggable: true }} cellSelection fillHandle onChangeData={() => {}}
      onAfterDragRow={afterRowDrag}
      rowGrouping={grouped ? {
        getGroupId: group => group.id, getRowGroupId: () => "people", groups: rowGroups,
        expandedGroupIds: ["people"], groupDraggable: true, onChangeGroups: () => {},
      } : undefined}
    />
  </div></StrictMode>));
}

function trackFillCapture() {
  act(() => host.querySelector<HTMLElement>(cell("a"))!.click());
  const button = host.querySelector<HTMLButtonElement>(fillHandle);
  expect(button).not.toBeNull();
  const held = new Set<number>();
  Object.assign(button!, {
    setPointerCapture: (pointerId: number) => held.add(pointerId),
    releasePointerCapture: (pointerId: number) => held.delete(pointerId),
  });
  return held;
}

it.each([
  { kind: "cell range", selector: cell("b") },
  { kind: "column resize", selector: resizeHandle },
  { kind: "column-group resize", selector: '[data-testid="resize-group-profile"]' },
  { kind: "row-group drag", selector: groupHandle },
  { kind: "fill", selector: fillHandle },
])("does not start $kind after the previous row drag synchronously unmounts the table", ({ selector }) => {
  const afterRowDrag = vi.fn(() => flushSync(() => root.render(null)));
  mount({ afterRowDrag, grouped: selector === groupHandle });
  const held = selector === fillHandle ? trackFillCapture() : new Set<number>();
  pointerDown('[data-testid="row-drag-handle-a"]');
  expect(liveGestureEvents()).toEqual(rowGestureEvents);

  pointerDown(selector);

  expect(afterRowDrag).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ reason: "pointer-cancel", result: "cancelled" }));
  expect(host.childElementCount).toBe(0);
  expect({ events: liveGestureEvents(), held: [...held], frames: frames.size }).toEqual({ events: [], held: [], frames: 0 });
});

it("does not capture a pointer or schedule a fill frame when focus synchronously unmounts the table", () => {
  const onFocus = vi.fn((event: React.FocusEvent) => {
    if ((event.target as HTMLElement).dataset.testid === "fill-handle") flushSync(() => root.render(null));
  });
  mount({ onFocus });
  const held = trackFillCapture();

  pointerDown(fillHandle);

  expect(onFocus).toHaveBeenCalled();
  expect(host.childElementCount).toBe(0);
  expect({ events: liveGestureEvents(), held: [...held], frames: frames.size }).toEqual({ events: [], held: [], frames: 0 });
});

it("keeps the nested cell range gesture started by the previous row drag's cancellation callback", () => {
  const afterRowDrag = vi.fn(() => pointerDown(cell("b")));
  mount({ afterRowDrag });
  pointerDown('[data-testid="row-drag-handle-a"]');

  pointerDown(resizeHandle);

  expect(afterRowDrag).toHaveBeenCalledOnce();
  expect(host.querySelector(resizeHandle)?.hasAttribute("data-resizing")).toBe(false);
  expect(liveGestureEvents()).toEqual(["pointermove", "pointerup", "pointercancel", "blur"]);
  act(() => root.render(null));
  expect(liveGestureEvents()).toEqual([]);
});

it.each([
  { change: "keep the source row", canMove: true },
  { change: "replace the source data with the same ID", canMove: true },
  { change: "turn off dragging for the source", canMove: false },
  { change: "disable the source", canMove: false },
  { change: "remove the source row", canMove: false },
  { change: "replace the source row with a new ID", canMove: false },
])("revalidates a replacement row drag when the previous row drag's callback can $change", ({ change, canMove }) => {
  const onChangeData = vi.fn();
  const onRowDrag = vi.fn();
  const afterRowDrag = vi.fn(({ reason, row }) => {
    if (reason === "pointer-cancel" && row.id === "a") flushSync(() => root.render(table(true)));
  });
  const getRowId = (row: (typeof rows)[number]) => row.id;
  const sourceRow = change === "replace the source row with a new ID" ? { id: "c", name: "New ID", age: 40 }
    : change === "replace the source data with the same ID" ? { id: "b", name: "Updated", age: 50 } : rows[1]!;
  const nextRows = change === "remove the source row" ? [rows[0]!] : [rows[0]!, sourceRow];
  const table = (changed: boolean) => <StrictMode><CominsTable
    columns={columns} data={changed ? nextRows : rows} getRowId={getRowId}
    rowProps={{
      draggable: row => !(changed && change === "turn off dragging for the source" && row.id === "b"),
      disabled: row => changed && change === "disable the source" && row.id === "b",
    }}
    onAfterDragRow={afterRowDrag} onRowDrag={onRowDrag} onChangeData={onChangeData}
  /></StrictMode>;
  act(() => root.render(table(false)));
  const tableRoot = host.querySelector("[data-comins-table-instance-id]");
  expect(tableRoot).not.toBeNull();
  pointerDown(rowHandle("a"));
  expect(liveGestureEvents()).toEqual(rowGestureEvents);
  onRowDrag.mockClear();

  pointerDown(rowHandle("b"));

  expect(host.querySelector("[data-comins-table-instance-id]")).toBe(tableRoot);
  expect(afterRowDrag).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    row: expect.objectContaining({ id: "a" }), result: "cancelled", reason: "pointer-cancel",
  }));
  const events = liveGestureEvents();
  act(() => window.dispatchEvent(new MouseEvent("pointerup")));
  expect(liveGestureEvents()).toEqual([]);
  if (canMove) {
    expect(events).toEqual(rowGestureEvents);
    expect(onChangeData).toHaveBeenCalledExactlyOnceWith([sourceRow, rows[0]]);
    expect(onRowDrag).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      row: expect.objectContaining({ id: "b" }), target: expect.objectContaining({ rowId: "a", valid: true }),
    }));
    expect(afterRowDrag).toHaveBeenLastCalledWith(expect.objectContaining({
      row: expect.objectContaining({ id: "b" }), result: "moved", reason: "drop",
    }));
  } else {
    expect({ events, dragCalls: onRowDrag.mock.calls, dataCalls: onChangeData.mock.calls }).toEqual({
      events: [], dragCalls: [], dataCalls: [],
    });
    expect(afterRowDrag).toHaveBeenCalledOnce();
  }
});

it.each(["disable the source", "start a nested cell range"] as const)("revalidates a row drag when onBeforeRowDrag can %s", (change) => {
  const onRowDrag = vi.fn();
  const onBeforeRowDrag = vi.fn(() => {
    if (change === "disable the source") flushSync(() => root.render(table(true)));
    else pointerDown(cell("b"));
  });
  const table = (disabled: boolean) => <StrictMode><CominsTable
    columns={columns} data={rows} getRowId={row => row.id} cellSelection
    rowProps={{ draggable: true, disabled }} onBeforeRowDrag={onBeforeRowDrag} onRowDrag={onRowDrag}
  /></StrictMode>;
  act(() => root.render(table(false)));

  pointerDown(rowHandle("a"));

  expect(onBeforeRowDrag).toHaveBeenCalledOnce();
  const events = change === "disable the source" ? [] : ["pointermove", "pointerup", "pointercancel", "blur"];
  expect({ events: liveGestureEvents(), dragCalls: onRowDrag.mock.calls }).toEqual({ events, dragCalls: [] });
  act(() => root.render(null));
  expect(liveGestureEvents()).toEqual([]);
});

it.each([
  "keep the anchor selectable",
  "disable the anchor cell",
  "turn off cell selection",
  "remove the anchor row",
  "remove the anchor column",
] as const)("revalidates a replacement cell range when the previous row drag's callback can %s", (change) => {
  const select = vi.fn();
  const afterRowDrag = vi.fn(() => flushSync(() => root.render(table(true))));
  const getRowId = (row: (typeof rows)[number]) => row.id;
  const remainingRows = rows.slice(0, 1);
  const remainingColumns = columns.slice(1);
  const table = (changed: boolean) => <StrictMode><CominsTable
    columns={changed && change === "remove the anchor column" ? remainingColumns : columns}
    data={changed && change === "remove the anchor row" ? remainingRows : rows}
    getRowId={getRowId}
    rowProps={{ draggable: true, disabled: changed && change === "disable the anchor cell" }}
    cellSelection={!(changed && change === "turn off cell selection")}
    onAfterDragRow={afterRowDrag}
    onChangeSelection={select}
  /></StrictMode>;
  act(() => root.render(table(false)));
  const tableRoot = host.querySelector("[data-comins-table-instance-id]");
  expect(tableRoot).not.toBeNull();
  pointerDown('[data-testid="row-drag-handle-a"]');
  expect(liveGestureEvents()).toEqual(rowGestureEvents);

  pointerDown(cell("b"));

  expect(afterRowDrag).toHaveBeenCalledOnce();
  expect(host.querySelector("[data-comins-table-instance-id]")).toBe(tableRoot);
  const events = liveGestureEvents();
  Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => host.querySelector('[data-testid="cell-a-age"]') });
  act(() => window.dispatchEvent(new MouseEvent("pointermove", { buttons: 1 })));
  const ranges = select.mock.calls.map(([selection]) => selection.range).filter(Boolean);
  if (change === "keep the anchor selectable") {
    expect(events).toEqual(["pointermove", "pointerup", "pointercancel", "blur"]);
    expect(ranges).toEqual([{
      anchor: { rowId: "b", columnId: "name" },
      focus: { rowId: "a", columnId: "age" },
    }]);
  } else {
    expect({ events, ranges }).toEqual({ events: [], ranges: [] });
  }
  act(() => root.render(null));
  expect(liveGestureEvents()).toEqual([]);
});
