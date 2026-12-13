// @vitest-environment jsdom
import { act, StrictMode, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { CominsTable, createCominsTableTransferCoordinator } from "../src";

const columns = [{ field: "name" }];
const sourceRows = [{ id: "source-row", name: "Source" }];
const targetRows = [{ id: "target-row", name: "Target" }];
const group = [{ id: "g" }];
const getId = (item: { id: string }) => item.id;
const rowGrouping = { getGroupId: getId, getRowGroupId: () => "g", groups: group, groupDraggable: true, expandedGroupIds: ["g"] };

describe.each(["row", "group"] as const)("%s cross-table drop marker lifetime", (kind) => {
  const cases = [
    { change: "remove", duringNotification: false },
    { change: "change scope", duringNotification: false },
    { change: "duplicate", duringNotification: false },
    ...(kind === "row" ? [
      { change: "remove", duringNotification: true },
      { change: "change scope", duringNotification: true },
    ] : []),
  ];

  it.each(cases)("clears the marker and scroll frame on $change (inside onRowDrag: $duringNotification)", ({ change, duringNotification }) => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const point = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
    const onTransfer = vi.fn();
    const coordinator = createCominsTableTransferCoordinator<typeof sourceRows[number], typeof group[number]>({ onTransfer });
    const grouping = kind === "group" ? { rowGrouping } : {};
    let retire = () => {};

    function Tables() {
      const [retired, setRetired] = useState(false);
      retire = () => flushSync(() => setRetired(true));
      return (
        <>
          <CominsTable
            columns={columns} data={sourceRows} getRowId={getId}
            rowProps={{ draggable: true }} {...grouping}
            onRowDrag={({ target }) => { if (duringNotification && target.tableId === "target") retire(); }}
            tableTransfer={{ coordinator, scope: "drag", tableId: "source" }}
          />
          {!(retired && change === "remove") && (
            <CominsTable
              data-testid="target" columns={columns} data={targetRows} getRowId={getId} {...grouping}
              tableTransfer={{ coordinator, scope: retired && change === "change scope" ? "other" : "drag", tableId: "target" }}
            />
          )}
          {retired && change === "duplicate" && (
            <CominsTable
              columns={columns} data={targetRows} getRowId={getId} {...grouping}
              tableTransfer={{ coordinator, scope: "drag", tableId: "target" }}
            />
          )}
        </>
      );
    }

    try {
      act(() => root.render(<StrictMode><Tables /></StrictMode>));
      const handle = kind === "row" ? "row-drag-handle-source-row" : "group-drag-handle-g";
      const dropRow = kind === "row" ? "row-target-row" : "group-row-g";
      const marker = `data-comins-${kind}-drop-valid`;
      const source = host.querySelector<HTMLElement>(`[data-testid="${handle}"]`)!;
      const target = host.querySelector<HTMLElement>(`[data-testid="target"] [data-testid="${dropRow}"]`)!;
      const viewport = target.closest<HTMLElement>(".comins-table__body-viewport")!;
      vi.spyOn(viewport, "getBoundingClientRect").mockReturnValue({ top: 0, bottom: 100, height: 100 } as DOMRect);
      Object.defineProperties(viewport, { scrollHeight: { value: 1000 }, clientHeight: { value: 100 } });

      let hit = source;
      Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => hit });
      act(() => source.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0, buttons: 1 })));
      hit = target;
      const pending = new Map<number, FrameRequestCallback>();
      let frame = 0;
      vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
        pending.set(++frame, callback);
        return frame;
      });
      vi.stubGlobal("cancelAnimationFrame", (id: number) => pending.delete(id));
      act(() => window.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, buttons: 1, clientY: 95 })));
      if (!duringNotification) {
        expect(target.getAttribute(marker)).toBe("true");
        expect(pending.size).toBe(1);
        act(() => retire());
      }

      expect({ marker: target.getAttribute(marker), pendingFrames: pending.size }).toEqual({
        marker: null, pendingFrames: 0,
      });
      expect(viewport.scrollTop).toBe(0);
      act(() => window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, button: 0, clientY: 95 })));
      expect(onTransfer).not.toHaveBeenCalled();
    } finally {
      act(() => root.unmount());
      host.remove();
      if (point) Object.defineProperty(document, "elementFromPoint", point);
      else Reflect.deleteProperty(document, "elementFromPoint");
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    }
  });
});
