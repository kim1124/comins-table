// @vitest-environment jsdom
import { act, Activity, StrictMode, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { CominsTable, createCominsTableTransferCoordinator } from "../src";

type Row = { id: string; name: string };
const sourceRows = [{ id: "shared", name: "Source" }];
const targetRows = [{ id: "shared", name: "Target" }];
const columns = [{ field: "name" }];
const getRowId = (row: Row) => row.id;
const feedbackDuration = 9_000;

it.each([
  "remove source",
  "remove target",
  "hide target",
  "change target scope",
  "remove target while reading duration",
  "remove source while resolving conflict",
] as const)("skips stale rejection feedback when consumer code does %s", (scenario) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const onTransfer = vi.fn();
  const onTransferRejected = vi.fn();
  const onAfterDragRow = vi.fn();
  const onRender = vi.fn();
  const coordinator = createCominsTableTransferCoordinator<Row>({ onTransfer, onTransferRejected });
  const point = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
  const timers = vi.spyOn(window, "setTimeout");
  const feedbackTimers = () => timers.mock.calls.flatMap(([, delay], index) =>
    delay === feedbackDuration ? [timers.mock.results[index]] : [],
  );

  function Example() {
    const [changed, setChanged] = useState(false);
    const applyChange = () => flushSync(() => setChanged(true));
    const sourceRemoved = changed && (scenario === "remove source" || scenario === "remove source while resolving conflict");
    const targetRemoved = changed && (scenario === "remove target" || scenario === "remove target while reading duration");
    return (
      <>
        {!sourceRemoved && (
          <CominsTable columns={columns} data={sourceRows} getRowId={getRowId}
            data-testid="source" rowProps={{ draggable: true }} onAfterDragRow={onAfterDragRow}
            tableTransfer={{ coordinator, scope: "test", tableId: "source" }} />
        )}
        {!targetRemoved && (
          <Activity mode={changed && scenario === "hide target" ? "hidden" : "visible"}>
            <CominsTable columns={columns} data={targetRows} getRowId={getRowId}
              data-testid="target"
              tableTransfer={{
                coordinator, scope: changed && scenario === "change target scope" ? "other" : "test", tableId: "target",
                resolveConflict: () => {
                  if (scenario === "remove source while resolving conflict") applyChange();
                  return "reject";
                },
                rejectionFeedback: {
                  get duration() {
                    if (scenario === "remove target while reading duration") applyChange();
                    return feedbackDuration;
                  },
                  tooltip: {
                    render: () => {
                      onRender();
                      if (scenario !== "remove target while reading duration" &&
                          scenario !== "remove source while resolving conflict") applyChange();
                      return "Duplicate";
                    },
                  },
                },
              }} />
          </Activity>
        )}
      </>
    );
  }

  try {
    act(() => root.render(<StrictMode><Example /></StrictMode>));
    const sourceHandle = host.querySelector<HTMLElement>('[data-testid="source"] [data-testid="row-drag-handle-shared"]')!;
    const targetRow = host.querySelector<HTMLElement>('[data-testid="target"] [data-testid="row-shared"]')!;
    const targetRoot = targetRow.closest("[data-comins-table-instance-id]")!;
    Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => targetRow });

    act(() => sourceHandle.dispatchEvent(new MouseEvent("pointerdown", {
      bubbles: true, cancelable: true, button: 0, buttons: 1,
    })));
    act(() => window.dispatchEvent(new MouseEvent("pointerup", {
      bubbles: true, cancelable: true, button: 0,
    })));

    expect(onRender).toHaveBeenCalledOnce();
    expect(onTransfer).not.toHaveBeenCalled();
    expect(onTransferRejected).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      kind: "row", reason: "duplicate-id", sourceTableId: "source", targetTableId: "target",
    }));
    expect(onAfterDragRow).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      result: "rejected", reason: "duplicate-id",
    }));
    expect(feedbackTimers()).toHaveLength(0);
    expect(targetRoot.hasAttribute("data-comins-transfer-rejected")).toBe(false);
    expect(document.querySelector('[data-testid="transfer-rejection-tooltip"]')).toBeNull();
  } finally {
    for (const timer of feedbackTimers()) {
      if (timer?.type === "return") window.clearTimeout(timer.value);
    }
    act(() => root.unmount());
    host.remove();
    if (point) Object.defineProperty(document, "elementFromPoint", point);
    else Reflect.deleteProperty(document, "elementFromPoint");
    timers.mockRestore();
    vi.unstubAllGlobals();
  }
});

it("keeps only the displayed rejection timer when a renderer triggers another rejection", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const onTransfer = vi.fn();
  const onTransferRejected = vi.fn();
  const onAfterDragRow = vi.fn();
  const coordinator = createCominsTableTransferCoordinator<Row>({ onTransfer, onTransferRejected });
  const point = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
  const setTimer = vi.spyOn(window, "setTimeout");
  const clearTimer = vi.spyOn(window, "clearTimeout");
  const feedbackIds = () => setTimer.mock.calls.flatMap(([, delay], index) => {
    const result = setTimer.mock.results[index];
    return delay === feedbackDuration && result?.type === "return" ? [result.value] : [];
  });
  const liveFeedbackIds = () => feedbackIds().filter(id =>
    !clearTimer.mock.calls.some(([cleared]) => cleared === id),
  );

  let sourceHandle: HTMLElement;
  let triggeredNestedRejection = false;
  const rejectMove = () => {
    sourceHandle.dispatchEvent(new MouseEvent("pointerdown", {
      bubbles: true, cancelable: true, button: 0, buttons: 1,
    }));
    window.dispatchEvent(new MouseEvent("pointerup", {
      bubbles: true, cancelable: true, button: 0,
    }));
  };

  try {
    act(() => root.render(
      <StrictMode>
        <CominsTable columns={columns} data={sourceRows} getRowId={getRowId}
          data-testid="source" rowProps={{ draggable: true }} onAfterDragRow={onAfterDragRow}
          tableTransfer={{ coordinator, scope: "test", tableId: "source" }} />
        <CominsTable columns={columns} data={targetRows} getRowId={getRowId}
          data-testid="target"
          tableTransfer={{
            coordinator, scope: "test", tableId: "target",
            rejectionFeedback: {
              duration: feedbackDuration,
              tooltip: {
                render: () => {
                  if (triggeredNestedRejection) return "Nested rejection";
                  triggeredNestedRejection = true;
                  rejectMove();
                  return "Outer rejection";
                },
              },
            },
          }} />
      </StrictMode>,
    ));
    sourceHandle = host.querySelector<HTMLElement>('[data-testid="source"] [data-testid="row-drag-handle-shared"]')!;
    const target = host.querySelector<HTMLElement>('[data-testid="target"] [data-testid="row-shared"]')!;
    Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => target });
    act(rejectMove);

    expect(onTransfer).not.toHaveBeenCalled();
    expect(onTransferRejected).toHaveBeenCalledTimes(2);
    expect(onAfterDragRow).toHaveBeenCalledTimes(2);
    expect(document.querySelector('[data-testid="transfer-rejection-tooltip"]')?.textContent).toContain("Outer rejection");
    expect(liveFeedbackIds()).toHaveLength(1);

    act(() => root.render(null));
    expect(liveFeedbackIds()).toHaveLength(0);
    expect(document.querySelector('[data-testid="transfer-rejection-tooltip"]')).toBeNull();
  } finally {
    for (const id of liveFeedbackIds()) window.clearTimeout(id);
    act(() => root.unmount());
    host.remove();
    if (point) Object.defineProperty(document, "elementFromPoint", point);
    else Reflect.deleteProperty(document, "elementFromPoint");
    clearTimer.mockRestore();
    setTimer.mockRestore();
    vi.unstubAllGlobals();
  }
});
