// @vitest-environment jsdom

import { act, StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { CominsTable } from "../src";

const data = Array.from({ length: 60 }, (_, id) => ({ id, name: `Row ${id}` }));
const columns = [{ field: "name" as const, label: "Name" }];

type LayoutHarness = {
  render: (content: ReactNode) => void;
  host: HTMLElement;
  observers: { targets: Set<Element> }[];
  resize: (target: Element, height: number) => void;
  activeTargets: (element: Element) => ResizeObserverStub[];
  deliver: (observer: ResizeObserverStub, target: Element, height: number) => void;
  runFrames: () => void;
  unmount: () => void;
  frames: Map<number, FrameRequestCallback>;
};

class ResizeObserverStub {
  readonly targets = new Set<Element>();
  constructor(readonly callback: ResizeObserverCallback) {}
  observe(target: Element) { this.targets.add(target); }
  unobserve(target: Element) { this.targets.delete(target); }
  disconnect() { this.targets.clear(); }
}

function withVirtualLayout(test: (layout: LayoutHarness) => void) {
  const observers: ResizeObserverStub[] = [];
  class TrackedResizeObserver extends ResizeObserverStub {
    constructor(callback: ResizeObserverCallback) {
      super(callback);
      observers.push(this);
    }
  }
  const activeTargets = (element: Element) => observers.filter(observer => observer.targets.has(element));
  function deliver(observer: ResizeObserverStub, target: Element, height: number) {
    observer.callback([{
      target,
      borderBoxSize: [{ blockSize: height, inlineSize: 800 }],
      contentRect: { height, width: 800 },
    } as unknown as ResizeObserverEntry], observer as unknown as ResizeObserver);
  }
  function resize(target: Element, height: number) {
    act(() => {
      for (const observer of activeTargets(target)) deliver(observer, target, height);
    });
  }

  const frames = new Map<number, FrameRequestCallback>();
  let nextFrame = 0;
  vi.spyOn(window, "requestAnimationFrame").mockImplementation(callback => {
    frames.set(++nextFrame, callback);
    return nextFrame;
  });
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation(id => { frames.delete(id); });
  function runFrames() {
    act(() => {
      const pending = [...frames.values()];
      frames.clear();
      for (const execute of pending) execute(0);
    });
  }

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
    test({
      render: content => act(() => root.render(content)), host, observers,
      resize, activeTargets, deliver, runFrames, unmount, frames,
    });
  } finally {
    if (mounted) unmount();
    host.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
}

function detailTable(id: number, key = "detail-table") {
  return (
    <CominsTable
      key={key}
      data={data}
      columns={columns}
      getRowId={row => row.id}
      data-testid="viewport"
      rowHeight={36}
      virtualized
      buffer-size={0}
      estimatedRowDetailHeight={100}
      expandedRowIds={[id]}
      getRowDetailHeight={() => "auto"}
      onChangeExpandedRowIds={() => undefined}
      renderRowDetail={({ row }) => <span>{row.data.name}</span>}
    />
  );
}

it.each([false, true])("remeasures a Detail mounted by virtual scroll with StrictMode=%s", strict => {
  withVirtualLayout(({ render, host, observers, resize, activeTargets, deliver, runFrames, unmount, frames }) => {
    const table = detailTable(20);
    render(strict ? <StrictMode>{table}</StrictMode> : table);
    const viewport = host.querySelector<HTMLElement>('[data-testid="viewport"]')!;
    const sizer = host.querySelector<HTMLElement>(".comins-table__body-virtual-sizer")!;
    const findDetail = () => host.querySelector<HTMLElement>('[data-testid="row-detail-content-20"]');
    vi.spyOn(viewport, "getBoundingClientRect").mockReturnValue({ width: 800, height: 180 } as DOMRect);
    Object.defineProperties(viewport, {
      clientHeight: { value: 180 },
      scrollHeight: { get: () => parseFloat(sizer.style.height) },
    });
    resize(viewport, 180);
    expect(findDetail()).toBeNull();
    expect(sizer.style.height).toBe("2260px");

    act(() => {
      viewport.scrollTop = 720;
      viewport.dispatchEvent(new Event("scroll", { bubbles: true }));
    });
    runFrames();
    const detail = findDetail()!;
    expect(detail?.isConnected).toBe(true);
    vi.spyOn(detail, "getBoundingClientRect").mockReturnValue({ width: 800, height: 100 } as DOMRect);

    resize(detail, 204);
    expect(sizer.style.height).toBe("2364px");
    expect(viewport.scrollTop).toBe(720);
    const [observer] = activeTargets(detail);
    expect(activeTargets(detail)).toHaveLength(1);

    act(() => {
      viewport.scrollTop = 0;
      viewport.dispatchEvent(new Event("scroll", { bubbles: true }));
    });
    runFrames();
    expect(findDetail()).toBeNull();
    expect(activeTargets(detail)).toHaveLength(0);
    act(() => deliver(observer!, detail, 900));
    expect(sizer.style.height).toBe("2364px");

    unmount();
    expect(observers.every(observed => observed.targets.size === 0)).toBe(true);
    expect(frames.size).toBe(0);
  });
});

it("releases the previous Detail across a keyed table replacement", () => {
  withVirtualLayout(({ render, host, observers, resize, activeTargets, deliver, unmount }) => {
    const detail = () => host.querySelector<HTMLElement>('[data-testid="row-detail-content-0"]')!;
    const totalHeight = () => host.querySelector<HTMLElement>(".comins-table__body-virtual-sizer")!.style.height;
    render(<StrictMode>{detailTable(0, "previous")}</StrictMode>);
    const previous = detail();
    resize(previous, 150);
    expect(totalHeight()).toBe("2310px");
    const [previousObserver] = activeTargets(previous);
    expect(activeTargets(previous)).toHaveLength(1);

    render(<StrictMode>{detailTable(0, "replacement")}</StrictMode>);
    const replacement = detail();
    expect(replacement).not.toBe(previous);
    expect(activeTargets(previous)).toHaveLength(0);
    expect(activeTargets(replacement)).toHaveLength(1);
    act(() => deliver(previousObserver!, previous, 900));
    expect(totalHeight()).toBe("2260px");
    resize(replacement, 180);
    expect(totalHeight()).toBe("2340px");

    unmount();
    expect(observers.every(observer => observer.targets.size === 0)).toBe(true);
  });
});
