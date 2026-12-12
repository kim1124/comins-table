// @vitest-environment jsdom

import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { CominsTable, type CominsTableColumn } from "../src";

type Row = { id: string; name: string; age: number };
const rows = [{ id: "a", name: "Alpha", age: 18 }];
const getRowId = (row: Row) => row.id;

it("releases previous Table props while the first observed move handle callbacks stay reachable", () => {
  const fixture = resolve(dirname(fileURLToPath(import.meta.url)), "fixtures/column-move-handle-lifetime.mjs");
  execFileSync(process.execPath, ["--expose-gc", fixture], {
    env: { ...process.env, NODE_ENV: "production" },
    timeout: 10_000,
  });
}, 15_000);

function mount() {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  return {
    root,
    find: (id: string) => host.querySelector<HTMLElement>(`[data-testid="${id}"]`)!,
    close() {
      act(() => root.unmount());
      host.remove();
      vi.unstubAllGlobals();
    },
  };
}

function pointer(type: string, target: EventTarget, pointerId?: number) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: 10, clientY: 10 });
  if (pointerId !== undefined) {
    Object.assign(event, { pointerId, pointerType: "touch", isPrimary: pointerId === 1 });
  }
  act(() => target.dispatchEvent(event));
  return event;
}

it("moves the latest committed column from the SDK SVG without mistaking a header slot for the handle", () => {
  const { root, find, close } = mount();
  const firstLayout = vi.fn();
  const latestLayout = vi.fn();
  const outerPointerDown = vi.fn();
  const headerClick = vi.fn();
  const onChangeSort = vi.fn();
  const originalHitTest = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
  const columns: CominsTableColumn<Row>[] = [
    { field: "name", label: "Name" },
    { field: "age", label: "Age", sort: true, header: {
      props: { onClick: headerClick },
      components: [{
        type: "button", direction: "left",
        props: { children: <svg data-testid="slot-svg" data-comins-column-move-handle="true"><path /></svg> },
      }],
    } },
  ];
  const updated: CominsTableColumn<Row>[] = [
    { field: "name", label: "Updated" },
    { field: "age", label: "Age", sort: true, header: {
      props: { onClick: headerClick },
      renderer: () => <svg data-testid="custom-svg" data-comins-column-move-handle="true"><path /></svg>,
    } },
  ];
  const render = (initial: boolean) => act(() => root.render(
    <div onPointerDown={outerPointerDown}>
      <CominsTable columns={initial ? columns : updated}
        data={rows} getRowId={getRowId} onChangeColumnLayout={initial ? firstLayout : latestLayout}
        onChangeSort={onChangeSort} />
    </div>,
  ));

  try {
    render(true);
    const header = find("header-age");
    const handle = find("column-move-handle-age");
    const fakeIcon = find("slot-svg").querySelector("path")!;
    expect(pointer("pointerdown", fakeIcon).defaultPrevented).toBe(false);
    expect(header.dataset.columnPlaceholder).toBeUndefined();
    expect(outerPointerDown).not.toHaveBeenCalled();

    render(false);
    expect(find("column-move-handle-age")).toBe(handle);
    expect(find("header-age")).toBe(header);
    expect(pointer("pointerdown", find("custom-svg").querySelector("path")!).defaultPrevented).toBe(false);
    expect(header.dataset.columnPlaceholder).toBeUndefined();
    expect(outerPointerDown).toHaveBeenCalledTimes(1);
    pointer("pointercancel", window);

    const keyDown = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Enter" });
    act(() => header.dispatchEvent(keyDown));
    expect(keyDown.defaultPrevented).toBe(true);
    expect(onChangeSort).toHaveBeenCalledTimes(1);
    expect(header.getAttribute("aria-sort")).toBe("ascending");

    const sdkIcon = handle.querySelector("svg")!;
    act(() => sdkIcon.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    expect(headerClick).not.toHaveBeenCalled();
    expect(onChangeSort).toHaveBeenCalledTimes(1);

    Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => find("header-name") });
    expect(pointer("pointerdown", sdkIcon).defaultPrevented).toBe(true);
    expect(header.dataset.columnPlaceholder).toBe("true");
    expect(outerPointerDown).toHaveBeenCalledTimes(1);
    pointer("pointermove", window);
    expect(find("header-name").dataset.columnDropValid).toBe("true");
    pointer("pointerup", window);

    expect(header.dataset.columnPlaceholder).toBeUndefined();
    expect(firstLayout).not.toHaveBeenCalled();
    expect(latestLayout).toHaveBeenCalledTimes(1);
    expect(header.parentElement?.firstElementChild).toBe(header);
    expect(onChangeSort).toHaveBeenCalledTimes(1);
  } finally {
    if (originalHitTest) Object.defineProperty(document, "elementFromPoint", originalHitTest);
    else Reflect.deleteProperty(document, "elementFromPoint");
    close();
  }
});

it("does not start an outer column drag from an inner column or its unchanged group handle", () => {
  const { root, find, close } = mount();
  const nested = () => <CominsTable
    columns={[{ id: "inner", field: "name", label: "Inner" }]} data={rows} getRowId={getRowId}
    columnGroups={[{ children: ["inner"], id: "inner-group", label: "Inner group" }]} />;
  try {
    act(() => root.render(<CominsTable columns={[{ id: "outer", field: "name", label: "Outer", header: { renderer: nested } }]}
      data={rows} getRowId={getRowId} />));
    for (const [handle, moved] of [
      ["column-move-handle-inner", "header-inner"],
      ["column-group-move-handle-inner-group", "header-group-inner-group"],
    ] as const) {
      expect(pointer("pointerdown", find(handle).querySelector("svg")!).defaultPrevented).toBe(true);
      expect(find(moved).dataset.columnPlaceholder).toBe("true");
      expect(find("header-outer").dataset.columnPlaceholder).toBeUndefined();
      pointer("pointercancel", window);
      expect(find(moved).dataset.columnPlaceholder).toBeUndefined();
    }
  } finally {
    close();
  }
});

it.each([
  { kind: "column", handle: "column-move-handle-age", source: "header-age", target: "header-name" },
  { kind: "group", handle: "column-group-move-handle-second", source: "header-group-second", target: "header-group-first" },
])("keeps $kind move, release, and cancellation with the starting pointer", ({ kind, handle, source, target }) => {
  const { root, find, close } = mount();
  const changed = vi.fn();
  const originalHitTest = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
  const columnGroups = kind === "group" ? [
    { id: "first", label: "First", children: ["name"] },
    { id: "second", label: "Second", children: ["age"] },
  ] : undefined;

  try {
    act(() => root.render(<CominsTable data={rows} getRowId={getRowId} columnGroups={columnGroups}
      columns={[{ field: "name", label: "Name" }, { field: "age", label: "Age" }]}
      onChangeColumnLayout={changed} />));
    Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => find(target) });
    pointer("pointerdown", find(handle), 1);
    expect(find(source).dataset.columnPlaceholder).toBe("true");

    pointer("pointermove", window, 2);
    expect(find(target).dataset.columnDropValid).toBeUndefined();
    pointer("pointerup", window, 2);
    expect(changed).not.toHaveBeenCalled();
    expect(find(source).dataset.columnPlaceholder).toBe("true");
    pointer("pointercancel", window, 2);
    expect(find(source).dataset.columnPlaceholder).toBe("true");
    const otherHandle = kind === "group" ? "column-group-move-handle-first" : "column-move-handle-name";
    pointer("pointerdown", find(otherHandle), 2);
    expect(find(source).dataset.columnPlaceholder).toBe("true");
    expect(find(target).dataset.columnPlaceholder).toBeUndefined();

    pointer("pointermove", window, 1);
    expect(find(target).dataset.columnDropValid).toBe("true");
    pointer("pointercancel", window, 1);
    expect(find(source).dataset.columnPlaceholder).toBeUndefined();
    expect(find(target).dataset.columnDropValid).toBeUndefined();
    expect(changed).not.toHaveBeenCalled();

    pointer("pointerdown", find(handle), 1);
    pointer("pointerup", window, 1);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(find(source).parentElement?.firstElementChild).toBe(find(source));
    expect(find(source).dataset.columnPlaceholder).toBeUndefined();
  } finally {
    if (originalHitTest) Object.defineProperty(document, "elementFromPoint", originalHitTest);
    else Reflect.deleteProperty(document, "elementFromPoint");
    close();
  }
});

it("keeps sort suppression through another pointer's input after Escape", () => {
  const { root, find, close } = mount();
  const onChangeSort = vi.fn();
  vi.useFakeTimers();

  try {
    act(() => root.render(<CominsTable data={rows} getRowId={getRowId} onChangeSort={onChangeSort}
      columns={[{ field: "name", label: "Name", sort: true }, { field: "age", label: "Age" }]} />));
    const header = find("header-name");
    const handle = find("column-move-handle-name");
    pointer("pointerdown", handle, 1);
    expect(header.dataset.columnPlaceholder).toBe("true");
    const escape = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Escape" });
    act(() => window.dispatchEvent(escape));
    expect(escape.defaultPrevented).toBe(true);
    expect(header.dataset.columnPlaceholder).toBeUndefined();

    pointer("pointerdown", find("column-move-handle-age"), 2);
    expect(find("header-age").dataset.columnPlaceholder).toBeUndefined();
    pointer("pointerup", window, 2);
    pointer("pointercancel", window, 2);
    act(() => vi.runOnlyPendingTimers());
    pointer("pointerup", window, 1);
    act(() => header.click());
    expect(onChangeSort).not.toHaveBeenCalled();
    act(() => vi.runOnlyPendingTimers());
    act(() => header.click());
    expect(onChangeSort).toHaveBeenCalledTimes(1);

    pointer("pointerdown", handle, 1);
    expect(header.dataset.columnPlaceholder).toBe("true");
    act(() => window.dispatchEvent(new Event("blur")));
    expect(header.dataset.columnPlaceholder).toBeUndefined();
  } finally {
    close();
    vi.useRealTimers();
  }
});

it("keeps sort suppression when another pointer clicks the same header before the first pointer ends", () => {
  const { root, find, close } = mount();
  const onChangeSort = vi.fn();
  vi.useFakeTimers();

  try {
    act(() => root.render(<CominsTable data={rows} getRowId={getRowId} onChangeSort={onChangeSort}
      columns={[{ field: "name", label: "Name", sort: true }, { field: "age", label: "Age" }]} />));
    const header = find("header-name");
    pointer("pointerdown", find("column-move-handle-name"), 1);
    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, cancelable: true, key: "Escape" })));

    pointer("pointerup", window, 2);
    act(() => header.click());
    act(() => vi.runOnlyPendingTimers());
    pointer("pointerup", window, 1);
    act(() => header.click());
    expect(onChangeSort).not.toHaveBeenCalled();

    act(() => vi.runOnlyPendingTimers());
    act(() => header.click());
    expect(onChangeSort).toHaveBeenCalledTimes(1);
  } finally {
    close();
    vi.useRealTimers();
  }
});

it("ends the column drag when the layout callback throws", () => {
  const { root, find, close } = mount();
  const error = new Error("consumer layout failure");
  const reported = vi.fn((event: ErrorEvent) => event.preventDefault());
  const onChangeColumnLayout = vi.fn(() => { throw error; });
  const originalHitTest = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
  const add = vi.spyOn(window, "addEventListener");
  const remove = vi.spyOn(window, "removeEventListener");
  const live = () => add.mock.calls.filter(([type]) => type === "pointermove").length
    - remove.mock.calls.filter(([type]) => type === "pointermove").length;

  try {
    act(() => root.render(<CominsTable data={rows} getRowId={getRowId} onChangeColumnLayout={onChangeColumnLayout}
      columns={[{ field: "name", label: "Name" }, { field: "age", label: "Age" }]} />));
    Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => find("header-name") });
    window.addEventListener("error", reported);
    const idle = live();
    pointer("pointerdown", find("column-move-handle-age"), 1);
    expect(live()).toBe(idle + 1);
    pointer("pointermove", window, 1);
    pointer("pointerup", window, 1);

    expect(onChangeColumnLayout).toHaveBeenCalledTimes(1);
    expect(reported.mock.calls[0]?.[0].error).toBe(error);
    expect(live()).toBe(idle);
    expect(find("header-age").dataset.columnPlaceholder).toBeUndefined();
  } finally {
    window.removeEventListener("error", reported);
    add.mockRestore();
    remove.mockRestore();
    if (originalHitTest) Object.defineProperty(document, "elementFromPoint", originalHitTest);
    else Reflect.deleteProperty(document, "elementFromPoint");
    close();
  }
});
