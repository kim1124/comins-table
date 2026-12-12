// @vitest-environment jsdom
import { act, Activity, StrictMode, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { CominsTable } from "../src";

const columns = [{ field: "name" }];
const data = [{ id: 1, name: "A" }];
const getRowId = (row: (typeof data)[number]) => row.id;

it.each(["remove", "hide"] as const)("does not start a cell range drag when focus handlers %s its table", boundary => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const onFocus = vi.fn();
  const addListener = vi.spyOn(window, "addEventListener");
  const removeListener = vi.spyOn(window, "removeEventListener");
  const gestureEvents = new Set(["pointermove", "pointerup", "pointercancel", "blur"]);

  function App() {
    const [retired, setRetired] = useState(false);
    if (retired && boundary === "remove") return null;

    return (
      <Activity mode={retired ? "hidden" : "visible"}>
        <div data-focus-boundary onFocus={() => {
          onFocus();
          flushSync(() => setRetired(true));
        }}>
          <CominsTable columns={columns} data={data} getRowId={getRowId} cellSelection />
        </div>
      </Activity>
    );
  }

  try {
    act(() => root.render(<StrictMode><App /></StrictMode>));
    const cell = host.querySelector<HTMLElement>("[data-comins-cell-column-id]")!;
    act(() => cell.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, buttons: 1 })));

    expect(onFocus).toHaveBeenCalledOnce();
    if (boundary === "remove") {
      expect(cell.isConnected).toBe(false);
    } else {
      expect(host.querySelector<HTMLElement>("[data-focus-boundary]")?.style.display).toBe("none");
    }
    const remaining = addListener.mock.calls.filter(([type, handler]) => gestureEvents.has(type) &&
      !removeListener.mock.calls.some(([removedType, removedHandler]) => type === removedType && handler === removedHandler));
    expect(remaining.map(([type]) => type)).toEqual([]);
  } finally {
    act(() => window.dispatchEvent(new MouseEvent("pointercancel")));
    act(() => root.unmount());
    host.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});
