// @vitest-environment jsdom
import { act, Activity, createRef, StrictMode, useEffect, useLayoutEffect, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CominsTable, createCominsTableTransferCoordinator, type CominsTableProps, type CominsTableRef } from "../src";

type Row = { id: string; name: string; age: number; city: string };
type Props = Partial<CominsTableProps<Row>>;
const gestureEvents = ["pointermove", "pointerup", "pointercancel", "blur", "keydown"];
const getRowId = (row: Row) => row.id;
const createRows = (version: string, ids = ["a", "b", "c"]): Row[] =>
  ids.map((id, index) => ({ id, name: `${version}-${id}`, age: index, city: version }));
const createColumns = (version: string) => [
  { field: "name" as const, label: `Name ${version}`, width: 100, minWidth: 90, maxWidth: 200, sort: true as const },
  { field: "age" as const, label: `Age ${version}`, width: 100 },
  { field: "city" as const, label: `City ${version}`, width: 100 },
];
const createGroups = () => [{ id: "profile", label: "Profile", children: ["name", "age"] }];

let host: HTMLDivElement;
let root: Root;
let hit: Element | null;
let liveGestureEvents: () => string[];
let originalHitTest: PropertyDescriptor | undefined;

const find = (id: string) => host.querySelector<HTMLElement>(`[data-testid="${id}"]`)!;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  hit = null;
  originalHitTest = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
  Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => hit });
  const live: [string, unknown][] = [];
  const { addEventListener, removeEventListener } = window;
  vi.spyOn(window, "addEventListener").mockImplementation((...args: Parameters<typeof addEventListener>) => {
    if (gestureEvents.includes(args[0])) live.push([args[0], args[1]]);
    addEventListener.apply(window, args);
  });
  vi.spyOn(window, "removeEventListener").mockImplementation((...args: Parameters<typeof removeEventListener>) => {
    const index = live.findIndex(([type, listener]) => type === args[0] && listener === args[1]);
    if (index >= 0) live.splice(index, 1);
    removeEventListener.apply(window, args);
  });
  liveGestureEvents = () => live.map(([type]) => type);
});

afterEach(() => {
  act(() => root.unmount());
  expect(liveGestureEvents()).toEqual([]);
  host.remove();
  if (originalHitTest) Object.defineProperty(document, "elementFromPoint", originalHitTest);
  else Reflect.deleteProperty(document, "elementFromPoint");
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function render(props: Props, mode: "visible" | "hidden" = "visible") {
  act(() => root.render(<StrictMode><Activity mode={mode}>
    <CominsTable columns={createColumns("1")} data={createRows("1")} getRowId={getRowId} {...props as object} />
  </Activity></StrictMode>));
}

function fire(target: EventTarget, type: string, clientX = 0, pointerType = "mouse") {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons: type === "pointerup" ? 0 : 1, clientX });
  Object.assign(event, { pointerId: 7, pointerType });
  act(() => { target.dispatchEvent(event); });
  return event;
}

const headerOrder = () => [...host.querySelectorAll<HTMLElement>("[data-comins-column-id]")].map(header => header.dataset.cominsColumnId);

it("extends a cell range over replaced rows and reports it to the latest callback", () => {
  const first = vi.fn(), latest = vi.fn();
  render({ onChangeSelection: first });
  fire(find("cell-a-name"), "pointerdown");
  hit = find("cell-b-age");
  fire(window, "pointermove");
  expect(first).toHaveBeenLastCalledWith(expect.objectContaining({
    range: { anchor: { rowId: "a", columnId: "name" }, focus: { rowId: "b", columnId: "age" } },
  }));
  first.mockClear();

  render({ data: createRows("2"), columns: createColumns("2"), onChangeSelection: latest });
  expect(liveGestureEvents()).toEqual(["pointermove", "pointerup", "pointercancel", "blur"]);
  latest.mockClear();
  hit = find("cell-c-name");
  fire(window, "pointermove");

  expect(latest).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    range: { anchor: { rowId: "a", columnId: "name" }, focus: { rowId: "c", columnId: "name" } },
  }));
  expect(first).not.toHaveBeenCalled();
  fire(window, "pointerup");
  expect(liveGestureEvents()).toEqual([]);
  hit = find("cell-b-name");
  fire(window, "pointermove");
  expect(latest).toHaveBeenCalledOnce();
});

it.each(["pointercancel", "blur"])("ends a cell range on %s after replacement", type => {
  const select = vi.fn();
  render({ onChangeSelection: select });
  fire(find("cell-a-name"), "pointerdown");
  render({ data: createRows("2"), onChangeSelection: select });
  fire(window, type);
  expect(liveGestureEvents()).toEqual([]);
  select.mockClear();
  // 끝난 드래그의 시작 셀이 남으면 셀의 pointermove 처리기가 범위를 다시 넓힌다.
  fire(find("cell-c-name"), "pointermove");
  expect(select).not.toHaveBeenCalled();
});

it("ends a cell range in the commit that removes its first row", () => {
  const select = vi.fn();
  render({ onChangeSelection: select });
  fire(find("cell-a-name"), "pointerdown");
  hit = find("cell-b-age");
  fire(window, "pointermove");
  render({ data: createRows("2", ["b", "c"]), onChangeSelection: select });
  expect(liveGestureEvents()).toEqual([]);
  select.mockClear();
  hit = find("cell-c-name");
  fire(window, "pointermove");
  expect(select).not.toHaveBeenCalled();
});

it("drops a moving column on the latest layout and reports it once to the latest callback", () => {
  const first = vi.fn(), latest = vi.fn();
  render({ onChangeColumnLayout: first });
  fire(find("column-move-handle-city"), "pointerdown");
  hit = find("header-age");
  fire(window, "pointermove");
  expect(find("header-age").dataset.columnDropValid).toBe("true");

  render({ data: createRows("2"), columns: createColumns("2"), onChangeColumnLayout: latest });
  expect(liveGestureEvents()).toEqual(gestureEvents.slice(0, 3).concat("keydown", "blur"));
  expect(find("header-city").dataset.columnPlaceholder).toBe("true");
  expect(find("column-move-ghost").textContent).toContain("City 2");
  hit = find("header-name");
  fire(window, "pointermove");
  expect(find("header-name").dataset.columnDropValid).toBe("true");
  fire(window, "pointerup");

  expect(headerOrder()).toEqual(["city", "name", "age"]);
  expect(latest).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ order: ["city", "name", "age"] }));
  expect(first).not.toHaveBeenCalled();
  expect(find("header-city").dataset.columnPlaceholder).toBeUndefined();
  expect(liveGestureEvents()).toEqual([]);
});

it("drops a moving column group after replacement", () => {
  const latest = vi.fn();
  render({ columnGroups: createGroups() });
  fire(find("column-group-move-handle-profile"), "pointerdown");
  render({ data: createRows("2"), columns: createColumns("2"), columnGroups: createGroups(), onChangeColumnLayout: latest });
  hit = find("header-city");
  fire(window, "pointermove");
  expect(find("header-group-profile").dataset.columnPlaceholder).toBe("true");
  expect(find("header-city").dataset.columnDropValid).toBe("true");
  fire(window, "pointerup");
  expect(latest).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ order: ["city", "name", "age"] }));
  expect(liveGestureEvents()).toEqual([]);
});

it("keeps resolving a column-group target from the columns currently visible", () => {
  const onChangeColumnLayout = vi.fn();
  render({ columnGroups: createGroups(), onChangeColumnLayout });
  fire(find("column-move-handle-city"), "pointerdown");
  hit = find("header-group-profile");
  fire(window, "pointermove");
  expect(find("header-group-profile").dataset.columnDropValid).toBe("true");

  // 그룹 맨 앞에 새 열이 생기면 그 열을 기준으로 계산한다.
  render({
    columns: [{ id: "extra", field: "city", label: "Extra", width: 100 }, ...createColumns("2")],
    columnGroups: [{ id: "profile", label: "Profile", children: ["extra", "name", "age"] }],
    onChangeColumnLayout,
  });
  expect(find("header-extra")).not.toBeNull();
  onChangeColumnLayout.mockClear();
  hit = find("header-group-profile");
  fire(window, "pointermove");
  expect(find("header-group-profile").dataset.columnDropValid).toBe("true");
  fire(window, "pointerup");
  expect(onChangeColumnLayout).toHaveBeenCalledOnce();
  expect(onChangeColumnLayout.mock.lastCall![0].order[0]).toBe("city");
});

it("suppresses the sort click of a canceled column move until its own pointer ends after replacement", () => {
  const onChangeSort = vi.fn();
  render({ onChangeSort });
  fire(find("column-move-handle-name"), "pointerdown");
  act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true })); });
  expect(find("header-name").dataset.columnPlaceholder).toBeUndefined();
  expect(liveGestureEvents()).toEqual(["pointerup", "pointercancel", "blur"]);

  render({ data: createRows("2"), columns: createColumns("2"), onChangeSort });
  act(() => { vi.runAllTimers(); });
  expect(liveGestureEvents()).toEqual(["pointerup", "pointercancel", "blur"]);
  fire(find("header-name"), "pointerup");
  expect(liveGestureEvents()).toEqual([]);
  fire(find("header-name"), "click");
  expect(onChangeSort).not.toHaveBeenCalled();

  act(() => { vi.runAllTimers(); });
  fire(find("header-name"), "click");
  expect(onChangeSort).toHaveBeenCalledOnce();
});

it("starts a touch column move that was waiting for its long press during replacement", () => {
  render({});
  fire(find("header-city"), "pointerdown", 0, "touch");
  act(() => { vi.advanceTimersByTime(500); });
  render({ data: createRows("2"), columns: createColumns("2") });
  expect(find("header-city").dataset.columnPlaceholder).toBeUndefined();
  act(() => { vi.advanceTimersByTime(500); });
  expect(find("header-city").dataset.columnPlaceholder).toBe("true");
  hit = find("header-name");
  fire(window, "pointermove", 0, "touch");
  fire(window, "pointerup", 0, "touch");
  expect(headerOrder()).toEqual(["city", "name", "age"]);
});

it("resizes a column within the limits it started with and reports to the latest callback", () => {
  const first = vi.fn(), latest = vi.fn(), onChangeSort = vi.fn();
  render({ onChangeColumnLayout: first });
  fire(find("resize-name"), "pointerdown", 100);
  const columns = createColumns("2").map(column => ({ ...column, minWidth: 20, maxWidth: 900 }));
  render({ data: createRows("2"), columns, onChangeColumnLayout: latest, onChangeSort });
  first.mockClear();
  latest.mockClear();
  expect(find("resize-name").dataset.resizing).toBe("true");

  const width = () => latest.mock.lastCall![0].columns.name.width;
  fire(window, "pointermove", 130);
  expect(width()).toBe(130);
  fire(window, "pointermove", 0);
  expect(width()).toBe(90);
  fire(window, "pointermove", 500);
  expect(width()).toBe(200);
  expect(latest).toHaveBeenCalledTimes(3);
  expect(first).not.toHaveBeenCalled();

  fire(find("header-name"), "pointerup", 500);
  expect(find("resize-name").dataset.resizing).toBeUndefined();
  expect(liveGestureEvents()).toEqual([]);
  fire(find("header-name"), "click", 500);
  expect(onChangeSort).not.toHaveBeenCalled();
  act(() => { vi.runAllTimers(); });
  fire(find("header-name"), "click", 500);
  expect(onChangeSort).toHaveBeenCalledOnce();
});

it("resizes a column group after replacement and reports to the latest callback", () => {
  const first = vi.fn(), latest = vi.fn();
  render({ columnGroups: createGroups(), onChangeColumnLayout: first });
  fire(find("resize-group-profile"), "pointerdown", 100);
  render({ data: createRows("2"), columns: createColumns("2"), columnGroups: createGroups(), onChangeColumnLayout: latest });
  first.mockClear();
  latest.mockClear();
  expect(find("resize-group-profile").dataset.resizing).toBe("true");
  fire(window, "pointermove", 140);

  const { name, age } = latest.mock.lastCall![0].columns;
  expect(name.width + age.width).toBe(240);
  expect(latest).toHaveBeenCalledOnce();
  expect(first).not.toHaveBeenCalled();
  fire(window, "pointercancel", 140);
  expect(find("resize-group-profile").dataset.resizing).toBeUndefined();
  expect(liveGestureEvents()).toEqual([]);
});

it("ends every gesture when an Activity hides the table and starts new ones after it is shown", () => {
  const onChangeColumnLayout = vi.fn(), onChangeSelection = vi.fn();
  const props = { onChangeColumnLayout, onChangeSelection };
  render(props);
  for (const start of ["cell-a-name", "column-move-handle-city", "resize-name"]) {
    fire(find(start), "pointerdown", 100);
    expect(liveGestureEvents()).not.toEqual([]);
    render(props, "hidden");
    expect(liveGestureEvents()).toEqual([]);
    render(props);
  }
  onChangeSelection.mockClear();
  onChangeColumnLayout.mockClear();

  fire(find("cell-a-name"), "pointerdown");
  hit = find("cell-b-age");
  fire(window, "pointermove");
  fire(window, "pointerup");
  expect(onChangeSelection).toHaveBeenCalledOnce();
  fire(find("resize-age"), "pointerdown", 100);
  fire(window, "pointermove", 120);
  fire(window, "pointerup", 120);
  expect(onChangeColumnLayout).toHaveBeenCalledOnce();
  fire(find("column-move-handle-city"), "pointerdown");
  hit = find("header-name");
  fire(window, "pointermove");
  fire(window, "pointerup");
  expect(headerOrder()).toEqual(["city", "name", "age"]);
});

const escape = () => act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true })); });
const draggable = { rowProps: { draggable: true } };
const placeholder = () => find("row-move-placeholder");

/** 사용자 콜백 안에서 표를 바꾸는 경우를 만든다. */
function renderNow(node: React.ReactNode) {
  flushSync(() => root.render(node));
}
const strictTable = (props: Props) => <StrictMode><Activity mode="visible">
  <CominsTable columns={createColumns("1")} data={createRows("1")} getRowId={getRowId} {...draggable} {...props as object} />
</Activity></StrictMode>;

/** 자동 스크롤이 걸리도록 본문의 크기를 정하고, 예약된 프레임 수를 돌려준다. */
function trackAutoScroll(viewport: HTMLElement) {
  vi.spyOn(viewport, "getBoundingClientRect").mockReturnValue({ top: 0, bottom: 100, height: 100 } as DOMRect);
  Object.defineProperties(viewport, { scrollHeight: { configurable: true, value: 1000 }, clientHeight: { configurable: true, value: 100 } });
  const frames = new Map<number, FrameRequestCallback>();
  let id = 0;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => { frames.set(++id, callback); return id; });
  vi.stubGlobal("cancelAnimationFrame", (frame: number) => frames.delete(frame));
  return () => frames.size;
}

function fireAt(type: string, clientY: number) {
  act(() => { window.dispatchEvent(new MouseEvent(type, { bubbles: true, buttons: type === "pointerup" ? 0 : 1, clientY })); });
}

it("drags the current row to the latest callbacks after replacement", () => {
  const first = { onRowDrag: vi.fn(), onAfterDragRow: vi.fn(), onChangeData: vi.fn() };
  const latest = { onRowDrag: vi.fn(), onAfterDragRow: vi.fn(), onChangeData: vi.fn() };
  render({ ...draggable, ...first });
  hit = find("cell-a-name");
  fire(find("row-drag-handle-a"), "pointerdown");
  expect(first.onRowDrag).toHaveBeenCalledOnce();

  // 같은 ID의 새 행이 다른 위치로 옮겨 온다.
  const next = createRows("2", ["b", "a", "c"]);
  render({ ...draggable, ...latest, data: next });
  expect(liveGestureEvents()).toEqual(gestureEvents);
  hit = find("cell-c-name");
  fire(window, "pointermove");
  const current = { id: "a", data: next[1], dataIndex: 1, index: 1 };
  expect(latest.onRowDrag).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    row: current, target: expect.objectContaining({ rowId: "c", dataIndex: 2, valid: true }),
  }));
  expect(latest.onRowDrag.mock.calls[0]![0].row.data).toBe(next[1]);

  fire(window, "pointerup");
  expect(latest.onChangeData).toHaveBeenCalledExactlyOnceWith([next[0], next[2], next[1]]);
  expect(latest.onAfterDragRow).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ row: current, result: "moved", reason: "drop" }));
  expect(latest.onAfterDragRow.mock.calls[0]![0].row.data).toBe(next[1]);
  expect(first.onRowDrag).toHaveBeenCalledOnce();
  expect(first.onAfterDragRow).not.toHaveBeenCalled();
  expect(first.onChangeData).not.toHaveBeenCalled();
  expect(liveGestureEvents()).toEqual([]);
});

it("cancels a row drag once in the commit that removes its row", () => {
  const onAfterDragRow = vi.fn(), onRowDrag = vi.fn(), onChangeData = vi.fn();
  const props = { ...draggable, onAfterDragRow, onRowDrag, onChangeData };
  render(props);
  const frames = trackAutoScroll(host.querySelector<HTMLElement>(".comins-table__body-viewport")!);
  fire(find("row-drag-handle-a"), "pointerdown");
  hit = find("cell-b-name");
  fireAt("pointermove", 95);
  expect(placeholder()).not.toBeNull();
  expect(frames()).toBe(1);

  const kept = createRows("2");
  render({ ...props, data: kept });
  expect(onAfterDragRow).not.toHaveBeenCalled();
  render({ ...props, data: createRows("3", ["b", "c"]) });
  expect(onAfterDragRow).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    event: null, result: "cancelled", reason: "stale-target", target: expect.objectContaining({ rowId: "b" }),
  }));
  // 사라진 행은 마지막으로 있던 값을 전달한다.
  expect(onAfterDragRow.mock.calls[0]![0].row.data).toBe(kept[0]);
  expect(placeholder()).toBeNull();
  expect({ events: liveGestureEvents(), frames: frames() }).toEqual({ events: [], frames: 0 });

  onRowDrag.mockClear();
  render({ ...props, data: createRows("4") });
  hit = find("cell-c-name");
  fireAt("pointermove", 95);
  fireAt("pointerup", 95);
  expect(onAfterDragRow).toHaveBeenCalledOnce();
  expect(onRowDrag).not.toHaveBeenCalled();
  expect(onChangeData).not.toHaveBeenCalled();
});

it.each<{ change: string; index: number; props: Props }>([
  { change: "sorting", index: 2, props: { columns: createColumns("1").map(column => column.field === "name" ? { ...column, sort: (left: unknown, right: unknown) => String(right).localeCompare(String(left)) } : column) } },
  { change: "another page", index: 0, props: { pagination: { pageIndex: 1, pageSize: 1 } } },
  { change: "a filter", index: 0, props: {
    columns: createColumns("1").map(column => ({ ...column, filter: { kind: "text" as const } })),
    columnFiltering: { model: [{ columnId: "name", kind: "text", operator: "contains", value: "-c" }], onChangeModel: () => {} },
  } as Props },
])("keeps a row drag when $change changes only the displayed rows", ({ change, index, props }) => {
  const onAfterDragRow = vi.fn(), onChangeData = vi.fn();
  const base = { ...draggable, onAfterDragRow, onChangeData };
  render(base);
  hit = find("cell-a-name");
  fire(find("row-drag-handle-a"), "pointerdown");
  const next = createRows("2");
  render({ ...base, data: next, ...props });
  if (change === "sorting") fire(find("header-name"), "click");
  else expect(find("row-a")).toBeNull();
  expect(onAfterDragRow).not.toHaveBeenCalled();
  expect(liveGestureEvents()).toEqual(gestureEvents);
  escape();
  expect(onAfterDragRow).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    row: { id: "a", data: next[0], dataIndex: 0, index }, result: "cancelled", reason: "escape",
  }));
  expect(onAfterDragRow.mock.calls[0]![0].row.data).toBe(next[0]);
});

it("keeps a row drag when a virtual window or a collapsed group hides its row", () => {
  const ids = Array.from({ length: 60 }, (_, index) => `r${index}`);
  const onAfterDragRow = vi.fn();
  const base = { ...draggable, onAfterDragRow, virtualized: true, "buffer-size": 0, data: createRows("1", ids) };
  render(base);
  hit = find("cell-r0-name");
  fire(find("row-drag-handle-r0"), "pointerdown");
  const viewport = host.querySelector<HTMLElement>(".comins-table__body-viewport")!;
  act(() => { viewport.scrollTop = 1500; viewport.dispatchEvent(new Event("scroll")); vi.runAllTimers(); });
  expect(find("row-r0")).toBeNull();
  render({ ...base, data: createRows("2", ids) });
  expect(onAfterDragRow).not.toHaveBeenCalled();
  escape();
  expect(onAfterDragRow).toHaveBeenCalledOnce();

  onAfterDragRow.mockClear();
  renderGroups({ onAfterDragRow, ...draggable });
  hit = find("cell-a-name");
  fire(find("row-drag-handle-a"), "pointerdown");
  renderGroups({ onAfterDragRow, ...draggable }, { expandedGroupIds: [] });
  expect(find("row-a")).toBeNull();
  expect(onAfterDragRow).not.toHaveBeenCalled();
  escape();
  expect(onAfterDragRow).toHaveBeenCalledOnce();
});

it("follows the position of a dragged row when the table has no getRowId", () => {
  const onAfterDragRow = vi.fn();
  const base = { ...draggable, onAfterDragRow, getRowId: undefined };
  render(base);
  hit = find("cell-1-name");
  fire(find("row-drag-handle-1"), "pointerdown");
  const next = createRows("2", ["a", "c"]);
  render({ ...base, data: next });
  expect(onAfterDragRow).not.toHaveBeenCalled();
  render({ ...base, data: next.slice(0, 1) });
  expect(onAfterDragRow).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ result: "cancelled", reason: "stale-target" }));
  expect(onAfterDragRow.mock.calls[0]![0].row.data).toBe(next[1]);
});

it.each([
  { end: "pointercancel", reason: "pointer-cancel" },
  { end: "blur", reason: "blur" },
  { end: "escape", reason: "escape" },
  { end: "unmount", reason: "pointer-cancel" },
  { end: "hide", reason: "pointer-cancel" },
] as const)("reports $end of a replaced row drag once to the latest callback", ({ end, reason }) => {
  const first = vi.fn(), latest = vi.fn();
  render({ ...draggable, onAfterDragRow: first });
  hit = find("cell-b-name");
  fire(find("row-drag-handle-a"), "pointerdown");
  const props = { ...draggable, data: createRows("2"), onAfterDragRow: latest };
  render(props);
  if (end === "escape") escape();
  else if (end === "unmount") act(() => root.render(null));
  else if (end === "hide") render(props, "hidden");
  else fire(window, end);
  expect(latest).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ result: "cancelled", reason }));
  expect(latest.mock.calls[0]![0].row.data).toBe(props.data[0]);
  expect(first).not.toHaveBeenCalled();
  expect(liveGestureEvents()).toEqual([]);
  if (end === "hide") render(props);
  expect(placeholder()).toBeNull();
  fire(window, "pointerup");
  expect(latest).toHaveBeenCalledOnce();
});

it("ends a row drag once when its own callback removes the row or the table", () => {
  const removed = vi.fn();
  const onRowDrag = vi.fn(({ target }) => {
    if (target.rowId === "b") renderNow(strictTable({ data: createRows("2", ["b", "c"]), onRowDrag, onAfterDragRow: removed }));
  });
  render({ ...draggable, onRowDrag, onAfterDragRow: removed });
  hit = find("cell-a-name");
  fire(find("row-drag-handle-a"), "pointerdown");
  hit = find("cell-b-name");
  fire(window, "pointermove");
  expect(removed).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ result: "cancelled", reason: "stale-target" }));
  expect(liveGestureEvents()).toEqual([]);
  expect(placeholder()).toBeNull();

  // 드롭 결과를 받은 소비자가 표를 바로 제거해도 끝났다는 알림은 온다.
  const dropped = vi.fn();
  const onChangeData = vi.fn(() => renderNow(null));
  render({ ...draggable, onChangeData, onAfterDragRow: dropped });
  hit = find("cell-c-name");
  fire(find("row-drag-handle-a"), "pointerdown");
  fire(window, "pointerup");
  expect(onChangeData).toHaveBeenCalledOnce();
  expect(host.childElementCount).toBe(0);
  expect(dropped).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ result: "moved", reason: "drop" }));
});

it.each(["unmount", "restore"] as const)("notifies once when the stale-target callback itself makes the table %s", change => {
  const props: Props = { ...draggable };
  const onAfterDragRow = vi.fn(({ reason }) => {
    if (reason === "stale-target") root.render(change === "unmount" ? null : strictTable({ ...props, data: createRows("3") }));
  });
  Object.assign(props, { onAfterDragRow });
  render(props);
  hit = find("cell-b-name");
  fire(find("row-drag-handle-a"), "pointerdown");
  render({ ...props, data: createRows("2", ["b", "c"]) });
  expect(onAfterDragRow).toHaveBeenCalledOnce();
  expect(find("row-a") === null).toBe(change === "unmount");
  expect(liveGestureEvents()).toEqual([]);
  fire(window, "pointerup");
  expect(onAfterDragRow).toHaveBeenCalledOnce();
});

it("starts with the position that onBeforeRowDrag moved the row to", () => {
  const ref = createRef<CominsTableRef<Row>>(), onRowDrag = vi.fn();
  render({ ...draggable, ref, onRowDrag, onBeforeRowDrag: () => flushSync(() => ref.current!.setMoveTargetRow(2, 0)) } as Props);
  hit = find("cell-b-name");
  fire(find("row-drag-handle-a"), "pointerdown");
  expect(onRowDrag).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ row: expect.objectContaining({ id: "a", dataIndex: 2, index: 2 }) }));
});

it("follows a row that onBeforeRowDrag replaces", () => {
  const onAfterDragRow = vi.fn(), next = createRows("2");
  const onBeforeRowDrag = vi.fn(() => renderNow(strictTable({ data: next, onAfterDragRow, onBeforeRowDrag })));
  render({ ...draggable, onAfterDragRow, onBeforeRowDrag });
  hit = find("cell-b-name");
  fire(find("row-drag-handle-a"), "pointerdown");
  expect(liveGestureEvents()).toEqual(gestureEvents);
  escape();
  expect(onAfterDragRow).toHaveBeenCalledOnce();
  expect(onAfterDragRow.mock.calls[0]![0].row.data).toBe(next[0]);
});

it.each([
  { change: "removes the dragged row", dragged: "a", ids: ["b", "c", "d"] },
  { change: "removes the dragged row below the drop position", dragged: "d", ids: ["a", "b", "c"] },
  { change: "puts another row at the drop position", dragged: "a", ids: ["a", "c", "d", "b"] },
])("rejects a drop between the table update and its display when the update $change", ({ dragged, ids }) => {
  const onAfterDragRow = vi.fn(), onChangeData = vi.fn();
  let replace = (_: Row[]) => {};
  function Consumer() {
    const [data, setData] = useState(() => createRows("1", ["a", "b", "c", "d"]));
    replace = setData;
    // 부모의 effect는 표가 새 데이터를 받아들인 뒤, 새 행을 그리기 전에 실행된다.
    useEffect(() => { if (data[0]!.city === "2") window.dispatchEvent(new MouseEvent("pointerup")); }, [data]);
    return <CominsTable columns={createColumns("1")} data={data} getRowId={getRowId} {...draggable} onAfterDragRow={onAfterDragRow} onChangeData={onChangeData} />;
  }
  act(() => root.render(<Consumer />));
  hit = find("cell-b-name");
  fire(find(`row-drag-handle-${dragged}`), "pointerdown");
  act(() => replace(createRows("2", ids)));
  expect(onAfterDragRow).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ result: "rejected", reason: "stale-target" }));
  expect(onChangeData).not.toHaveBeenCalled();
  expect(liveGestureEvents()).toEqual([]);
});

type RowGroup = { id: string; version: string };
const createRowGroups = (version: string, ids = ["a", "b", "c"]) => ids.map(id => ({ id, version }));
/** 행마다 같은 ID의 그룹에 하나씩 넣는다. */
function renderGroups(props: Props, grouping: object = {}) {
  render({ ...props, rowGrouping: {
    getGroupId: (group: RowGroup) => group.id, getRowGroupId: getRowId, groupDraggable: true,
    groups: createRowGroups("1"), expandedGroupIds: ["a", "b", "c"], ...grouping,
  } } as Props);
}
const groupIds = () => [...host.querySelectorAll<HTMLElement>("[data-comins-group-row]")].map(row => row.dataset.cominsGroupId);

it("drops a row group on the latest groups and reports it to the latest callback", () => {
  const first = vi.fn(), latest = vi.fn();
  renderGroups({}, { onChangeGroups: first });
  hit = find("group-row-c");
  fire(find("group-drag-handle-a"), "pointerdown");
  // 드래그 중 순서가 바뀌고 c가 삭제되고 d가 추가된다.
  const groups = createRowGroups("2", ["b", "d", "a"]);
  renderGroups({ data: createRows("2") }, { groups, onChangeGroups: latest });
  expect(liveGestureEvents()).toEqual(gestureEvents);
  hit = find("group-row-b");
  vi.spyOn(hit, "getBoundingClientRect").mockReturnValue({ top: 10, height: 10 } as DOMRect);
  fire(window, "pointermove");
  expect(find("group-row-b").dataset.cominsGroupDropPosition).toBe("before");
  fire(window, "pointerup");
  expect(latest).toHaveBeenCalledExactlyOnceWith([groups[2], groups[0], groups[1]], {
    fromIndex: 2, toIndex: 0, groupId: "a", targetGroupId: "b", reason: "move",
  });
  expect(first).not.toHaveBeenCalled();
  expect(liveGestureEvents()).toEqual([]);
});

it("does not bring back a row group that was deleted during the drag", () => {
  const onChangeGroups = vi.fn();
  renderGroups({}, { onChangeGroups });
  fire(find("group-drag-handle-a"), "pointerdown");
  const groups = createRowGroups("1", ["a", "b"]);
  renderGroups({}, { groups, onChangeGroups });
  hit = find("group-row-b");
  fire(window, "pointerup");
  expect(onChangeGroups).toHaveBeenCalledExactlyOnceWith([groups[1], groups[0]], expect.objectContaining({ fromIndex: 0, toIndex: 1 }));
});

it("ends a row-group drag silently in the commit that removes its group", () => {
  const onChangeGroups = vi.fn();
  renderGroups({}, { onChangeGroups });
  const frames = trackAutoScroll(host.querySelector<HTMLElement>(".comins-table__body-viewport")!);
  fire(find("group-drag-handle-a"), "pointerdown");
  hit = find("group-row-c");
  fireAt("pointermove", 95);
  expect(find("group-row-c").dataset.cominsGroupDropPosition).toBe("after");
  expect(frames()).toBe(1);
  renderGroups({ data: createRows("2", ["b", "c"]) }, { groups: createRowGroups("2", ["b", "c"]), onChangeGroups });
  expect(find("group-row-c").dataset.cominsGroupDropPosition).toBeUndefined();
  expect({ events: liveGestureEvents(), frames: frames() }).toEqual({ events: [], frames: 0 });
  fireAt("pointermove", 95);
  fireAt("pointerup", 95);
  expect(onChangeGroups).not.toHaveBeenCalled();
  expect(groupIds()).toEqual(["b", "c"]);
});

it("does not drop a row group when its target or onChangeGroups is gone", () => {
  const onChangeGroups = vi.fn();
  renderGroups({}, { onChangeGroups });
  fire(find("group-drag-handle-a"), "pointerdown");
  hit = find("group-row-c");
  fire(window, "pointermove");
  renderGroups({}, { groups: createRowGroups("2", ["a", "b"]), onChangeGroups });
  expect(liveGestureEvents()).toEqual(gestureEvents);
  // 포인터 아래에 있던 c가 사라져 표의 빈 곳을 가리킨다.
  hit = host.querySelector(".comins-table__body-viewport");
  fire(window, "pointerup");
  expect(onChangeGroups).not.toHaveBeenCalled();

  fire(find("group-drag-handle-a"), "pointerdown");
  hit = find("group-row-b");
  fire(window, "pointermove");
  renderGroups({}, { groups: createRowGroups("3", ["a", "b"]) });
  fire(window, "pointerup");
  expect(onChangeGroups).not.toHaveBeenCalled();
  expect(liveGestureEvents()).toEqual([]);
});

it.each(["pointercancel", "blur", "escape", "unmount", "hide"])("ends a replaced row-group drag without a change on %s", end => {
  const onChangeGroups = vi.fn();
  renderGroups({}, { onChangeGroups });
  fire(find("group-drag-handle-a"), "pointerdown");
  hit = find("group-row-c");
  fire(window, "pointermove");
  renderGroups({ data: createRows("2") }, { groups: createRowGroups("2"), onChangeGroups });
  if (end === "escape") escape();
  else if (end === "unmount") act(() => root.render(null));
  else if (end === "hide") render({}, "hidden");
  else fire(window, end);
  expect(liveGestureEvents()).toEqual([]);
  if (end === "hide") renderGroups({ data: createRows("2") }, { groups: createRowGroups("2"), onChangeGroups });
  expect(host.querySelector("[data-comins-group-drop-position]")).toBeNull();
  fire(window, "pointerup");
  expect(onChangeGroups).not.toHaveBeenCalled();
});

it("does not start a row-group drag when the previous drag's callback removes the group", () => {
  const onChangeGroups = vi.fn();
  const removed = { ...draggable, data: createRows("2", ["b", "c"]), rowGrouping: {
    getGroupId: (group: RowGroup) => group.id, getRowGroupId: getRowId, groupDraggable: true, groups: createRowGroups("2", ["b", "c"]), onChangeGroups,
  } } as Props;
  renderGroups({ ...draggable, onAfterDragRow: () => renderNow(strictTable(removed)) }, { onChangeGroups });
  hit = find("cell-b-name");
  fire(find("row-drag-handle-b"), "pointerdown");
  fire(find("group-drag-handle-a"), "pointerdown");
  expect(groupIds()).toEqual(["b", "c"]);
  expect(liveGestureEvents()).toEqual([]);
  expect(host.querySelector("[data-comins-group-drop-position]")).toBeNull();
});

it("ends a row-group drag once when onChangeGroups synchronously removes the table", () => {
  const onChangeGroups = vi.fn(() => renderNow(null));
  renderGroups({}, { onChangeGroups });
  fire(find("group-drag-handle-a"), "pointerdown");
  hit = find("group-row-c");
  fire(window, "pointerup");
  expect(onChangeGroups).toHaveBeenCalledOnce();
  expect(host.childElementCount).toBe(0);
  expect(liveGestureEvents()).toEqual([]);
});

it("transfers or cancels a cross-table row drag after its source is replaced", () => {
  const onTransfer = vi.fn();
  const coordinator = createCominsTableTransferCoordinator<Row>({ onTransfer });
  const targetRows = createRows("t", ["x", "y"]);
  const columns = createColumns("1");
  const show = (data: Row[], onAfterDragRow: () => void) => act(() => root.render(<StrictMode>
    <CominsTable columns={columns} data={data} getRowId={getRowId} {...draggable} onAfterDragRow={onAfterDragRow}
      tableTransfer={{ coordinator, scope: "drag", tableId: "source" }} />
    <CominsTable columns={columns} data={targetRows} getRowId={getRowId}
      tableTransfer={{ coordinator, scope: "drag", tableId: "target" }} />
  </StrictMode>));
  const first = vi.fn(), moved = vi.fn();
  show(createRows("1"), first);
  hit = find("cell-a-name");
  fire(find("row-drag-handle-a"), "pointerdown");
  hit = find("cell-x-name");
  fire(window, "pointermove");
  const next = createRows("2");
  show(next, moved);
  expect(find("row-x").dataset.cominsRowDropValid).toBe("true");
  fire(window, "pointerup");
  expect(onTransfer).toHaveBeenCalledOnce();
  expect(onTransfer.mock.calls[0]![0].target.data[0]).toBe(next[0]);
  expect(moved).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    result: "moved", reason: "drop", sourceTableId: "source", target: expect.objectContaining({ tableId: "target", rowId: "x" }),
  }));
  expect(moved.mock.calls[0]![0].row.data).toBe(next[0]);
  expect(first).not.toHaveBeenCalled();

  onTransfer.mockClear();
  const cancelled = vi.fn();
  hit = find("cell-a-name");
  fire(find("row-drag-handle-a"), "pointerdown");
  hit = find("cell-x-name");
  fire(window, "pointermove");
  show(createRows("3", ["b", "c"]), cancelled);
  expect(cancelled).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ result: "cancelled", reason: "stale-target" }));
  expect(find("row-x").dataset.cominsRowDropValid).toBeUndefined();
  expect(find("row-x").dataset.cominsCrossRowDropPosition).toBeUndefined();
  fire(window, "pointerup");
  expect(onTransfer).not.toHaveBeenCalled();
  expect(liveGestureEvents()).toEqual([]);
});

it.each([
  { source: "removed", ids: ["b", "c"] },
  { source: "kept", ids: ["c", "a", "b"] },
])("rejects a cross-table row drop between the table update and its display when the row is $source", ({ ids }) => {
  const onTransfer = vi.fn(), onAfterDragRow = vi.fn();
  const coordinator = createCominsTableTransferCoordinator<Row>({ onTransfer });
  const columns = createColumns("1"), targetRows = createRows("t", ["x", "y"]);
  let replace = (_: Row[]) => {};
  function Consumer() {
    const [data, setData] = useState(() => createRows("1"));
    replace = setData;
    // 부모의 effect는 표가 새 데이터를 받아들인 뒤, 새 행을 그리기 전에 실행된다.
    useEffect(() => { if (data[0]!.city === "2") window.dispatchEvent(new MouseEvent("pointerup")); }, [data]);
    return <>
      <CominsTable columns={columns} data={data} getRowId={getRowId} {...draggable} onAfterDragRow={onAfterDragRow}
        tableTransfer={{ coordinator, scope: "drag", tableId: "source" }} />
      <CominsTable columns={columns} data={targetRows} getRowId={getRowId} tableTransfer={{ coordinator, scope: "drag", tableId: "target" }} />
    </>;
  }
  act(() => root.render(<Consumer />));
  fire(find("row-drag-handle-a"), "pointerdown");
  hit = find("cell-x-name");
  fire(window, "pointermove");
  expect(find("row-x").dataset.cominsRowDropValid).toBe("true");
  act(() => replace(createRows("2", ids)));
  expect(onTransfer).not.toHaveBeenCalled();
  expect(onAfterDragRow).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ result: "rejected", reason: "stale-target" }));
  expect(liveGestureEvents()).toEqual([]);
});

it("stops auto-scrolling the target table when a cross-table row drag loses its row", () => {
  const onAfterDragRow = vi.fn();
  const coordinator = createCominsTableTransferCoordinator<Row>({ onTransfer: vi.fn() });
  const columns = createColumns("1"), targetRows = createRows("t", ["x", "y"]);
  const show = (data: Row[]) => act(() => root.render(<StrictMode>
    <CominsTable columns={columns} data={data} getRowId={getRowId} {...draggable} onAfterDragRow={onAfterDragRow}
      tableTransfer={{ coordinator, scope: "drag", tableId: "source" }} />
    <CominsTable columns={columns} data={targetRows} getRowId={getRowId} tableTransfer={{ coordinator, scope: "drag", tableId: "target" }} />
  </StrictMode>));
  show(createRows("1"));
  const frames = trackAutoScroll(host.querySelectorAll<HTMLElement>(".comins-table__body-viewport")[1]!);
  fire(find("row-drag-handle-a"), "pointerdown");
  hit = find("cell-x-name");
  fireAt("pointermove", 95);
  expect(frames()).toBe(1);
  show(createRows("2", ["b", "c"]));
  expect(onAfterDragRow).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ result: "cancelled", reason: "stale-target" }));
  expect({ events: liveGestureEvents(), frames: frames() }).toEqual({ events: [], frames: 0 });
});

/** 행마다 같은 ID의 그룹에 넣은 두 표를 그린다. onCommit은 원본 데이터가 바뀐 커밋의 단계마다 불린다. */
function createGroupTables(targetIds: string[], canTransfer = () => true) {
  const onTransfer = vi.fn(), onChangeGroups = vi.fn();
  const coordinator = createCominsTableTransferCoordinator<Row, RowGroup>({ onTransfer });
  let onCommit: (phase: string) => void = () => {};
  function Name({ value }: { value: string }) {
    useLayoutEffect(() => onCommit("cell layout"), [value]);
    return value;
  }
  const columns = [{ ...createColumns("1")[0]!, cell: { renderer: ({ value }: { value: unknown }) => <Name value={String(value)} /> } }];
  const table = (tableId: string, data: Row[], groups: RowGroup[], props: object = {}) => <CominsTable {...{
    columns, data, getRowId, ...draggable, tableTransfer: { coordinator, scope: "drag", tableId, ...props },
    rowGrouping: {
      expandedGroupIds: groups.map(group => group.id), getGroupId: (group: RowGroup) => group.id, getRowGroupId: getRowId, groupDraggable: true, groups,
      setRowGroupId: ({ row }: { row: Row }) => row,
      ...(tableId === "source" ? { onChangeGroups } : {}),
    },
  } as unknown as CominsTableProps<Row>} />;
  const targetRows = createRows("t", targetIds), targetGroups = createRowGroups("t", targetIds);
  function Parent({ data, groups }: { data: Row[]; groups: RowGroup[] }) {
    useLayoutEffect(() => onCommit("parent layout"), [data]);
    useEffect(() => onCommit("parent effect"), [data]);
    return <>{table("source", data, groups)}{table("target", targetRows, targetGroups, { canTransfer })}</>;
  }
  const show = (version: string, ids?: string[], commit: (phase: string) => void = () => {}) => {
    const data = createRows(version, ids), groups = createRowGroups(version, ids);
    onCommit = commit;
    act(() => root.render(<StrictMode><Parent data={data} groups={groups} /></StrictMode>));
    return { data, groups };
  };
  const targetGroup = (id: string) => host.querySelectorAll("[data-comins-table-instance-id]")[1]!.querySelector<HTMLElement>(`[data-testid="group-row-${id}"]`)!;
  return { onChangeGroups, onTransfer, show, targetGroup };
}

it("transfers the current row group and rows after the source is replaced", () => {
  const { onChangeGroups, onTransfer, show, targetGroup } = createGroupTables(["x", "y"]);
  show("1");
  fire(find("group-drag-handle-a"), "pointerdown");
  hit = targetGroup("x");
  vi.spyOn(hit, "getBoundingClientRect").mockReturnValue({ top: 10, height: 10 } as DOMRect);
  fire(window, "pointermove");
  const { data, groups } = show("2", ["b", "a", "c"]);
  expect(liveGestureEvents()).toEqual(gestureEvents);
  fire(window, "pointerup");
  expect(onTransfer).toHaveBeenCalledOnce();
  const { source, target } = onTransfer.mock.calls[0]![0];
  expect(source).toMatchObject({ data: [data[0], data[2]], groups: [groups[0], groups[2]] });
  expect(target.groups[0]).toBe(groups[1]);
  expect(target.data).toContain(data[1]);
  expect(onChangeGroups).not.toHaveBeenCalled();
  expect(liveGestureEvents()).toEqual([]);
});

it.each(["cell layout", "parent layout", "parent effect"])("does not transfer a removed row group that is dropped from a %s of the first commit", phase => {
  const { onChangeGroups, onTransfer, show, targetGroup } = createGroupTables(["x", "y"]);
  show("1");
  fire(find("group-drag-handle-a"), "pointerdown");
  hit = targetGroup("x");
  fire(window, "pointermove");
  expect(hit.getAttribute("data-comins-group-drop-valid")).toBe("true");
  let dropped = 0;
  show("2", ["b", "c"], current => { if (current === phase && dropped++ === 0) window.dispatchEvent(new MouseEvent("pointerup")); });
  expect(dropped).toBeGreaterThan(0);
  expect(onTransfer).not.toHaveBeenCalled();
  expect(onChangeGroups).not.toHaveBeenCalled();
  expect(liveGestureEvents()).toEqual([]);
});

// 그룹 표는 첫 커밋부터 새 행을 그리므로 다른 표로 보내도 새 data를 덮어쓰지 않는다.
it("transfers the current row of a grouped table from a parent layout effect of the first commit", () => {
  const { onTransfer, show, targetGroup } = createGroupTables(["x", "y"]);
  show("1");
  fire(find("row-drag-handle-a"), "pointerdown");
  hit = targetGroup("x");
  fire(window, "pointermove");
  let dropped = 0;
  const { data } = show("2", undefined, phase => { if (phase === "parent layout" && dropped++ === 0) window.dispatchEvent(new MouseEvent("pointerup")); });
  expect(onTransfer).toHaveBeenCalledOnce();
  expect(onTransfer.mock.calls[0]![0].source.data).toEqual([data[1], data[2]]);
  expect(onTransfer.mock.calls[0]![0].target.data).toContain(data[0]);
  expect(liveGestureEvents()).toEqual([]);
});

it("does not reorder the source groups when another table rejects the row group", () => {
  // 두 표에 같은 ID의 그룹 c가 있다.
  const { onChangeGroups, onTransfer, show, targetGroup } = createGroupTables(["c"], () => false);
  show("1");
  fire(find("group-drag-handle-a"), "pointerdown");
  hit = targetGroup("c");
  fire(window, "pointermove");
  expect(hit.getAttribute("data-comins-group-drop-valid")).toBe("false");
  fire(window, "pointerup");
  expect(onTransfer).not.toHaveBeenCalled();
  expect(onChangeGroups).not.toHaveBeenCalled();
  expect(liveGestureEvents()).toEqual([]);
});

// 그룹 표는 새 행을 먼저 그리고, 표의 상태는 한 단계 뒤에 새 행으로 바꾼다. 그 사이와 이후의 드롭을 본다.
describe.each([false, true])("replacing data and groups together during a drag (StrictMode: %s)", strict => {
  let inCellLayout: (() => void) | null = null;
  let inParentLayout: (() => void) | null = null;
  const onAfterDragRow = vi.fn(), onChangeData = vi.fn(), onChangeGroups = vi.fn();
  function Name({ value }: { value: string }) {
    useLayoutEffect(() => { const run = inCellLayout; inCellLayout = null; run?.(); }, [value]);
    return value;
  }
  const columns = [{ ...createColumns("1")[0]!, cell: { renderer: ({ value }: { value: unknown }) => <Name value={String(value)} /> } }];
  /** city를 그룹 ID로 쓴다. */
  const rowsOf = (version: string, ids: string[]) => createRows(version, ids).map(row => ({ ...row, city: row.id === "c" ? "g2" : "g1" }));
  function Parent({ data, groups }: { data: Row[]; groups: RowGroup[] }) {
    useLayoutEffect(() => { const run = inParentLayout; inParentLayout = null; run?.(); }, [data]);
    return <CominsTable {...{
      columns, data, getRowId, ...draggable, onAfterDragRow, onChangeData,
      rowGrouping: {
        getGroupId: (group: RowGroup) => group.id, getRowGroupId: (row: Row) => row.city, groupDraggable: true, groups,
        expandedGroupIds: ["g1", "g2"], onChangeGroups, setRowGroupId: ({ row, toGroupId }: { row: Row; toGroupId: string }) => ({ ...row, city: toGroupId }),
      },
    } as unknown as CominsTableProps<Row>} />;
  }
  function show(version: string, ids: string[], groups: string[]) {
    const data = rowsOf(version, ids), node = <Parent data={data} groups={createRowGroups(version, groups)} />;
    act(() => root.render(strict ? <StrictMode>{node}</StrictMode> : node));
    return data;
  }
  const release = vi.fn(() => { window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, button: 0 })); });

  beforeEach(() => {
    inCellLayout = inParentLayout = null;
    for (const mock of [onAfterDragRow, onChangeData, onChangeGroups, release]) mock.mockClear();
    show("1", ["a", "b", "c"], ["g1", "g2"]);
  });

  it("does not drop a removed row group from a cell layout effect of the first commit", () => {
    fire(find("group-drag-handle-g2"), "pointerdown");
    hit = find("group-row-g1");
    fire(window, "pointermove");
    expect(hit.getAttribute("data-comins-group-drop-position")).not.toBeNull();
    inCellLayout = release;
    show("2", ["a", "b"], ["g1"]);
    expect(release).toHaveBeenCalledOnce();
    expect(onChangeGroups).not.toHaveBeenCalled();
    expect(groupIds()).toEqual(["g1"]);
    expect(liveGestureEvents()).toEqual([]);
  });

  it.each([
    { source: "removed", ids: ["b", "c"], target: "cell-b-name" },
    { source: "kept", ids: ["a", "b", "c"], target: "cell-b-name" },
    { source: "kept", ids: ["a", "b", "c"], target: "group-row-g2" },
  ])("rejects a row drop on $target from a cell layout effect of the first commit when the row is $source", ({ ids, target }) => {
    fire(find("row-drag-handle-a"), "pointerdown");
    hit = find(target);
    fire(window, "pointermove");
    expect(host.querySelector("[data-comins-row-drop-valid='true']")).not.toBeNull();
    inCellLayout = release;
    show("2", ids, ["g1", "g2"]);
    expect(release).toHaveBeenCalledOnce();
    expect(onChangeData).not.toHaveBeenCalled();
    expect(onAfterDragRow).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ result: "rejected", reason: "stale-target" }));
    expect(find("cell-b-name").textContent).toBe("2-b");
    expect(liveGestureEvents()).toEqual([]);
  });

  it("continues with the current row and moves it when dropped after the table follows", () => {
    fire(find("row-drag-handle-a"), "pointerdown");
    hit = find("group-row-g2");
    fire(window, "pointermove");
    const atFirstCommit = vi.fn(() => { expect(find("cell-a-name").textContent).toBe("2-a"); expect(liveGestureEvents()).toEqual(gestureEvents); });
    inParentLayout = atFirstCommit;
    const next = show("2", ["b", "a", "c"], ["g2", "g1"]);
    expect(atFirstCommit).toHaveBeenCalledOnce();
    expect(liveGestureEvents()).toEqual(gestureEvents);
    expect(onAfterDragRow).not.toHaveBeenCalled();
    hit = find("group-row-g2");
    fire(window, "pointerup");
    expect(onAfterDragRow).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ result: "moved", reason: "drop" }));
    expect(onAfterDragRow.mock.calls[0]![0].row.data).toBe(next[1]);
    expect(onChangeData).toHaveBeenCalledOnce();
    expect(onChangeData.mock.calls[0]![0]).toEqual([next[0], next[2], { ...next[1], city: "g2" }]);
    expect(liveGestureEvents()).toEqual([]);
  });

  it("cancels once in the first commit that no longer has the dragged row", () => {
    fire(find("row-drag-handle-a"), "pointerdown");
    hit = find("cell-b-name");
    fire(window, "pointermove");
    const atFirstCommit = vi.fn(() => {
      expect(find("cell-b-name").textContent).toBe("2-b");
      expect(onAfterDragRow).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ result: "cancelled", reason: "stale-target" }));
      expect(liveGestureEvents()).toEqual([]);
    });
    inParentLayout = atFirstCommit;
    show("2", ["b", "c"], ["g2", "g1"]);
    expect(atFirstCommit).toHaveBeenCalledOnce();
    fire(window, "pointerup");
    expect(onAfterDragRow).toHaveBeenCalledOnce();
    expect(onChangeData).not.toHaveBeenCalled();
    expect(placeholder()).toBeNull();
  });
});

// 그룹 없는 표는 새 data를 받은 커밋에서도 이전 행을 그린다. 이때 놓으면 이전 행으로 새 data를 덮어쓴다.
describe.each([false, true])("dropping a row while an ungrouped table receives new data (StrictMode: %s)", strict => {
  const onAfterDragRow = vi.fn(), onChangeData = vi.fn(), onTransfer = vi.fn();
  const release = vi.fn(() => { window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, button: 0 })); });
  const coordinator = createCominsTableTransferCoordinator<Row>({ onTransfer });
  let inFirstCommit: (() => void) | null = null;
  /** 부모의 effect는 표가 새 data를 조정한 뒤, 새 행을 그리기 전에 실행된다. */
  let beforeDisplay: (() => void) | null = null;
  const sourceRef = createRef<CominsTableRef<Row>>(), targetRef = createRef<CominsTableRef<Row>>();
  type Input = { source: Row[]; target: Row[]; version?: string };
  function Parent({ source, target, version = "1" }: Input) {
    useLayoutEffect(() => { const run = inFirstCommit; inFirstCommit = null; run?.(); });
    useEffect(() => { const run = beforeDisplay; beforeDisplay = null; run?.(); });
    const columns = createColumns(version);
    return <>
      <CominsTable ref={sourceRef} columns={columns} data={source} getRowId={getRowId} {...draggable} tableTransfer={{ coordinator, scope: "drag", tableId: "source" }}
        onAfterDragRow={payload => onAfterDragRow(payload, version)} onChangeData={rows => onChangeData(rows, version)} />
      <CominsTable ref={targetRef} columns={columns} data={target} getRowId={getRowId} tableTransfer={{ coordinator, scope: "drag", tableId: "target" }} />
    </>;
  }
  const show = (input: Input) => act(() => root.render(strict ? <StrictMode><Parent {...input} /></StrictMode> : <Parent {...input} />));
  const drag = (to: string) => {
    hit = find("cell-a-name");
    fire(find("row-drag-handle-a"), "pointerdown");
    hit = find(to);
    fire(window, "pointermove");
    expect(liveGestureEvents()).toEqual(gestureEvents);
  };
  const expectEnd = (end: object) => {
    expect(onAfterDragRow).toHaveBeenCalledOnce();
    expect(onAfterDragRow.mock.calls[0]![0]).toMatchObject(end);
    expect(liveGestureEvents()).toEqual([]);
    expect(placeholder()).toBeNull();
  };
  const rejected = { result: "rejected", reason: "stale-target" }, moved = { result: "moved", reason: "drop" };
  let first: { source: Row[]; target: Row[] };

  beforeEach(() => {
    inFirstCommit = beforeDisplay = null;
    for (const mock of [onAfterDragRow, onChangeData, onTransfer, release]) mock.mockClear();
    first = { source: createRows("1"), target: createRows("1", ["x", "y"]) };
    show(first);
  });

  it.each([
    { change: "changes the rows", ids: ["a", "b", "c"] },
    { change: "adds a row", ids: ["a", "b", "c", "d"] },
    { change: "removes the dragged row", ids: ["b", "c"] },
  ])("rejects a move within the table when the new data $change", ({ ids }) => {
    drag("cell-b-name");
    inFirstCommit = release;
    const source = createRows("2", ids);
    show({ ...first, source });
    expect(release).toHaveBeenCalledOnce();
    expect(onChangeData).not.toHaveBeenCalled();
    expectEnd(rejected);
    expect(find("cell-b-name").textContent).toBe("2-b");
    if (!ids.includes("a")) return;

    // 다음 드래그는 새 data를 한 번만 옮긴다.
    onAfterDragRow.mockClear();
    drag("cell-b-name");
    fire(window, "pointerup");
    expectEnd(moved);
    expect(onChangeData).toHaveBeenCalledOnce();
    expect(onChangeData.mock.calls[0]![0]).toEqual([source[1], source[0], ...source.slice(2)]);
  });

  it.each([
    { change: "source still has the row", ids: ["a", "b", "c"], targetIds: null },
    { change: "source loses the row", ids: ["b", "c"], targetIds: null },
    { change: "target changes", ids: null, targetIds: ["x", "y", "z"] },
  ])("rejects a transfer when the updating $change", ({ ids, targetIds }) => {
    drag("cell-x-name");
    inFirstCommit = release;
    show({ source: ids ? createRows("2", ids) : first.source, target: targetIds ? createRows("2", targetIds) : first.target });
    expect(release).toHaveBeenCalledOnce();
    expect(onTransfer).not.toHaveBeenCalled();
    expect(onChangeData).not.toHaveBeenCalled();
    expectEnd(rejected);
  });

  it.each(["source", "target"])("rejects a transfer before the new rows of the %s are displayed and keeps its added row afterwards", side => {
    drag("cell-x-name");
    const next = side === "source"
      ? { ...first, source: createRows("2", ["a", "b", "c", "d"]) }
      : { ...first, target: createRows("2", ["x", "y", "z"]) };
    beforeDisplay = () => { expect(find(side === "source" ? "cell-b-name" : "cell-x-name").textContent).toMatch(/^1-/); release(); };
    show(next);
    expect(release).toHaveBeenCalledOnce();
    expect(onTransfer).not.toHaveBeenCalled();
    expectEnd(rejected);

    // 그려진 뒤에는 추가된 행을 포함해 옮긴다.
    onAfterDragRow.mockClear();
    drag("cell-x-name");
    fire(window, "pointerup");
    expectEnd(moved);
    expect(onTransfer).toHaveBeenCalledOnce();
    expect(onTransfer.mock.calls[0]![0].source.data).toEqual(next.source.slice(1));
    expect(onTransfer.mock.calls[0]![0].target.data).toEqual([next.source[0], ...next.target]);
  });

  it("moves the new rows within the table before they are displayed when the drop position is unchanged", () => {
    drag("cell-b-name");
    const source = createRows("2", ["a", "b", "d", "c"]);
    beforeDisplay = () => { expect(find("cell-b-name").textContent).toBe("1-b"); release(); };
    show({ ...first, source });
    expect(release).toHaveBeenCalledOnce();
    expectEnd(moved);
    expect(onChangeData).toHaveBeenCalledOnce();
    expect(onChangeData.mock.calls[0]![0]).toEqual([source[1], source[0], source[2], source[3]]);
  });

  it.each([
    { update: "selection", run: (ref: CominsTableRef<Row>) => ref.setSelectedRow(1) },
    { update: "sorting", run: (ref: CominsTableRef<Row>) => ref.setSortState({ columnId: "name", direction: "desc" }) },
    { update: "column layout", run: (ref: CominsTableRef<Row>) => ref.setColumnLayout({ ...ref.getColumnLayout(), order: ["city", "age", "name"] }) },
  ])("transfers a row when only the $update of both tables changes before the drop", ({ run }) => {
    drag("cell-x-name");
    act(() => { run(sourceRef.current!); run(targetRef.current!); release(); });
    expectEnd(moved);
    expect(onTransfer).toHaveBeenCalledOnce();
    expect(onTransfer.mock.calls[0]![0]).toMatchObject({ source: { data: first.source.slice(1) }, target: { data: [first.source[0], ...first.target] } });
  });

  it.each(["cell-b-name", "cell-x-name"])("moves the current rows to %s after both tables follow the new data", to => {
    drag(to);
    const source = createRows("2"), target = createRows("2", ["x", "y"]);
    show({ source, target });
    fire(window, "pointerup");
    expectEnd(moved);
    if (to === "cell-b-name") {
      expect(onChangeData).toHaveBeenCalledOnce();
      expect(onChangeData.mock.calls[0]![0]).toEqual([source[1], source[0], source[2]]);
      expect(onTransfer).not.toHaveBeenCalled();
    } else {
      expect(onTransfer).toHaveBeenCalledOnce();
      expect(onTransfer.mock.calls[0]![0]).toMatchObject({ source: { data: [source[1], source[2]] }, target: { data: [source[0], ...target] } });
      expect(onChangeData).not.toHaveBeenCalled();
    }
  });

  it.each(["cell-b-name", "cell-x-name"])("moves a row to %s when the app passes back the rows the table already has", to => {
    drag("cell-c-name");
    fire(window, "pointerup");
    expectEnd(moved);
    const next = onChangeData.mock.calls[0]![0] as Row[];
    onAfterDragRow.mockClear();
    onChangeData.mockClear();

    // 앱이 결과를 돌려주지 않은 동안에도, 늦게 돌려준 커밋에서도 다음 이동을 취소하지 않는다.
    drag(to);
    inFirstCommit = release;
    show({ ...first, source: next });
    expect(release).toHaveBeenCalledOnce();
    expectEnd(moved);
    const without = next.filter(row => row.id !== "a");
    if (to === "cell-b-name") expect(onChangeData.mock.calls.map(call => call[0].length)).toEqual([next.length]);
    else expect(onTransfer.mock.calls.map(call => call[0].source.data)).toEqual([without]);
  });

  it.each([
    { to: "cell-b-name", version: "1" }, { to: "cell-b-name", version: "2" },
    { to: "cell-x-name", version: "1" }, { to: "cell-x-name", version: "2" },
  ])("moves a row to $to during a render that keeps the same data (columns and callbacks: $version)", ({ to, version }) => {
    drag(to);
    inFirstCommit = release;
    show({ ...first, version });
    expect(release).toHaveBeenCalledOnce();
    expectEnd(moved);
    expect(onAfterDragRow.mock.calls[0]![1]).toBe(version);
    expect({ changed: onChangeData.mock.calls.length, transferred: onTransfer.mock.calls.length })
      .toEqual(to === "cell-b-name" ? { changed: 1, transferred: 0 } : { changed: 0, transferred: 1 });
  });
});
