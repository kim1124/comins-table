// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CominsColumnFilterControl } from "../src/column-filter";

const positionDispatches = vi.hoisted(() => ({ count: 0 }));

vi.mock("react", async original => {
  const actual = await original<typeof import("react")>();
  return {
    ...actual,
    useState: ((initial: unknown) => {
      const [value, dispatch] = actual.useState(initial);
      if (typeof initial !== "object" || !initial || !("left" in initial) || !("top" in initial)) {
        return [value, dispatch];
      }
      return [value, (action: unknown) => {
        positionDispatches.count++;
        dispatch(action);
      }];
    }) as typeof actual.useState,
  };
});

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const column = { id: "name", field: "name", label: "Name" };
const valueSource = { columnId: column.id, columns: [column], rows: [], model: [] };
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let frames: Map<number, FrameRequestCallback>;
let left: number;
let top: number;

beforeEach(() => {
  positionDispatches.count = 0;
  left = 40;
  top = 30;
  frames = new Map();
  let nextFrame = 0;
  vi.spyOn(window, "requestAnimationFrame").mockImplementation(callback => {
    const id = ++nextFrame;
    frames.set(id, callback);
    return id;
  });
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation(id => { frames.delete(id); });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() =>
    new DOMRect(left, top, 20, 20));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

function render(open: boolean) {
  act(() => root.render(<CominsColumnFilterControl
    column={column}
    columnId={column.id}
    columnLabel={column.label}
    valueSource={valueSource}
    kind="text"
    open={open}
  />));
}

function frame() {
  act(() => {
    const callbacks = [...frames.values()];
    frames.clear();
    for (const callback of callbacks) callback(0);
  });
}

function position() {
  const style = host.querySelector<HTMLElement>('[role="dialog"]')!.style;
  return [style.left, style.top];
}

it("measures the anchor on idle frames without dispatching unchanged positions", () => {
  render(true);
  expect(position()).toEqual(["40px", "56px"]);
  const baseline = positionDispatches.count;
  const anchor = host.querySelector<HTMLElement>('[aria-label="Filter Name"]')!;
  const measure = vi.mocked(HTMLElement.prototype.getBoundingClientRect);
  const measurements = () => measure.mock.contexts.filter(node => node === anchor).length;
  const previouslyMeasured = measurements();

  for (let i = 0; i < 10; i++) frame();

  expect(measurements() - previouslyMeasured).toBe(10);
  expect(positionDispatches.count - baseline).toBe(0);
});

it("keeps same-tick coordinate changes in order and retires the tracking session", () => {
  render(true);
  const baseline = positionDispatches.count;

  act(() => {
    left = 70;
    window.dispatchEvent(new Event("scroll"));
    left = 40;
    window.dispatchEvent(new Event("resize"));
  });
  expect(positionDispatches.count - baseline).toBe(2);
  expect(position()).toEqual(["40px", "56px"]);

  top = 45;
  frame();
  expect(position()).toEqual(["40px", "71px"]);
  expect(frames.size).toBe(1);

  render(false);
  expect(frames.size).toBe(0);
  const closed = positionDispatches.count;
  act(() => {
    window.dispatchEvent(new Event("resize"));
    window.dispatchEvent(new Event("scroll"));
  });
  expect(positionDispatches.count).toBe(closed);

  render(true);
  expect(position()).toEqual(["40px", "71px"]);
  expect(frames.size).toBe(1);
  act(() => root.render(null));
  expect(frames.size).toBe(0);
});
