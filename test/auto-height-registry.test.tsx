// @vitest-environment jsdom

import * as React from "react";
import { act, StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { CominsTable } from "../src";

type Row = { id: number; name: string };

class ResizeObserverStub {
  readonly targets = new Set<Element>();
  readonly observeCalls: Element[] = [];
  constructor(readonly callback: ResizeObserverCallback) {}
  observe(target: Element) {
    this.observeCalls.push(target);
    this.targets.add(target);
  }
  unobserve(target: Element) { this.targets.delete(target); }
  disconnect() { this.targets.clear(); }
}

type Harness = {
  render: (content: ReactNode) => void;
  host: HTMLElement;
  observers: ResizeObserverStub[];
  activeTargets: (element: Element) => ResizeObserverStub[];
  deliver: (observer: ResizeObserverStub, target: Element, height: number) => void;
  resize: (target: Element, height: number) => void;
  unmount: () => void;
};

function withLayout(test: (harness: Harness) => void) {
  const observers: ResizeObserverStub[] = [];
  class TrackedResizeObserver extends ResizeObserverStub {
    constructor(callback: ResizeObserverCallback) {
      super(callback);
      observers.push(this);
    }
  }
  const activeTargets = (element: Element) => observers.filter(observer => observer.targets.has(element));
  const deliver = (observer: ResizeObserverStub, target: Element, height: number) => {
    observer.callback([{
      target,
      borderBoxSize: [{ blockSize: height, inlineSize: 800 }],
      contentRect: { height, width: 800 },
    } as unknown as ResizeObserverEntry], observer as unknown as ResizeObserver);
  };
  const resize = (target: Element, height: number) => {
    act(() => {
      for (const observer of activeTargets(target)) deliver(observer, target, height);
    });
  };
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  let mounted = true;
  const unmount = () => {
    act(() => root.unmount());
    mounted = false;
  };
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("ResizeObserver", TrackedResizeObserver);
  try {
    test({ render: content => act(() => root.render(content)), host, observers, activeTargets, deliver, resize, unmount });
  } finally {
    if (mounted) unmount();
    host.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
}

const columns = [{ field: "name" as const, label: "Name" }];
const createRows = (firstId: number) => [
  { id: firstId, name: "first" },
  ...Array.from({ length: 29 }, (_, index) => ({ id: index + 1, name: `Row ${index + 1}` })),
];
/** Viewport size observers stay mounted, so count only row and Detail measurement targets. */
const measuredTargets = (observers: ResizeObserverStub[]) => observers.flatMap(observer => [...observer.targets])
  .filter(target => target.matches("tr, .comins-table__detail-content"));
const sizerHeight = (host: HTMLElement) => host.querySelector<HTMLElement>(".comins-table__body-virtual-sizer")!.style.height;
const mockRect = (element: Element, height: number) => {
  vi.spyOn(element, "getBoundingClientRect").mockReturnValue({ width: 800, height } as DOMRect);
};

function autoRowTable(data: Row[], autoIds: readonly number[]) {
  return (
    <CominsTable
      data={data}
      columns={columns}
      getRowId={row => row.id}
      rowHeight={36}
      virtualized
      buffer-size={0}
      getRowHeight={({ row }) => autoIds.some(id => Object.is(id, row.id)) ? "auto" : undefined}
    />
  );
}

function detailTable(data: Row[], expandedRowIds: number[], detailHeight: number | "auto" = "auto") {
  return (
    <CominsTable
      data={data}
      columns={columns}
      getRowId={row => row.id}
      rowHeight={36}
      virtualized
      buffer-size={0}
      estimatedRowDetailHeight={100}
      expandedRowIds={expandedRowIds}
      getRowDetailHeight={() => detailHeight}
      onChangeExpandedRowIds={() => undefined}
      renderRowDetail={({ row }) => <span>{row.data.name}</span>}
    />
  );
}

const wrap = (strict: boolean, content: ReactNode) => strict ? <StrictMode>{content}</StrictMode> : content;
const cases = [NaN, 0].flatMap(id => [false, true].map(strict => [id, strict] as const));

describe("automatic height registry", () => {
  it.each(cases)("unobserves a removed automatic-height row with id=%s and StrictMode=%s", (id, strict) => {
    withLayout(({ render, host, observers, activeTargets, deliver, resize }) => {
      const rows = createRows(id);
      // Row 1 keeps an observer connected, so a late notification is not dropped just because the observer disconnected.
      render(wrap(strict, autoRowTable(rows, [id, 1])));
      const row = host.querySelector<HTMLElement>(`[data-testid="row-${String(id)}"]`)!;
      const kept = host.querySelector<HTMLElement>('[data-testid="row-1"]')!;
      expect(row.getAttribute("data-comins-row-auto-height")).toBe("true");
      expect(activeTargets(row)).toHaveLength(1);
      const [observer] = activeTargets(row);
      mockRect(row, 80);
      act(() => deliver(observer!, row, 80));

      render(wrap(strict, autoRowTable(rows.slice(1), [id, 1])));
      expect(row.isConnected).toBe(false);
      expect(activeTargets(row)).toHaveLength(0);
      expect(measuredTargets(observers)).toEqual([kept]);
      // Row refs re-register on every render, so the connected observer can be a new instance.
      const connected = activeTargets(kept);
      expect(connected).toHaveLength(1);
      const afterRemoval = sizerHeight(host);

      // The removed row has no layout slot, so this only checks that a late notification is harmless.
      // The registration itself is judged by the activeTargets assertions above.
      act(() => deliver(connected[0]!, row, 300));
      act(() => deliver(observer!, row, 300));
      expect(sizerHeight(host)).toBe(afterRemoval);
      mockRect(kept, 90);
      resize(kept, 90);
      expect(parseFloat(sizerHeight(host)) - parseFloat(afterRemoval)).toBe(90 - 36);
    });
  });

  it.each(cases)("stops observing a row with id=%s that switches from auto to fixed height with StrictMode=%s", (id, strict) => {
    withLayout(({ render, host, observers, activeTargets, resize }) => {
      const rows = createRows(id);
      render(wrap(strict, autoRowTable(rows, [id])));
      const row = host.querySelector<HTMLElement>(`[data-testid="row-${String(id)}"]`)!;
      expect(activeTargets(row)).toHaveLength(1);

      render(wrap(strict, autoRowTable(rows, [])));
      const fixedRow = host.querySelector<HTMLElement>(`[data-testid="row-${String(id)}"]`)!;
      expect(fixedRow.hasAttribute("data-comins-row-auto-height")).toBe(false);
      expect(activeTargets(row)).toHaveLength(0);
      expect(measuredTargets(observers)).toEqual([]);

      render(wrap(strict, autoRowTable(rows, [id])));
      const autoRow = host.querySelector<HTMLElement>(`[data-testid="row-${String(id)}"]`)!;
      expect(measuredTargets(observers)).toEqual([autoRow]);
      mockRect(autoRow, 90);
      const before = sizerHeight(host);
      resize(autoRow, 90);
      expect(parseFloat(sizerHeight(host)) - parseFloat(before)).toBe(90 - 36);
    });
  });

  it.each(cases)("replaces a collapsed Detail with id=%s on re-expand with StrictMode=%s", (id, strict) => {
    withLayout(({ render, host, observers, activeTargets, deliver, resize, unmount }) => {
      const rows = createRows(id);
      const detail = () => host.querySelector<HTMLElement>(`[data-testid="row-detail-content-${String(id)}"]`);
      // Row 1 stays expanded so the shared observer remains connected after the first Detail collapses.
      render(wrap(strict, detailTable(rows, [id, 1])));
      const previous = detail()!;
      const kept = host.querySelector<HTMLElement>('[data-testid="row-detail-content-1"]')!;
      expect(sizerHeight(host)).toBe("1280px");
      resize(previous, 150);
      expect(sizerHeight(host)).toBe("1330px");
      const [previousObserver] = activeTargets(previous);
      expect(activeTargets(previous)).toHaveLength(1);

      render(wrap(strict, detailTable(rows, [1])));
      expect(detail()).toBeNull();
      expect(activeTargets(previous)).toHaveLength(0);
      expect(measuredTargets(observers)).toEqual([kept]);
      expect(previousObserver!.targets.has(kept)).toBe(true);
      const collapsed = sizerHeight(host);
      expect(collapsed).toBe("1180px");
      act(() => deliver(previousObserver!, previous, 900));
      expect(sizerHeight(host)).toBe(collapsed);

      render(wrap(strict, detailTable(rows, [id, 1])));
      const replacement = detail()!;
      expect(replacement).not.toBe(previous);
      expect(activeTargets(previous)).toHaveLength(0);
      expect(activeTargets(replacement)).toHaveLength(1);
      const expanded = sizerHeight(host);
      act(() => deliver(previousObserver!, previous, 900));
      expect(sizerHeight(host)).toBe(expanded);
      resize(replacement, 180);
      expect(sizerHeight(host)).toBe("1360px");

      unmount();
      expect(measuredTargets(observers)).toEqual([]);
    });
  });

  it.each([false, true])("stops observing expanded Details, including a NaN one, that switch from auto to fixed height with StrictMode=%s", strict => {
    withLayout(({ render, host, observers, activeTargets, deliver }) => {
      const rows = createRows(NaN);
      const detail = () => host.querySelector<HTMLElement>('[data-testid="row-detail-content-NaN"]')!;
      render(wrap(strict, detailTable(rows, [NaN, 1])));
      const automatic = detail();
      const kept = host.querySelector<HTMLElement>('[data-testid="row-detail-content-1"]')!;
      expect(activeTargets(automatic)).toHaveLength(1);
      const [observer] = activeTargets(automatic);

      render(wrap(strict, detailTable(rows, [NaN, 1], 120)));
      expect(detail().style.height).toBe("120px");
      expect(activeTargets(automatic)).toHaveLength(0);
      expect(activeTargets(detail())).toHaveLength(0);
      const fixed = sizerHeight(host);
      act(() => deliver(observer!, automatic, 900));
      expect(sizerHeight(host)).toBe(fixed);

      render(wrap(strict, detailTable(rows, [NaN, 1], 120)));
      expect(activeTargets(kept)).toHaveLength(0);
      expect(measuredTargets(observers)).toEqual([]);
    });
  });

  it("keeps a row and a Detail with the same id registered together", () => {
    withLayout(({ render, host, observers, activeTargets, unmount }) => {
      const rows = createRows(NaN);
      render(
        <CominsTable
          data={rows}
          columns={columns}
          getRowId={row => row.id}
          rowHeight={36}
          virtualized
          buffer-size={0}
          getRowHeight={({ row }) => Number.isNaN(row.id) ? "auto" : undefined}
          estimatedRowDetailHeight={100}
          expandedRowIds={[NaN]}
          getRowDetailHeight={() => "auto"}
          onChangeExpandedRowIds={() => undefined}
          renderRowDetail={({ row }) => <span>{row.data.name}</span>}
        />,
      );
      const row = host.querySelector<HTMLElement>('[data-testid="row-NaN"]')!;
      const detail = host.querySelector<HTMLElement>('[data-testid="row-detail-content-NaN"]')!;
      expect(activeTargets(row)).toHaveLength(1);
      expect(activeTargets(detail)).toHaveLength(1);
      unmount();
      expect(measuredTargets(observers)).toEqual([]);
    });
  });

  it("observes 1,000 automatic-height rows once each and releases them on unmount", () => {
    withLayout(({ render, host, observers, unmount }) => {
      const rows = Array.from({ length: 1000 }, (_, id) => ({ id, name: `Row ${id}` }));
      render(<CominsTable data={rows} columns={columns} getRowId={row => row.id} rowHeight={36} getRowHeight={() => "auto"} />);
      const autoRows = [...host.querySelectorAll('[data-comins-row-auto-height="true"]')];
      expect(autoRows).toHaveLength(1000);
      const rowObserveCalls = observers.flatMap(observer => observer.observeCalls).filter(target => target.matches("tr"));
      expect(rowObserveCalls).toHaveLength(1000);
      expect(new Set(rowObserveCalls)).toEqual(new Set(autoRows));
      expect(measuredTargets(observers)).toHaveLength(1000);
      unmount();
      expect(measuredTargets(observers)).toEqual([]);
    });
  });
});

// React 18에는 Activity가 없다.
const Activity = (React as { Activity?: typeof React.Activity }).Activity;
describe.skipIf(!Activity)("automatic height while the Table is hidden", () => {
  it.each([["row", false], ["row", true], ["detail", false], ["detail", true]] as const)("stops observing a %s and measures it again once shown (StrictMode: %s)", (kind, strict) => {
    withLayout(({ render, host, observers, activeTargets, resize }) => {
      const Hidden = Activity!, rows = createRows(100);
      const table = kind === "row" ? autoRowTable(rows, [100]) : detailTable(rows, [100]);
      const show = (mode: "visible" | "hidden") => render(wrap(strict, <Hidden mode={mode}>{table}</Hidden>));
      const target = () => host.querySelector<HTMLElement>(kind === "row" ? '[data-testid="row-100"]' : ".comins-table__detail-content")!;
      show("visible");
      expect(activeTargets(target())).toHaveLength(1);
      show("hidden");
      expect(measuredTargets(observers)).toEqual([]);
      show("visible");
      expect(measuredTargets(observers)).toEqual([target()]);
      const before = Number.parseFloat(sizerHeight(host));
      if (kind === "row") mockRect(target(), 240);
      resize(target(), 240);
      expect(Number.parseFloat(sizerHeight(host))).toBeGreaterThan(before);
    });
  });
});
