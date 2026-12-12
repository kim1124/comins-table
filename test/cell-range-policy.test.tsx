// @vitest-environment jsdom
import { act, Activity, createRef, StrictMode, useLayoutEffect, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { CominsTable, createCominsViewportData, type CominsSelectionState, type CominsTableRef } from "../src";

const columns = [{ field: "name" }, { field: "score" }];
const remaining = [columns[1]!];
const data = [{ id: "a", name: "A", score: 1 }, { id: "b", name: "B", score: 2 }];
type Row = (typeof data)[number];
const getRowId = (row: Row) => row.id;
const thirdRow: Row = { id: "c", name: "C", score: 3 };
const viewportRows = [...data, thirdRow, { id: "d", name: "D", score: 4 }];
const viewportDatasource = { revision: "range-policy" };

function createViewportData(loadedIndexes: readonly number[], rowCount = 3) {
  return {
    ...createCominsViewportData<Row>({ revision: viewportDatasource.revision, rowCount, blockSize: 1, cacheSize: rowCount }),
    blocks: loadedIndexes.map(index => ({ startIndex: index, rows: [viewportRows[index]!] })),
  };
}

function sendPointer(target: EventTarget, type: string) {
  act(() => target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons: 1 })));
}

function restoreElementFromPoint(descriptor: PropertyDescriptor | undefined) {
  if (descriptor) Object.defineProperty(document, "elementFromPoint", descriptor);
  else Reflect.deleteProperty(document, "elementFromPoint");
}
const sourceCell = '[data-testid="cell-a-name"]';
const targetCell = '[data-testid="cell-b-score"]';

it.each(["remove column", "disable selection", "disable cells"] as const)(
  "does not publish a stale cell range when focus handlers %s",
  boundary => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const onSelect = vi.fn<(value: CominsSelectionState) => void>();
    const onFocus = vi.fn();
    const originalPoint = Object.getOwnPropertyDescriptor(document, "elementFromPoint");

    function App() {
      const [changed, setChanged] = useState(false);
      return <div onFocus={() => {
        onFocus();
        flushSync(() => setChanged(true));
      }}>
        <CominsTable
          columns={changed && boundary === "remove column" ? remaining : columns}
          data={data}
          cellSelection={!(changed && boundary === "disable selection")}
          getRowId={getRowId}
          rowProps={{ disabled: changed && boundary === "disable cells" }}
          onChangeSelection={onSelect}
        />
      </div>;
    }

    try {
      act(() => root.render(<StrictMode><App /></StrictMode>));
      const cell = host.querySelector<HTMLElement>(sourceCell)!;
      sendPointer(cell, "pointerdown");
      expect(onFocus).toHaveBeenCalledOnce();
      if (boundary === "remove column") expect(cell.isConnected).toBe(false);
      Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => host.querySelector(targetCell) });
      sendPointer(window, "pointermove");
      expect(onSelect.mock.calls.flatMap(([selection]) => selection.range ? [selection.range] : [])).toEqual([]);
    } finally {
      act(() => window.dispatchEvent(new MouseEvent("pointercancel")));
      act(() => root.unmount());
      restoreElementFromPoint(originalPoint);
      host.remove();
      vi.unstubAllGlobals();
    }
  },
);

it.each([
  { action: "unloads the middle row", initial: [0, 1, 2], changed: [0, 2], expectedFocus: null },
  { action: "loads the middle row", initial: [0, 2], changed: [0, 1, 2], expectedFocus: "c" },
])("uses the committed Viewport rows and indices when it $action during a range gesture", ({
  initial, changed, expectedFocus,
}) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const tableRef = createRef<CominsTableRef<Row>>();
  const onSelection = vi.fn<(selection: CominsSelectionState) => void>();
  const onViewportRequest = vi.fn();
  const originalPoint = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
  const render = (indexes: readonly number[]) => act(() => root.render(
    <StrictMode>
      <CominsTable
        ref={tableRef}
        columns={columns}
        getRowId={getRowId}
        data={createViewportData(indexes)}
        viewportDatasource={viewportDatasource}
        onViewportRequest={onViewportRequest}
        onChangeSelection={onSelection}
      />
    </StrictMode>,
  ));

  try {
    render(initial);
    sendPointer(host.querySelector(sourceCell)!, "pointerdown");
    render(changed);
    Object.defineProperty(document, "elementFromPoint", {
      configurable: true,
      value: () => host.querySelector('[data-testid="cell-c-name"]'),
    });
    sendPointer(window, "pointermove");
    const expectedRange = expectedFocus === null ? null : {
      anchor: { columnId: "name", rowId: "a" },
      focus: { columnId: "name", rowId: expectedFocus },
    };
    const changes = onSelection.mock.calls.flatMap(([selection]) => selection.range ? [selection.range] : []);
    expect(changes).toEqual(expectedRange === null ? [] : [expectedRange]);
    expect(tableRef.current?.getSelection().range).toEqual(expectedRange);
  } finally {
    act(() => root.unmount());
    restoreElementFromPoint(originalPoint);
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("does not resume a range gesture after an Activity disconnect", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const onSelection = vi.fn<(selection: CominsSelectionState) => void>();
  const render = (mode: "visible" | "hidden") => act(() => root.render(
    <StrictMode>
      <Activity mode={mode}>
        <CominsTable columns={columns} getRowId={getRowId} data={data} onChangeSelection={onSelection} />
      </Activity>
    </StrictMode>,
  ));

  try {
    render("visible");
    sendPointer(host.querySelector(sourceCell)!, "pointerdown");
    render("hidden");
    render("visible");
    sendPointer(host.querySelector(targetCell)!, "pointermove");
    expect(onSelection.mock.calls.flatMap(([selection]) => selection.range ? [selection.range] : [])).toEqual([]);
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("does not publish a range during a Viewport commit before its row IDs reconcile", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const onSelection = vi.fn<(selection: CominsSelectionState) => void>();
  const onViewportRequest = vi.fn();
  const originalPoint = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
  const initialData = createViewportData([0, 1, 3], 4);
  const nextData = createViewportData([0, 2, 3], 4);
  const onIntermediateMove = vi.fn();

  function App({ changed }: { changed: boolean }) {
    useLayoutEffect(() => {
      if (!changed) return;
      onIntermediateMove();
      window.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, buttons: 1 }));
    }, [changed]);

    return (
      <CominsTable
        columns={columns}
        getRowId={getRowId}
        data={changed ? nextData : initialData}
        viewportDatasource={viewportDatasource}
        onViewportRequest={onViewportRequest}
        onChangeSelection={onSelection}
      />
    );
  }

  try {
    act(() => root.render(<App changed={false} />));
    sendPointer(host.querySelector('[data-testid="cell-b-name"]')!, "pointerdown");
    Object.defineProperty(document, "elementFromPoint", {
      configurable: true,
      value: () => host.querySelector('[data-testid="cell-d-name"]'),
    });
    act(() => root.render(<App changed />));
    expect(onIntermediateMove).toHaveBeenCalledOnce();
    expect(onSelection.mock.calls.flatMap(([selection]) => selection.range ? [selection.range] : [])).toEqual([]);
  } finally {
    act(() => root.unmount());
    restoreElementFromPoint(originalPoint);
    host.remove();
    vi.unstubAllGlobals();
  }
});
