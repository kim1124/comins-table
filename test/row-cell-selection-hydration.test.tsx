// @vitest-environment jsdom
import { act, createRef } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { CominsTable, type CominsTableRef } from "../src";

it("keeps canonical column IDs when the HTML parser normalizes cell attributes", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const data = [{ id: 1, name: "Ada", count: 12 }];
  const ref = createRef<CominsTableRef<typeof data[number]>>();
  const onKeyDownCell = vi.fn();
  const nameId = "name\rlegacy";
  const countId = "count\rlegacy";
  const table = <CominsTable
    columns={[{ field: "name", id: nameId }, { field: "count", id: countId }]}
    data={data} getRowId={row => row.id} cellSelection ref={ref} onKeyDownCell={onKeyDownCell}
  />;
  let root: ReturnType<typeof hydrateRoot> | undefined;
  try {
    host.innerHTML = renderToString(table);
    await act(async () => { root = hydrateRoot(host, table); });
    const [name, count] = Array.from(host.querySelectorAll<HTMLTableCellElement>(".comins-table__body-table td"));
    expect(name!.dataset.cominsCellColumnId).toBe("name\nlegacy");
    act(() => name!.dispatchEvent(new KeyboardEvent("keydown", { key: "F2", bubbles: true })));
    expect.soft(onKeyDownCell.mock.calls.map(([payload]) => payload.column.id)).toEqual([nameId]);
    act(() => name!.click());
    expect.soft(ref.current!.getSelection().cell).toEqual({ rowId: 1, columnId: nameId });
    act(() => count!.dispatchEvent(new MouseEvent("contextmenu", { button: 2, bubbles: true, cancelable: true })));
    expect.soft(ref.current!.getSelection().cell).toEqual({ rowId: 1, columnId: countId });
  } finally {
    if (root) await act(async () => root?.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
