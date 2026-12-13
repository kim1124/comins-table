// @vitest-environment jsdom
import { act, createRef } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { CominsTable, type CominsTableRef } from "../src";

it("preserves selection, rendered values and propagation with mouse callbacks", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const data = [{ id: 7, name: "rendered", count: 20 }];
  type Row = typeof data[number];
  const ref = createRef<CominsTableRef<Row>>();
  const columns = [{ field: "name" }, { field: "count" }];
  const onClickRow = vi.fn();
  const onContextMenuRow = vi.fn();
  const onClickCell = vi.fn();
  const onContextMenuCell = vi.fn();

  function render(withCallbacks: boolean) {
    act(() => root.render(<CominsTable
      columns={columns} data={data} ref={ref} cellSelection getRowId={row => row.id}
      onClickRow={onClickRow} onContextMenuRow={onContextMenuRow}
      onClickCell={withCallbacks ? onClickCell : undefined}
      onContextMenuCell={withCallbacks ? onContextMenuCell : undefined}
    />));
    return Array.from(host.querySelectorAll<HTMLTableCellElement>(".comins-table__body-table td"));
  }

  function send(target: HTMLTableCellElement, name: "click" | "contextmenu") {
    act(() => target.dispatchEvent(new MouseEvent(name, { bubbles: true, cancelable: true, button: name === "click" ? 0 : 2 })));
  }

  try {
    let [name, count] = render(false);
    send(count!, "click");
    expect(ref.current!.getSelection().cell).toEqual({ rowId: 7, columnId: "count" });
    send(name!, "contextmenu");
    expect(ref.current!.getSelection().cell).toEqual({ rowId: 7, columnId: "name" });
    expect(onClickRow).toHaveBeenCalledTimes(1);
    expect(onContextMenuRow).toHaveBeenCalledTimes(1);

    [name, count] = render(true);
    data[0]!.name = "mutated after render";
    send(name!, "click");
    send(name!, "contextmenu");
    expect(onClickCell.mock.calls[0]![0].value).toBe("rendered");
    expect(onContextMenuCell.mock.calls[0]![0].value).toBe("mutated after render");
    expect(onClickRow).toHaveBeenCalledTimes(1);
    expect(onContextMenuRow).toHaveBeenCalledTimes(1);
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
