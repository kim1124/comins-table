// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { CominsTable } from "../src";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

it("reads the viewport observer constructor once per mount", () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const previous = Object.getOwnPropertyDescriptor(globalThis, "ResizeObserver");
  let reads = 0;
  let observed = 0;
  let disconnected = 0;
  class Observer {
    observe() { observed++; }
    disconnect() { disconnected++; }
  }
  Object.defineProperty(globalThis, "ResizeObserver", {
    configurable: true,
    get() { reads++; return Observer; },
  });

  try {
    act(() => root.render(<CominsTable data={[{ value: "a" }]} columns={[{ field: "value" }]} />));
    expect(observed).toBe(1);
    expect(reads).toBe(1);
  } finally {
    act(() => root.unmount());
    host.remove();
    if (previous) Object.defineProperty(globalThis, "ResizeObserver", previous);
    else Reflect.deleteProperty(globalThis, "ResizeObserver");
  }
  expect(disconnected).toBe(1);
});

it.each([
  { width: 1000, clientWidth: 600, nextHeight: 564, initialTop: 104, expectedTop: 104 },
  { width: 592, clientWidth: 585, nextHeight: 600, initialTop: 140, expectedTop: 152 },
])("preserves the correct scroll position when a horizontal scrollbar appears with width $width", ({ width, clientWidth, nextHeight, initialTop, expectedTop }) => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const previous = Object.getOwnPropertyDescriptor(globalThis, "ResizeObserver");
  let deliver: ResizeObserverCallback;
  class Observer {
    constructor(callback: ResizeObserverCallback) { deliver = callback; }
    observe() {}
    disconnect() {}
  }
  Object.defineProperty(globalThis, "ResizeObserver", { configurable: true, value: Observer });
  try {
    act(() => root.render(<CominsTable data={[{ id: "row" }]} columns={[{ field: "id", width }]} data-testid="tested-viewport" />));
    const viewport = host.querySelector<HTMLElement>('[data-testid="tested-viewport"]')!;
    Object.defineProperties(viewport, {
      clientHeight: { get: () => viewport.dataset.horizontalOverflow === "true" ? 448 : 460 },
      clientWidth: { value: clientWidth },
      offsetWidth: { value: 600 },
      scrollWidth: { value: width },
      scrollHeight: { get: () => viewport.dataset.horizontalOverflow === "true" ? nextHeight : 600 },
    });
    let scrollTop = initialTop;
    Object.defineProperty(viewport, "scrollTop", {
      get: () => scrollTop,
      set: (value: number) => { scrollTop = Math.min(value, viewport.scrollHeight - viewport.clientHeight); },
    });
    expect(viewport.scrollHeight - viewport.clientHeight).toBe(140);
    act(() => {
      deliver!([{ target: viewport, contentRect: { width: clientWidth, height: 460 } } as ResizeObserverEntry], {} as ResizeObserver);
    });
    expect(viewport.dataset.horizontalOverflow).toBe("true");
    expect(viewport.scrollHeight - viewport.clientHeight).toBe(nextHeight - 448);
    expect(viewport.scrollTop).toBe(expectedTop);
  } finally {
    act(() => root.unmount());
    host.remove();
    if (previous) Object.defineProperty(globalThis, "ResizeObserver", previous);
    else Reflect.deleteProperty(globalThis, "ResizeObserver");
  }
});
