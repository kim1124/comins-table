// @vitest-environment jsdom
import { act, createRef, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { CominsTable, type CominsCellEventPayload, type CominsTableRef } from "../src";

it("routes keyboard events by row and column after columns are reordered", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const data = [
    { id: 1, name: "numeric", count: 10 },
    { id: "1", name: "textual", count: 20 },
  ];
  type Row = typeof data[number];
  const ref = createRef<CominsTableRef<Row>>();
  const record = vi.fn<(payload: CominsCellEventPayload<Row, unknown, ReactKeyboardEvent<HTMLTableCellElement>>) => void>();
  const getRowId = (row: Row) => row.id;
  try {
    act(() => root.render(<CominsTable
      columns={[{ field: "name" }, { field: "count", cell: { props: { disabled: ({ row }) => row.id === "1" } } }]}
      data={data} getRowId={getRowId} onKeyDownCell={record} ref={ref}
    />));
    act(() => ref.current!.setColumnLayout({ order: ["count", "name"] }));
    const body = host.querySelector(".comins-table__body-table tbody")!;
    const [first, second] = Array.from(body.querySelectorAll("tr"));
    const [firstCount, firstName] = Array.from(first!.cells);
    const [secondCount, secondName] = Array.from(second!.cells);
    const send = (cell: HTMLTableCellElement) => {
      const event = new KeyboardEvent("keydown", { key: "F2", bubbles: true, cancelable: true });
      act(() => cell.dispatchEvent(event));
      return event;
    };
    send(firstCount!);
    send(secondName!);
    expect(send(secondCount!).defaultPrevented).toBe(true);
    expect(record.mock.calls.map(([payload]) => [payload.row.id, payload.column.id, payload.column.index, payload.value]))
      .toEqual([[1, "count", 0, 10], ["1", "name", 1, "textual"]]);
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
