// @vitest-environment jsdom
import { act, StrictMode, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { CominsTable, createCominsTableTransferCoordinator } from "../src";

const columns = [{ field: "name" }];
const sourceRows = [{ id: "a", name: "Source" }];
const targetRows = [{ id: "a", name: "Target" }];
const updatedRows = [{ id: "a", name: "Committed" }];
const groups = [{ id: "g" }];
const getId = (item: { id: string }) => item.id;
const getGroupId = () => "g";
const groupOptions = { getGroupId: getId, getRowGroupId: getGroupId, groups, groupDraggable: true, expandedGroupIds: ["g"] };

type Mutation = "remove source" | "remove target" | "replace source" | "replace target" | "update target" | "publish another transfer";
type Boundary = "resolve" | "commit" | "frame";
const cases: { boundary: Boundary; mutation: Mutation; transfers: number; frames: number; focus: boolean }[] = [
  { boundary: "resolve", mutation: "remove source", transfers: 0, frames: 0, focus: false },
  { boundary: "resolve", mutation: "remove target", transfers: 0, frames: 0, focus: false },
  { boundary: "resolve", mutation: "replace source", transfers: 0, frames: 0, focus: false },
  { boundary: "resolve", mutation: "replace target", transfers: 0, frames: 0, focus: false },
  { boundary: "commit", mutation: "remove source", transfers: 1, frames: 0, focus: false },
  { boundary: "commit", mutation: "replace target", transfers: 1, frames: 0, focus: false },
  { boundary: "commit", mutation: "update target", transfers: 1, frames: 1, focus: true },
  { boundary: "commit", mutation: "publish another transfer", transfers: 2, frames: 1, focus: true },
  { boundary: "frame", mutation: "replace target", transfers: 1, frames: 1, focus: false },
];

describe.each(["row", "group"] as const)("%s overwrite lifetime", (kind) => {
  it.each(cases)("validates the registration when $boundary can $mutation", ({ boundary, mutation, transfers, frames, focus }) => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const point = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
    const grouping = kind === "group" ? { rowGrouping: groupOptions } : {};
    const onAfterDragRow = vi.fn();
    let change = () => {};
    let dropAgain = () => {};
    let committed = false;

    const onTransfer = vi.fn(() => {
      if (boundary !== "commit" || committed) return;
      committed = true;
      if (mutation === "publish another transfer") dropAgain();
      else change();
    });
    const onTransferRejected = vi.fn();
    const resolveConflict = vi.fn(() => {
      if (boundary === "resolve") change();
      return "overwrite" as const;
    });
    const coordinator = createCominsTableTransferCoordinator<typeof sourceRows[number], typeof groups[number]>({
      onTransfer, onTransferRejected,
    });

    function Tables() {
      const [changed, setChanged] = useState(false);
      change = () => flushSync(() => setChanged(true));
      return (
        <>
          {!(changed && mutation === "remove source") && (
            <CominsTable
              key={changed && mutation === "replace source" ? "new-source" : "source"}
              data-testid="source" columns={columns} data={sourceRows} getRowId={getId}
              rowProps={{ draggable: true }} {...grouping} onAfterDragRow={onAfterDragRow}
              tableTransfer={{ coordinator, scope: "overwrite", tableId: "source" }}
            />
          )}
          {!(changed && mutation === "remove target") && (
            <CominsTable
              key={changed && mutation === "replace target" ? "new-target" : "target"}
              data-testid="target" columns={columns} data={changed && mutation === "update target" ? updatedRows : targetRows}
              getRowId={getId} {...grouping}
              tableTransfer={{ coordinator, scope: "overwrite", tableId: "target", resolveConflict }}
            />
          )}
          {mutation === "publish another transfer" && (
            <CominsTable
              data-testid="second-target" columns={columns} data={targetRows} getRowId={getId} {...grouping}
              tableTransfer={{ coordinator, scope: "overwrite", tableId: "second-target", resolveConflict }}
            />
          )}
        </>
      );
    }

    try {
      act(() => root.render(<StrictMode><Tables /></StrictMode>));
      const dragHandle = kind === "row" ? "row-drag-handle-a" : "group-drag-handle-g";
      const dropTarget = kind === "row" ? "row-a" : "group-row-g";
      const source = host.querySelector<HTMLElement>(`[data-testid="source"] [data-testid="${dragHandle}"]`)!;
      const target = host.querySelector<HTMLElement>(`[data-testid="target"] [data-testid="${dropTarget}"]`)!;
      let hit = source;
      Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => hit });
      const startDrag = () => source.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0, buttons: 1 }));
      const drop = () => window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, button: 0 }));
      const secondTarget = host.querySelector<HTMLElement>(`[data-testid="second-target"] [data-testid="${dropTarget}"]`);
      if (secondTarget) {
        dropAgain = () => {
          hit = source;
          startDrag();
          hit = secondTarget;
          drop();
        };
      }

      act(() => { startDrag(); });
      hit = target;

      const pending = new Map<number, FrameRequestCallback>();
      let nextFrame = 0;
      vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
        pending.set(++nextFrame, callback);
        return nextFrame;
      });
      vi.stubGlobal("cancelAnimationFrame", (frame: number) => pending.delete(frame));
      act(() => { drop(); });
      if (boundary === "frame") act(() => change());

      const pendingAtDrop = pending.size;
      act(() => {
        for (const [frame, callback] of pending) {
          pending.delete(frame);
          callback(16);
        }
      });

      expect(resolveConflict).toHaveBeenCalledTimes(secondTarget ? 2 : 1);
      expect(onTransfer).toHaveBeenCalledTimes(transfers);
      expect(onTransferRejected).not.toHaveBeenCalled();
      if (kind === "row") {
        expect(onAfterDragRow).toHaveBeenCalledWith(expect.objectContaining(
          transfers > 0 ? { result: "moved", reason: "drop" } : { result: "rejected", reason: "stale-target" },
        ));
      }
      expect(pendingAtDrop).toBe(frames);
      if (focus) {
        const expectedTarget = secondTarget ?? target;
        const focusTarget = kind === "row" ? expectedTarget : expectedTarget.querySelector('[data-testid="group-drag-handle-g"]');
        expect(document.activeElement).toBe(focusTarget);
      } else {
        expect(document.activeElement).toBe(document.body);
      }
    } finally {
      act(() => root.unmount());
      host.remove();
      if (point) Object.defineProperty(document, "elementFromPoint", point);
      else Reflect.deleteProperty(document, "elementFromPoint");
      vi.unstubAllGlobals();
    }
  });
});
