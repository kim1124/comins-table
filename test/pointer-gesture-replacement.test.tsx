// @vitest-environment jsdom
import { act, Activity, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CominsTable, type CominsTableProps } from "../src";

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

it("keeps resolving a column-group target from the columns visible when the move started", () => {
  const onChangeColumnLayout = vi.fn();
  render({ columnGroups: createGroups(), onChangeColumnLayout });
  fire(find("column-move-handle-city"), "pointerdown");
  hit = find("header-group-profile");
  fire(window, "pointermove");
  expect(find("header-group-profile").dataset.columnDropValid).toBe("true");

  // 그룹 맨 앞에 새 열이 생겨도 시작할 때 첫 열이던 name을 기준으로 계산한다.
  render({
    columns: [{ id: "extra", field: "city", label: "Extra", width: 100 }, ...createColumns("2")],
    columnGroups: [{ id: "profile", label: "Profile", children: ["extra", "name", "age"] }],
    onChangeColumnLayout,
  });
  expect(find("header-extra")).not.toBeNull();
  onChangeColumnLayout.mockClear();
  hit = find("header-group-profile");
  fire(window, "pointermove");
  expect(find("header-group-profile").dataset.columnDropValid).toBe("false");
  fire(window, "pointerup");
  expect(onChangeColumnLayout).not.toHaveBeenCalled();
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
