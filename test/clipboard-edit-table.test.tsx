// @vitest-environment jsdom
import { act, createRef, startTransition, Suspense } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { CominsTable, createCominsViewportData, reduceCominsViewportData, type CominsTableRef } from "../src";
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let node: HTMLDivElement, root: ReturnType<typeof createRoot>;
afterEach(() => { act(() => root?.unmount()); node?.remove(); vi.restoreAllMocks(); });
function mount(content: React.ReactNode) { node = document.createElement("div"); document.body.append(node); root = createRoot(node); act(() => root.render(content)); }
function paste(selector: string, text: string) {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", { value: { types: ["text/plain"], getData: () => text } });
  act(() => node.querySelector(selector)!.dispatchEvent(event)); return event;
}
function copy(target: EventTarget) {
  const event = new Event("copy", { bubbles: true, cancelable: true });
  const text: string[] = [];
  Object.defineProperty(event, "clipboardData", {
    value: { setData: (_format: string, value: string) => text.push(value) },
  });
  act(() => target.dispatchEvent(event));
  return { prevented: event.defaultPrevented, text };
}
const rows = [{ id: 0, value: "c" }, { id: 1, value: "a" }, { id: 2, value: "b" }];
const columns = [{ field: "value", label: "value", sort: true }];
const id = (row: { id: number }) => row.id;
const cell = (id: number) => `[data-testid='cell-${id}-value']`;

it.each(["cancel", "unmount"])("releases Fill capture and animation frames after %s", (reason) => {
  const changed = vi.fn();
  mount(<CominsTable fillHandle data={rows} columns={columns} getRowId={id} onChangeData={changed} />);
  act(() => node.querySelector(cell(0))!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  const button = node.querySelector<HTMLButtonElement>("[data-testid='fill-handle']")!;
  const held = new Set<number>(), frames = new Map<number, FrameRequestCallback>(); let next = 0;
  Object.assign(button, { setPointerCapture: (id: number) => held.add(id), releasePointerCapture: (id: number) => held.delete(id) });
  vi.spyOn(window, "requestAnimationFrame").mockImplementation(callback => { frames.set(++next, callback); return next; });
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation(id => { frames.delete(id); });
  const down = new MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 0 });
  Object.defineProperty(down, "pointerId", { value: 7 });
  act(() => button.dispatchEvent(down));
  expect([...held]).toEqual([7]); expect(frames.size).toBeGreaterThan(0);
  act(() => { if (reason === "cancel") window.dispatchEvent(new Event("pointercancel")); else root.render(null); });
  expect([...held]).toEqual([]); expect(frames.size).toBe(0); expect(changed).not.toHaveBeenCalled();
});

it("honors application preventDefault before built-in cell copy", () => {
  const changed = vi.fn();
  mount(<CominsTable data={rows} columns={columns} getRowId={id} onChangeData={changed} onKeyDownCell={({ event }) => { if (event.key === "c") event.preventDefault(); }} />);
  for (const [row, key] of [[0, "c"], [1, "v"]] as const) act(() => node.querySelector(cell(row))!.dispatchEvent(new KeyboardEvent("keydown", { key, ctrlKey: true, bubbles: true, cancelable: true })));
  expect(changed).not.toHaveBeenCalled(); expect(node.querySelector(cell(1))!.textContent).toBe("a");
});

it("rejects Ref fill before internal state changes or application notification", () => {
  const changed = vi.fn(), error = vi.fn(), ref = createRef<CominsTableRef<typeof rows[number]>>();
  mount(<CominsTable fillHandle ref={ref} data={rows} columns={[{ ...columns[0]!, cell: { validateFill: () => false } }]}
    getRowId={id} onChangeData={changed} onClipboardError={error} />);
  act(() => node.querySelector(cell(0))!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  act(() => node.querySelector(cell(2))!.dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: true })));
  act(() => expect(ref.current!.fillSelection("down")).toBe(false));
  expect(changed).not.toHaveBeenCalled();
  expect(error).toHaveBeenCalledTimes(1);
  expect(node.querySelector(cell(1))!.textContent).toBe("a");
  expect(node.querySelector(cell(2))!.textContent).toBe("b");
});

it("leaves native editors and default clipboard behavior untouched", () => {
  const changed = vi.fn();
  mount(<CominsTable clipboard data={rows} columns={columns} getRowId={id} onChangeData={changed} />);
  expect(paste(cell(0), "new").defaultPrevented).toBe(false); expect(changed).not.toHaveBeenCalled();
  act(() => root.render(<CominsTable clipboardPaste data={rows} columns={[{ field: "value", label: "value", cell: { renderer: () => <input /> } }]} getRowId={id} onChangeData={changed} />));
  expect(paste("input", "new").defaultPrevented).toBe(false); expect(changed).not.toHaveBeenCalled();
});

it.each([false, true])("keeps native copy with the nested table when its clipboard is %s", (innerClipboard) => {
  const inner = <CominsTable clipboard={innerClipboard} data={[{ id: 3, value: "inner row" }]}
    columns={columns} getRowId={id} />;
  mount(<CominsTable clipboard data={[{ id: 0, value: "outer row" }]} getRowId={id}
    columns={[columns[0]!, { id: "nested", field: "value", label: "Nested", cell: { renderer: () => inner } }]} />);
  const outer = node.querySelector<HTMLElement>(cell(0))!;
  const nested = node.querySelector<HTMLElement>(cell(3))!;
  expect(outer).not.toBeNull();
  expect(nested).not.toBeNull();
  act(() => outer.click());
  // Each table can have a selected row while focus is on the inner cell.
  act(() => nested.click());
  nested.focus();
  expect(copy(nested)).toEqual(innerClipboard
    ? { prevented: true, text: ["inner row"] }
    : { prevented: false, text: [] });
  expect(copy(outer)).toEqual({ prevented: true, text: ["outer row\touter row"] });
});

it("preserves native document and editor copy with an active table selection", () => {
  mount(<CominsTable clipboard data={rows} getRowId={id} columns={[columns[0]!, {
    id: "editor", field: "value", label: "Editor", cell: { renderer: () => <input defaultValue="editor text" /> },
  }]} />);
  const selected = node.querySelector<HTMLElement>(cell(0))!;
  act(() => selected.click());
  expect(copy(node.querySelector("input")!)).toEqual({ prevented: false, text: [] });
  expect(copy(document)).toEqual({ prevented: false, text: [] });
  selected.addEventListener("copy", event => event.preventDefault(), { once: true });
  expect(copy(selected)).toEqual({ prevented: true, text: [] });
});

it("leaves copy from a portal outside the table to the browser", () => {
  const portal = document.body.appendChild(document.createElement("div"));
  try {
    mount(<CominsTable clipboard data={rows} getRowId={id} columns={[columns[0]!, {
      id: "portal", field: "value", label: "Portal", cell: { renderer: ({ row }) => row.id === 0
        ? createPortal(<span>outside table</span>, portal) : null },
    }]} />);
    act(() => node.querySelector<HTMLElement>(cell(0))!.click());
    expect(copy(portal.querySelector("span")!)).toEqual({ prevented: false, text: [] });
  } finally {
    portal.remove();
  }
});

it("copies the table selection in an iframe while leaving its editor copy native", () => {
  const frame = document.body.appendChild(document.createElement("iframe"));
  const body = frame.contentDocument!.body;
  try {
    mount(createPortal(<CominsTable clipboard data={rows} getRowId={id} columns={[columns[0]!, {
      id: "editor", field: "value", label: "Editor", cell: { renderer: () => <input defaultValue="editor text" /> },
    }]} />, body));
    const selected = body.querySelector<HTMLElement>(cell(0))!;
    act(() => selected.click());
    expect(copy(selected)).toEqual({ prevented: true, text: ["c\tc"] });
    expect(copy(body.querySelector("input")!)).toEqual({ prevented: false, text: [] });
  } finally {
    frame.remove();
  }
});

it("uses sorted visible order and disabled Row guards in one callback", () => {
  const changed = vi.fn(), ref = createRef<CominsTableRef<typeof rows[number]>>();
  mount(<CominsTable clipboardPaste data={rows} ref={ref} columns={columns} getRowId={id} rowProps={{ disabled: row => row.id === 2 }} onChangeData={changed} />);
  act(() => ref.current!.setSortState({ columnId: "value", direction: "asc" }));
  expect(paste(cell(1), "first\nblocked\nthird").defaultPrevented).toBe(true);
  expect(changed).toHaveBeenCalledTimes(1);
  expect(changed.mock.calls[0]![0].map((row: typeof rows[number]) => row.value)).toEqual(["third", "first", "b"]);
});

it("evaluates index-based disabled Row guards by sorted and filtered visible index during paste", () => {
  // Data index 1 is "a", unfiltered sorted index 1 is "ab", and filtered sorted index 1 is "b".
  const data = [{ id: 0, value: "ab" }, { id: 1, value: "a" }, { id: 2, value: "c" }, { id: 3, value: "b" }];
  const disabled = vi.fn((_row: typeof data[number], index: number) => index === 1);
  // Only guard calls made before the batch commits; the later body render re-sorts the pasted values.
  let guardCalls: (typeof disabled.mock.calls)[number][] = [];
  const changed = vi.fn((_rows: typeof data) => { guardCalls = disabled.mock.calls.slice(); }), ref = createRef<CominsTableRef<typeof data[number]>>();
  mount(<CominsTable clipboardPaste data={data} ref={ref} columns={[{ ...columns[0]!, filter: { kind: "text" as const } }]} getRowId={id}
    columnFiltering={{ model: [{ columnId: "value", operator: "notEquals", value: "ab" }] }} rowProps={{ disabled }} onChangeData={changed} />);
  act(() => ref.current!.setSortState({ columnId: "value", direction: "asc" }));
  disabled.mockClear();
  expect(paste(cell(1), "first\nblocked\nthird").defaultPrevented).toBe(true);
  const indexesById = new Map<number, Set<number>>();
  for (const [row, index] of guardCalls) indexesById.set(row.id, (indexesById.get(row.id) ?? new Set()).add(index));
  expect(indexesById).toEqual(new Map([[1, new Set([0])], [3, new Set([1])], [2, new Set([2])]]));
  expect(changed).toHaveBeenCalledTimes(1);
  expect(changed.mock.calls[0]![0].map((row: typeof data[number]) => row.value)).toEqual(["ab", "first", "third", "b"]);
});

it("does not intercept Ctrl+V for its old internal buffer when OS paste is enabled", () => {
  const changed = vi.fn();
  mount(<CominsTable clipboardPaste data={rows} columns={columns} getRowId={id} onChangeData={changed} />);
  for (const key of ["c", "v"]) {
    const event = new KeyboardEvent("keydown", { key, ctrlKey: true, bubbles: true, cancelable: true });
    act(() => node.querySelector(cell(0))!.dispatchEvent(event));
    if (key === "v") expect(event.defaultPrevented).toBe(false);
  }
  paste(cell(1), "external");
  expect(changed.mock.calls[0]![0][1].value).toBe("external"); expect(changed).toHaveBeenCalledTimes(1);
});

it("provides click/Ref fill with a single batch and refuses read-only tables", () => {
  const changed = vi.fn(), ref = createRef<CominsTableRef<typeof rows[number]>>();
  mount(<CominsTable fillHandle ref={ref} data={rows} columns={columns} getRowId={id} onChangeData={changed} />);
  act(() => node.querySelector(cell(0))!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  act(() => node.querySelector(cell(2))!.dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: true })));
  expect(node.querySelector("[data-testid='fill-handle']")).not.toBeNull();
  act(() => expect(ref.current!.fillSelection("down")).toBe(true));
  expect(changed).toHaveBeenCalledTimes(1); expect(changed.mock.calls[0]![0].map((row: typeof rows[number]) => row.value)).toEqual(["c", "c", "c"]);
  act(() => root.render(<CominsTable fillHandle clipboardPaste ref={ref} data={rows} columns={columns} getRowId={id} />));
  expect(node.querySelector("[data-testid='fill-handle']")).toBeNull(); expect(ref.current!.fillSelection("down")).toBe(false);
  expect(paste(cell(0), "no").defaultPrevented).toBe(false);
});

it("rejects Viewport holes atomically and passes absolute parser indexes", () => {
  let data = createCominsViewportData<typeof rows[number]>({ revision: "a", rowCount: 20, blockSize: 2 });
  for (const startIndex of [0, 10]) {
    const request = { startIndex, endIndex: startIndex + 2, requestId: String(startIndex), revision: "a", signal: new AbortController().signal, retainRange: { startIndex: 0, endIndex: 20 } };
    data = reduceCominsViewportData(data, { type: "request", request });
    data = reduceCominsViewportData(data, { type: "success", request, rows: [0, 1].map(offset => ({ id: startIndex + offset, value: "old" })) });
  }
  const changed = vi.fn(), error = vi.fn(), parse = vi.fn(({ text, row }: { text: string; row: { dataIndex: number } }) => `${row.dataIndex}:${text}`);
  mount(<CominsTable clipboardPaste data={data} buffer-size={100} columns={[{ ...columns[0]!, cell: { parseClipboard: parse } }]} getRowId={id} viewportDatasource={{ revision: "a" }} onViewportRequest={() => {}} onChangeData={changed} onClipboardError={error} />);
  paste(cell(1), "a\nb");
  expect(changed).not.toHaveBeenCalled(); expect(parse).not.toHaveBeenCalled(); expect(error).toHaveBeenCalledTimes(1);
  paste(cell(10), "x\ny");
  expect(changed).toHaveBeenCalledTimes(1);
  expect(changed.mock.calls[0]![0].changes).toEqual([{ index: 10, row: { id: 10, value: "10:x" } }, { index: 11, row: { id: 11, value: "11:y" } }]);
});

it("Ref fill uses the latest loading state and Row protection even with unchanged data", () => {
  const changed = vi.fn(), ref = createRef<CominsTableRef<typeof rows[number]>>();
  const render = (loading: boolean, disabled: boolean) => <CominsTable fillHandle ref={ref} data={rows} columns={columns} getRowId={id}
    loading={loading} rowProps={{ disabled }} onChangeData={changed} />;
  mount(render(false, false));
  act(() => node.querySelector(cell(0))!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  act(() => node.querySelector(cell(2))!.dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: true })));
  act(() => root.render(render(true, false)));
  act(() => expect(ref.current!.fillSelection("down")).toBe(false));
  expect(changed).not.toHaveBeenCalled();
  act(() => root.render(render(false, true)));
  act(() => expect(ref.current!.fillSelection("down")).toBe(false));
  expect(changed).not.toHaveBeenCalled();
  act(() => root.render(render(false, false)));
  act(() => expect(ref.current!.fillSelection("down")).toBe(true));
  expect(changed).toHaveBeenCalledTimes(1);
});

it("Fill validation receives absolute Viewport indexes and preserves typed patches", async () => {
  let data = createCominsViewportData<typeof rows[number]>({ revision: "fill", rowCount: 20, blockSize: 2 });
  const request = { startIndex: 10, endIndex: 12, requestId: "fill", revision: "fill", signal: new AbortController().signal, retainRange: { startIndex: 10, endIndex: 12 } };
  data = reduceCominsViewportData(data, { type: "request", request });
  data = reduceCominsViewportData(data, { type: "success", request, rows: [{ id: 10, value: "source" }, { id: 11, value: "destination" }] });
  const changed = vi.fn(), ref = createRef<CominsTableRef<typeof rows[number]>>();
  const checked: unknown[] = [];
  mount(<CominsTable fillHandle ref={ref} data={data} buffer-size={100} columns={[{ ...columns[0]!, cell: {
    validateFill: ({ row, value }) => { checked.push([row.id, row.dataIndex, row.index, row.data.value, value]); },
  } }]} getRowId={id} viewportDatasource={{ revision: "fill" }} onViewportRequest={() => {}} onChangeData={changed} />);
  await act(async () => {});
  changed.mockClear();
  act(() => node.querySelector(cell(10))!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
  act(() => node.querySelector(cell(11))!.dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: true })));
  await act(async () => { expect(ref.current!.fillSelection("down")).toBe(true); });
  expect(checked).toEqual([[11, 11, 11, "destination", "source"]]);
  expect(changed.mock.calls[0]![0].changes).toEqual([{ index: 11, row: { id: 11, value: "source" } }]);
});

async function withClipboard(writeText: ((text: string) => Promise<void>) | undefined, run: () => Promise<void>) {
  const descriptor = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: writeText ? { writeText } : undefined });
  try { await run(); }
  finally { if (descriptor) Object.defineProperty(navigator, "clipboard", descriptor); else Reflect.deleteProperty(navigator, "clipboard"); }
}

it("keeps copySelection pending and returns the originally prepared text after unmount", async () => {
  let finish!: () => void;
  const write = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
  await withClipboard(write, async () => {
    const ref = createRef<CominsTableRef<typeof rows[number]>>();
    mount(<CominsTable ref={ref} data={rows} columns={columns} getRowId={id} />);
    expect(await ref.current!.copySelection()).toBeNull();
    expect(write).not.toHaveBeenCalled();
    act(() => ref.current!.setSelectedRow(0));
    const result = ref.current!.copySelection("rows");
    let settled = false;
    void result.then(() => { settled = true; });
    await Promise.resolve();
    expect(settled).toBe(false);
    expect(write).toHaveBeenCalledExactlyOnceWith("c");
    act(() => ref.current!.setSelectedRow(1));
    act(() => root.render(null));
    finish();
    await expect(result).resolves.toBe("c");
  });
});

it.each(["missing", "throw", "reject"])("preserves copySelection Promise rejection for %s clipboard writes", async mode => {
  const failure = new Error("Clipboard denied");
  const write = mode === "missing" ? undefined : () => { if (mode === "throw") throw failure; return Promise.reject(failure); };
  await withClipboard(write, async () => {
    const ref = createRef<CominsTableRef<typeof rows[number]>>();
    mount(<CominsTable ref={ref} data={rows} columns={columns} getRowId={id} />);
    act(() => ref.current!.setSelectedRow(0));
    let result!: Promise<string | null>;
    expect(() => { result = ref.current!.copySelection("rows"); }).not.toThrow();
    await expect(result).rejects.toThrow(mode === "missing" ? "Clipboard writing is unavailable." : failure.message);
  });
});

it("rejects copy preparation errors through the Promise without writing", async () => {
  const failure = new Error("Copy guard failed"), write = vi.fn(async () => {});
  await withClipboard(write, async () => {
    const ref = createRef<CominsTableRef<typeof rows[number]>>();
    mount(<CominsTable ref={ref} data={rows} columns={[{ ...columns[0]!, cell: { props: { copyable: () => { throw failure; } } } }]} getRowId={id} />);
    act(() => ref.current!.setSelectedRow(0));
    let result!: Promise<string | null>;
    expect(() => { result = ref.current!.copySelection("rows"); }).not.toThrow();
    await expect(result).rejects.toBe(failure);
    expect(write).not.toHaveBeenCalled();
  });
});

it("copies and pastes internal clipboard ranges in sorted display order", () => {
  const data = [
    { id: 0, order: 1, value: "A" }, { id: 1, order: 4, value: "B" },
    { id: 2, order: 2, value: "C" }, { id: 3, order: 3, value: "D" },
    { id: 4, order: 5, value: "E" },
  ];
  const ref = createRef<CominsTableRef<(typeof data)[number]>>();
  const changed = vi.fn<(value: typeof data) => void>();
  mount(<CominsTable ref={ref} data={data} getRowId={id}
    columns={[{ field: "order", sort: true }, { field: "value" }]} onChangeData={changed} />);
  act(() => ref.current!.setSortModel([{ columnId: "order", direction: "asc" }]));
  const click = (index: number, shiftKey = false) => act(() =>
    node.querySelector(cell(index))!.dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey })));
  const press = (index: number, key: string) => act(() =>
    node.querySelector(cell(index))!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, ctrlKey: true })));
  click(0);
  click(2, true);
  press(0, "c");
  click(3);
  press(3, "v");
  expect(changed).toHaveBeenCalledTimes(1);
  expect(changed.mock.calls[0]![0].map(row => row.value)).toEqual(["A", "C", "C", "A", "E"]);
});

it("keeps the committed public fill operation during a suspended Table transition", async () => {
  const columns: CominsTableColumn<{ id: string; value: string }>[] = [{ field: "value", label: "Value" }];
  const rows = [{ id: "a", value: "A" }, { id: "b", value: "B" }];
  const ref = createRef<CominsTableRef<(typeof rows)[number]>>();
  const change = vi.fn();
  const suspended = new Promise<void>(() => {});
  let reachedBlocker = false;
  function Blocker({ waiting }: { waiting: boolean }) {
    if (waiting) { reachedBlocker = true; throw suspended; }
    return null;
  }
  function view(waiting: boolean) {
    return <Suspense fallback={<span>pending</span>}>
      <CominsTable columns={columns} data={rows} getRowId={row => row.id} ref={ref} cellSelection fillHandle={!waiting} onChangeData={change} />
      <Blocker waiting={waiting} />
    </Suspense>;
  }
  mount(view(false));
  const mounted = node;
  act(() => mounted.querySelector<HTMLElement>("[data-testid='cell-a-value']")!.click());
  act(() => mounted.querySelector<HTMLElement>("[data-testid='cell-b-value']")!.dispatchEvent(new MouseEvent("click", { bubbles: true, shiftKey: true })));
  expect(ref.current?.getSelection().range?.focus.rowId).toBe("b");
  expect(mounted.querySelector("[data-testid='fill-handle']")).not.toBeNull();
  await act(async () => { startTransition(() => root.render(view(true))); });
  expect(reachedBlocker).toBe(true);
  expect(mounted.querySelector("[data-testid='fill-handle']")).not.toBeNull();
  act(() => expect(ref.current?.fillSelection("down")).toBe(true));
  expect(change).toHaveBeenCalledOnce();
});
