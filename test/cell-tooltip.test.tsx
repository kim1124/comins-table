// @vitest-environment jsdom
import { act, Activity, Profiler, StrictMode, useState, type ReactElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CominsTable, type CominsTableColumn } from "../src";
import { CominsCellTooltip } from "../src/react/cell-tooltip";
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
type Row = { id: string; name: string };
const rows = [{ id: "a", name: "Alpha" }];
let root: ReturnType<typeof createRoot> | undefined;
let container: HTMLDivElement;
function mount(element: ReactElement) {
  container = document.createElement("div"); document.body.append(container);
  root = createRoot(container); act(() => root!.render(element)); return container;
}
beforeEach(() => vi.useFakeTimers());
function focus(element: HTMLElement) { act(() => { element.focus(); vi.advanceTimersByTime(50); }); }
afterEach(() => { act(() => root?.unmount()); container?.remove(); root = undefined; vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });
function table(tooltip: NonNullable<CominsTableColumn<Row>["cell"]>["tooltip"], name = "Alpha") {
  return <CominsTable columns={[{ field: "name", label: "Name", cell: { tooltip } }]} data={[{ id: "a", name }]} getRowId={row => row.id} />;
}
describe("custom cell tooltip", () => {
  it("positions the portal within the opening React commit", () => {
    const onRender = vi.fn();
    const anchor = document.body.appendChild(document.createElement("button"));
    try {
      mount(
        <Profiler id="tooltip" onRender={onRender}>
          <CominsCellTooltip controller={{
            active: { anchor, key: "item", ready: true },
            id: "item-tooltip",
            enter: vi.fn(),
            leave: vi.fn(),
          }} content="Details" />
        </Profiler>,
      );

      const tooltip = document.querySelector<HTMLElement>('[role="tooltip"]')!;
      expect(tooltip.style.left).toBe("8px");
      expect(tooltip.style.top).toBe("6px");
      expect(onRender).toHaveBeenCalledTimes(1);
    } finally {
      anchor.remove();
    }
  });
  it.each([false, true])("opens a tooltip for a child input's initial autoFocus (strict=%s)", strict => {
    const content = <CominsTable columns={[{ field: "name", label: "Name", cell: {
      format: () => <input autoFocus defaultValue="Alpha" />,
      tooltip: { render: () => "Initial focus tooltip" },
    } }]} data={rows} getRowId={row => row.id} />;
    const view = mount(strict ? <StrictMode>{content}</StrictMode> : content);
    expect(document.activeElement).toBe(view.querySelector('[data-testid="cell-a-name"] input'));
    act(() => vi.advanceTimersByTime(50));
    expect(document.querySelector('[role="tooltip"]')?.textContent).toBe("Initial focus tooltip");
  });
  it.each([false, true])("clears a previous hover on Activity resume (strict=%s)", strict => {
    const content = table({ render: () => "Activity tooltip" });
    const activity = (mode: "visible" | "hidden") => {
      const tree = <Activity mode={mode}>{content}</Activity>;
      return strict ? <StrictMode>{tree}</StrictMode> : tree;
    };
    const view = mount(activity("visible"));
    const cell = view.querySelector<HTMLElement>('[data-testid="cell-a-name"]')!;
    act(() => cell.dispatchEvent(new MouseEvent("pointerover", { bubbles: true })));
    expect(document.querySelector('[role="tooltip"]')?.textContent).toBe("Activity tooltip");
    expect(cell.hasAttribute("aria-describedby")).toBe(true);

    act(() => root!.render(activity("hidden")));
    act(() => root!.render(activity("visible")));
    expect(view.querySelector('[data-testid="cell-a-name"]')).toBe(cell);
    expect(cell.contains(document.activeElement)).toBe(false);
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
    expect(cell.hasAttribute("aria-describedby")).toBe(false);
    act(() => cell.dispatchEvent(new MouseEvent("pointerover", { bubbles: true })));
    expect(document.querySelector('[role="tooltip"]')?.textContent).toBe("Activity tooltip");
  });
  it("restores tooltip ownership after StrictMode effect replay", () => {
    const view = mount(<StrictMode>{table({ render: () => "Strict tooltip" })}</StrictMode>);
    const cell = view.querySelector<HTMLElement>('[data-testid="cell-a-name"]')!;
    focus(cell);
    expect(document.querySelector('[role="tooltip"]')?.textContent).toBe("Strict tooltip");
    expect(cell.getAttribute("aria-describedby")).toContain("comins-cell-tooltip-");
    act(() => root!.unmount()); root = undefined;
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
    expect(cell.hasAttribute("aria-describedby")).toBe(false);
  });
  it("keeps simultaneous table tooltip IDs and cleanup independent", () => {
    const view = mount(<div>{table({ render: () => "First" })}{table({ render: () => "Second" })}</div>);
    const cells = view.querySelectorAll<HTMLElement>('[data-testid="cell-a-name"]');
    act(() => {
      cells[0]!.dispatchEvent(new MouseEvent("pointerover", { bubbles: true }));
      cells[1]!.dispatchEvent(new MouseEvent("pointerover", { bubbles: true }));
    });
    const tooltips = [...document.querySelectorAll<HTMLElement>('[role="tooltip"]')];
    expect(tooltips.map(tooltip => tooltip.textContent)).toEqual(["First", "Second"]);
    expect(new Set(tooltips.map(tooltip => tooltip.id)).size).toBe(2);
    act(() => root!.render(<div>{table({ render: () => "First" })}</div>));
    expect(document.querySelectorAll('[role="tooltip"]')).toHaveLength(1);
  });
  it("portals to the owning cell's document and removes its relationship on unmount", () => {
    container = document.createElement("div"); document.body.append(container);
    const iframe = document.createElement("iframe"); container.append(iframe);
    const doc = iframe.contentDocument!;
    const target = doc.createElement("div"); doc.body.append(target);
    root = createRoot(target); act(() => root!.render(table({ render: () => "Frame tooltip" })));
    const cell = doc.querySelector<HTMLElement>('[data-testid="cell-a-name"]')!;
    focus(cell);
    expect(doc.querySelector('[role="tooltip"]')?.textContent).toBe("Frame tooltip");
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
    act(() => root!.unmount()); root = undefined;
    expect(doc.querySelector('[role="tooltip"]')).toBeNull();
    expect(cell.hasAttribute("aria-describedby")).toBe(false);
  });
  it("allows the first focus after removing and restoring the same row ID", () => {
    const tooltip = { render: () => "Restored tooltip" };
    const view = mount(table(tooltip));
    focus(view.querySelector<HTMLElement>('[data-testid="cell-a-name"]')!);
    expect(document.querySelector('[role="tooltip"]')?.textContent).toBe("Restored tooltip");
    act(() => root!.render(<CominsTable columns={[{ field: "name", label: "Name", cell: { tooltip } }]} data={[]} getRowId={row => (row as Row).id} />));
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
    act(() => root!.render(table(tooltip)));
    focus(view.querySelector<HTMLElement>('[data-testid="cell-a-name"]')!);
    expect(document.querySelector('[role="tooltip"]')?.textContent).toBe("Restored tooltip");
  });
  it.each([
    ["focus", "row"], ["hover", "row"], ["focus", "column"], ["hover", "column"],
  ] as const)("opens on first %s after Escape and replacement of the %s with the same ID", (input, replacement) => {
    const idColumn: CominsTableColumn<Row> = { field: "id", label: "ID" };
    const nameColumn: CominsTableColumn<Row> = { field: "name", label: "Name", cell: {
      tooltip: { render: ({ value }) => String(value) },
    } };
    const content = (show = true) => <CominsTable
      columns={!show && replacement === "column" ? [idColumn] : [idColumn, nameColumn]}
      data={!show && replacement === "row" ? [] : rows}
      getRowId={row => row.id}
    />;
    const enter = (cell: HTMLElement) => {
      if (input === "focus") focus(cell);
      else act(() => cell.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" })));
    };
    const tooltip = () => document.querySelector('[role="tooltip"]');
    const view = mount(content());
    const cell = () => view.querySelector<HTMLElement>('[data-testid="cell-a-name"]');
    const original = cell()!;
    enter(original);
    expect(tooltip()?.textContent).toBe("Alpha");
    act(() => document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(tooltip()).toBeNull();

    act(() => root!.render(content(false)));
    expect(original.isConnected).toBe(false);
    act(() => root!.render(content()));
    const restored = cell()!;
    expect(restored).not.toBe(original);
    expect(restored.dataset.cominsTooltipKey).toBe(original.dataset.cominsTooltipKey);
    enter(restored);
    expect(tooltip()?.textContent).toBe("Alpha");
    expect(restored.getAttribute("aria-describedby")).toBe(tooltip()?.id);
  });
  it("keeps Escape dismissal scoped to the logical cell in a reused virtual slot", () => {
    const columns: CominsTableColumn<Row>[] = [{ field: "name", label: "Name", cell: {
      tooltip: { render: ({ value }) => String(value) },
    } }];
    const content = (row: Row) => <CominsTable columns={columns} data={[row]} getRowId={item => item.id} virtualized />;
    const view = mount(content(rows[0]!));
    const slot = view.querySelector<HTMLElement>('[data-testid="cell-a-name"]')!;
    const hover = () => act(() => slot.dispatchEvent(
      new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }),
    ));
    const tooltip = () => document.querySelector('[role="tooltip"]');

    hover();
    expect(tooltip()?.textContent).toBe("Alpha");
    act(() => slot.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    hover();
    expect(tooltip()).toBeNull();

    act(() => root!.render(content({ id: "b", name: "Beta" })));
    expect(view.querySelector('[data-testid="cell-b-name"]')).toBe(slot);
    hover();
    expect(tooltip()?.textContent).toBe("Beta");
  });
  it.each([true, false])("clears Escape dismissal when a logical cell leaves its replacement slot (WeakRef=%s)", hasWeakRef => {
    if (!hasWeakRef) vi.stubGlobal("WeakRef", undefined);
    const columns: CominsTableColumn<Row>[] = [{ field: "name", label: "Name", cell: {
      tooltip: { render: ({ value }) => String(value) },
    } }];
    const alpha = rows[0]!;
    const beta = { id: "b", name: "Beta" };
    const content = (data: Row[]) => <CominsTable columns={columns} data={data} getRowId={row => row.id} virtualized />;
    const view = mount(content([alpha, beta]));
    const cell = (row: Row) => view.querySelector<HTMLElement>(`[data-testid="cell-${row.id}-name"]`)!;
    const firstSlot = cell(alpha);
    const secondSlot = cell(beta);
    const pointer = (target: HTMLElement, type: "pointerover" | "pointerout") => act(() => {
      target.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: "mouse" }));
      vi.advanceTimersByTime(120);
    });
    const tooltip = () => document.querySelector('[role="tooltip"]');

    pointer(firstSlot, "pointerover");
    expect(tooltip()?.textContent).toBe("Alpha");
    act(() => firstSlot.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(tooltip()).toBeNull();

    act(() => root!.render(content([beta, alpha])));
    expect(cell(beta)).toBe(firstSlot);
    expect(cell(alpha)).toBe(secondSlot);
    pointer(firstSlot, "pointerout");
    act(() => root!.render(content([alpha, beta])));
    pointer(firstSlot, "pointerover");
    expect(tooltip()).toBeNull();

    act(() => root!.render(content([beta, alpha])));
    pointer(firstSlot, "pointerout");
    pointer(secondSlot, "pointerover");
    expect(tooltip()?.textContent).toBe("Alpha");
    pointer(secondSlot, "pointerout");
    expect(tooltip()).toBeNull();

    act(() => root!.render(content([alpha, beta])));
    expect(cell(alpha)).toBe(firstSlot);
    pointer(firstSlot, "pointerover");
    expect(tooltip()?.textContent).toBe("Alpha");
  });
  it("clears tooltip dismissal on blur while the tooltip configuration is absent", () => {
    const tooltip = { render: () => "Restored tooltip" };
    const view = mount(table(tooltip));
    const cell = view.querySelector<HTMLElement>('[data-testid="cell-a-name"]')!;
    focus(cell);
    expect(document.querySelector('[role="tooltip"]')?.textContent).toBe("Restored tooltip");

    act(() => cell.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
    act(() => root!.render(table(undefined)));
    expect(view.querySelector('[data-testid="cell-a-name"]')).toBe(cell);
    expect(cell.hasAttribute("data-comins-tooltip-key")).toBe(false);
    act(() => cell.blur());
    act(() => root!.render(table(tooltip)));
    focus(cell);
    expect(document.querySelector('[role="tooltip"]')?.textContent).toBe("Restored tooltip");
  });
  it.each(["pointer", "focus"] as const)("closes the previous tooltip when %s returns to an Escape-dismissed cell", movement => {
    const view = mount(<CominsTable columns={[{ field: "name", label: "Name", cell: {
      tooltip: { render: ({ value }) => String(value) },
    } }]} data={[...rows, { id: "b", name: "Beta" }]} getRowId={row => row.id} />);
    const alpha = view.querySelector<HTMLElement>('[data-testid="cell-a-name"]')!;
    const beta = view.querySelector<HTMLElement>('[data-testid="cell-b-name"]')!;
    const tooltip = () => document.querySelector('[role="tooltip"]');
    const movePointer = (from: HTMLElement | null, to: HTMLElement | null) => act(() => {
      from?.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, relatedTarget: to, pointerType: "mouse" }));
      to?.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, relatedTarget: from, pointerType: "mouse" }));
    });

    if (movement === "pointer") focus(alpha);
    else movePointer(null, alpha);
    expect(tooltip()?.textContent).toBe("Alpha");
    act(() => document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(tooltip()).toBeNull();

    if (movement === "pointer") movePointer(null, beta);
    else focus(beta);
    expect(tooltip()?.textContent).toBe("Beta");
    expect(beta.getAttribute("aria-describedby")).toBe(tooltip()?.id);

    if (movement === "pointer") movePointer(beta, alpha);
    else act(() => alpha.focus());
    act(() => vi.advanceTimersByTime(80));
    expect(tooltip()).toBeNull();
    expect(beta.hasAttribute("aria-describedby")).toBe(false);

    if (movement === "pointer") act(() => alpha.blur());
    else movePointer(alpha, null);
    if (movement === "pointer") focus(alpha);
    else movePointer(null, alpha);
    expect(tooltip()?.textContent).toBe("Alpha");
  });
  it("keeps the tooltip open when the pointer re-enters its cell within the leave grace period", () => {
    const view = mount(table({ render: () => "Details" }));
    const cell = view.querySelector<HTMLElement>('[data-testid="cell-a-name"]')!;
    act(() => cell.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" })));
    const tooltip = document.querySelector('[role="tooltip"]');
    expect(tooltip?.textContent).toBe("Details");
    act(() => cell.dispatchEvent(new PointerEvent("pointerout", { bubbles: true, pointerType: "mouse" })));
    act(() => vi.advanceTimersByTime(40));
    act(() => cell.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" })));
    act(() => vi.advanceTimersByTime(80));
    expect(document.querySelector('[role="tooltip"]')).toBe(tooltip);
    expect(cell.getAttribute("aria-describedby")).toBe(tooltip?.id);
  });
  it("repositions when informational component content changes its own size", () => {
    let height = 20;
    let grow!: () => void;
    let notify: (() => void) | undefined;
    vi.stubGlobal("ResizeObserver", class {
      constructor(private callback: () => void) {}
      observe(element: Element) { if (element.classList.contains("comins-cell-tooltip")) notify = this.callback; }
      unobserve() {} disconnect() {}
    });
    const previousHeight = window.innerHeight;
    Object.defineProperty(window, "innerHeight", { configurable: true, value: 300 });
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function(this: HTMLElement) {
      return new DOMRect(20, this.classList.contains("comins-cell-tooltip") ? 0 : 180, 80, this.classList.contains("comins-cell-tooltip") ? height : 20);
    });
    function Info() { const [expanded, setExpanded] = useState(false); grow = () => { height = 200; setExpanded(true); }; return <span>{expanded ? "Expanded information" : "Information"}</span>; }
    try {
      const view = mount(table({ render: () => <Info /> }));
      focus(view.querySelector<HTMLElement>('[data-testid="cell-a-name"]')!);
      expect(document.querySelector<HTMLElement>('[role="tooltip"]')?.style.top).toBe("206px");
      act(() => { grow(); notify?.(); });
      expect(document.querySelector<HTMLElement>('[role="tooltip"]')?.style.top).toBe("8px");
    } finally { Object.defineProperty(window, "innerHeight", { configurable: true, value: previousHeight }); }
  });
  it("handles Escape from a built-in cell control that stops key propagation", () => {
    const view = mount(<CominsTable columns={[{ field: "name", label: "Name", cell: {
      components: [{ type: "button", props: { children: "Action" } }], tooltip: { render: () => "Control tooltip" },
    } }]} data={rows} getRowId={row => row.id} />);
    const button = view.querySelector<HTMLButtonElement>('[data-testid="cell-a-name"] button')!;
    focus(button);
    expect(document.querySelector('[role="tooltip"]')?.textContent).toBe("Control tooltip");
    act(() => button.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Escape" })));
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
  });
  it("clears a tooltip when focus leaves an input that stops blur propagation", async () => {
    const view = mount(<CominsTable columns={[{ field: "name", label: "Name", cell: {
      components: [{ type: "input", props: { value: "Alpha" } }], tooltip: { render: () => "Input tooltip" },
    } }]} data={rows} getRowId={row => row.id} />);
    const cell = view.querySelector<HTMLElement>('[data-testid="cell-a-name"]')!;
    act(() => cell.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    const input = cell.querySelector<HTMLInputElement>("input")!;
    focus(input);
    expect(document.querySelector('[role="tooltip"]')?.textContent).toBe("Input tooltip");
    const outside = document.createElement("button"); view.append(outside);
    act(() => { outside.focus(); vi.advanceTimersByTime(120); });
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
    expect(cell.hasAttribute("aria-describedby")).toBe(false);
  });
  it("preserves the owning table's custom theme colors in its portal", () => {
    const view = mount(table({ render: () => "Themed" }));
    view.style.setProperty("--comins-table-foreground", "rgb(1, 2, 3)");
    const cell = view.querySelector<HTMLElement>('[data-testid="cell-a-name"]')!;
    cell.style.setProperty("--comins-table-foreground", "rgb(1, 2, 3)");
    focus(cell);
    expect(document.querySelector<HTMLElement>('[role="tooltip"]')?.style.getPropertyValue("--comins-table-foreground")).toBe("rgb(1, 2, 3)");
  });
  it("preserves native string tooltips and non-string legacy behavior", () => {
    const view = mount(table(() => "Native"));
    const cell = view.querySelector<HTMLElement>('[data-testid="cell-a-name"]')!;
    expect(cell.title).toBe("Native");
    act(() => root!.render(table(() => <b>Legacy ignored</b>)));
    expect(cell.title).toBe(""); expect(document.querySelector('[role="tooltip"]')).toBeNull();
  });
  it("opens on focus with custom content and combines existing aria descriptions", () => {
    const view = mount(table({ render: ({ value }) => <b>{String(value)}</b> }));
    const cell = view.querySelector<HTMLElement>('[data-testid="cell-a-name"]')!;
    cell.setAttribute("aria-describedby", "existing-description");
    focus(cell);
    const tooltip = document.querySelector<HTMLElement>('[role="tooltip"]')!;
    expect(tooltip?.textContent).toBe("Alpha");
    expect(cell.getAttribute("aria-describedby")).toBe(`existing-description ${tooltip.id}`);
    expect(cell.title).toBe("");
    act(() => cell.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
    expect(cell.getAttribute("aria-describedby")).toBe("existing-description");
  });
  it.each([undefined, null, false, ""] as ReactNode[])("does not create a tooltip for %s", value => {
    const view = mount(table({ render: () => value }));
    const cell = view.querySelector<HTMLElement>('[data-testid="cell-a-name"]')!;
    cell.setAttribute("aria-describedby", "existing-description");
    focus(cell);
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
    expect(cell.getAttribute("aria-describedby")).toBe("existing-description");
  });
  it("updates current data and closes on scroll/removal without leaking portals", () => {
    const tooltip = { render: ({ value }: { value: unknown }) => <b>{String(value)}</b> };
    const view = mount(table(tooltip));
    focus(view.querySelector<HTMLElement>('[data-testid="cell-a-name"]')!);
    act(() => root!.render(table(tooltip, "Updated")));
    expect(document.querySelector('[role="tooltip"]')?.textContent).toBe("Updated");
    act(() => view.querySelector('.comins-table__body-viewport')!.dispatchEvent(new Event("scroll", { bubbles: true })));
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
    act(() => root!.render(<div>Removed</div>));
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
  });
  it("cleans up its portal on unmount", () => {
    const view = mount(table({ render: () => 0 }));
    focus(view.querySelector<HTMLElement>('[data-testid="cell-a-name"]')!);
    expect(document.querySelector('[role="tooltip"]')?.textContent).toBe("0");
    act(() => root!.unmount()); root = undefined;
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
  });
});
