// @vitest-environment jsdom
import { act, StrictMode, useLayoutEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { CominsTable } from "../src";

const rows = [
  { item: { id: 1, name: "numeric" } },
  { item: { id: "1", name: "string" } },
];
const column = [{ field: "name" }];
const getRowId = (row: (typeof rows)[number]["item"]) => row.id;
const treeRowDrag = {};
const noop = () => {};

it.each(["unchanged", "reordered", "removed", "other handle"] as const)(
  "hands off focus at the correct layout commit after a rejected release with %s data", (mode) => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const beforeSync = vi.fn();
    const onFocus = vi.fn();
    const hit = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
    const readFocus = () => document.activeElement?.closest("tr")?.querySelector("td")?.textContent?.trim() ?? null;

    function App() {
      const [data, setData] = useState(rows);
      const [released, setReleased] = useState(false);
      useLayoutEffect(() => {
        if (released) beforeSync(readFocus());
      }, [released]);
      return (
        <div onFocus={() => onFocus(readFocus())}>
          <CominsTable tree virtualized data={data} columns={column} getRowId={getRowId}
            treeRowDrag={treeRowDrag} onChangeData={noop} onAfterDragRow={event => {
              if (event.result !== "rejected") return;
              if (mode === "reordered") setData([rows[1]!, rows[0]!]);
              if (mode === "removed") setData([rows[1]!]);
              setReleased(true);
            }} />
        </div>
      );
    }

    try {
      act(() => root.render(<StrictMode><App /></StrictMode>));
      const [source, other] = [...host.querySelectorAll("[data-comins-tree-drag-handle]")];
      Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => source });
      const pointer = (target: Element, type: string) =>
        target.dispatchEvent(new MouseEvent(type, { button: 0, bubbles: true, cancelable: true }));
      act(() => {
        pointer(source!, "pointerdown");
        pointer(mode === "other handle" ? other! : source!, "pointerup");
      });
      expect(beforeSync.mock.calls).toEqual([[mode === "unchanged" ? "numeric" : null]]);
      expect(readFocus()).toBe(mode === "removed" ? null : "numeric");
      expect(onFocus.mock.calls).toEqual(mode === "removed" ? [] : [["numeric"]]);
    } finally {
      act(() => root.unmount());
      if (hit) Object.defineProperty(document, "elementFromPoint", hit);
      else Reflect.deleteProperty(document, "elementFromPoint");
      host.remove();
      vi.unstubAllGlobals();
    }
  },
);
