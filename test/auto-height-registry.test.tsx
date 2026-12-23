// @vitest-environment jsdom

import { act, StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { CominsTable } from "../src";

type Row = { id: number; name: string };

class ResizeObserverStub {
  readonly targets = new Set<Element>();
  constructor(readonly callback: ResizeObserverCallback) {}
  observe(target: Element) { this.targets.add(target); }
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

function autoRowTable(data: Row[], autoId: number | null) {
  return (
    <CominsTable
      data={data}
      columns={columns}
      getRowId={row => row.id}
      rowHeight={36}
      virtualized
      buffer-size={0}
      getRowHeight={({ row }) => autoId !== null && Object.is(row.id, autoId) ? "auto" : undefined}
    />
  );
}

function detailTable(data: Row[], expandedRowIds: number[]) {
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
      getRowDetailHeight={() => "auto"}
      onChangeExpandedRowIds={() => undefined}
      renderRowDetail={({ row }) => <span>{row.data.name}</span>}
    />
  );
}

const wrap = (strict: boolean, content: ReactNode) => strict ? <StrictMode>{content}</StrictMode> : content;
const cases = [NaN, 0].flatMap(id => [false, true].map(strict => [id, strict] as const));

describe("automatic height registry", () => {
  it.each(cases)("unobserves a removed automatic-height row with id=%s and StrictMode=%s", (id, strict) => {
    withLayout(({ render, host, observers, activeTargets, deliver }) => {
      const rows = createRows(id);
      render(wrap(strict, autoRowTable(rows, id)));
      const row = host.querySelector<HTMLElement>(`[data-testid="row-${String(id)}"]`)!;
      expect(row.getAttribute("data-comins-row-auto-height")).toBe("true");
      expect(activeTargets(row)).toHaveLength(1);
      const [observer] = activeTargets(row);
      mockRect(row, 80);
      act(() => deliver(observer!, row, 80));
      const measured = sizerHeight(host);

      render(wrap(strict, autoRowTable(rows.slice(1), id)));
      expect(row.isConnected).toBe(false);
      expect(activeTargets(row)).toHaveLength(0);
      expect(measuredTargets(observers)).toEqual([]);
      const afterRemoval = sizerHeight(host);
      expect(afterRemoval).not.toBe(measured);

      // A late notification for the retired row must not change the layout.
      act(() => deliver(observer!, row, 300));
      expect(sizerHeight(host)).toBe(afterRemoval);
    });
  });

  it.each(cases)("stops observing a row with id=%s that switches from auto to fixed height with StrictMode=%s", (id, strict) => {
    withLayout(({ render, host, observers, activeTargets, resize }) => {
      const rows = createRows(id);
      render(wrap(strict, autoRowTable(rows, id)));
      const row = host.querySelector<HTMLElement>(`[data-testid="row-${String(id)}"]`)!;
      expect(activeTargets(row)).toHaveLength(1);

      render(wrap(strict, autoRowTable(rows, null)));
      const fixedRow = host.querySelector<HTMLElement>(`[data-testid="row-${String(id)}"]`)!;
      expect(fixedRow.hasAttribute("data-comins-row-auto-height")).toBe(false);
      expect(activeTargets(row)).toHaveLength(0);
      expect(measuredTargets(observers)).toEqual([]);

      render(wrap(strict, autoRowTable(rows, id)));
      const autoRow = host.querySelector<HTMLElement>(`[data-testid="row-${String(id)}"]`)!;
      expect(measuredTargets(observers)).toEqual([autoRow]);
      mockRect(autoRow, 90);
      const before = sizerHeight(host);
      resize(autoRow, 90);
      expect(sizerHeight(host)).not.toBe(before);
    });
  });

  it.each(cases)("replaces a collapsed Detail with id=%s on re-expand with StrictMode=%s", (id, strict) => {
    withLayout(({ render, host, observers, activeTargets, deliver, resize, unmount }) => {
      const rows = createRows(id);
      const detail = () => host.querySelector<HTMLElement>(`[data-testid="row-detail-content-${String(id)}"]`);
      render(wrap(strict, detailTable(rows, [id])));
      const previous = detail()!;
      expect(sizerHeight(host)).toBe("1180px");
      resize(previous, 150);
      expect(sizerHeight(host)).toBe("1230px");
      const [previousObserver] = activeTargets(previous);
      expect(activeTargets(previous)).toHaveLength(1);

      render(wrap(strict, detailTable(rows, [])));
      expect(detail()).toBeNull();
      expect(activeTargets(previous)).toHaveLength(0);
      expect(measuredTargets(observers)).toEqual([]);

      render(wrap(strict, detailTable(rows, [id])));
      const replacement = detail()!;
      expect(replacement).not.toBe(previous);
      expect(activeTargets(previous)).toHaveLength(0);
      expect(activeTargets(replacement)).toHaveLength(1);
      const expanded = sizerHeight(host);
      act(() => deliver(previousObserver!, previous, 900));
      expect(sizerHeight(host)).toBe(expanded);
      resize(replacement, 180);
      expect(sizerHeight(host)).toBe("1260px");

      unmount();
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
      const autoRows = host.querySelectorAll('[data-comins-row-auto-height="true"]');
      expect(autoRows).toHaveLength(1000);
      const observed = new Set(measuredTargets(observers));
      expect(measuredTargets(observers)).toHaveLength(1000);
      for (const row of autoRows) expect(observed.has(row)).toBe(true);
      unmount();
      expect(measuredTargets(observers)).toEqual([]);
    });
  });
});
