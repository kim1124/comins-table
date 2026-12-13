// @vitest-environment jsdom
import { act, createRef } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { CominsTable, type CominsTableRef } from "../src";

it("retires copied table handles and methods when their table unmounts", async () => {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  type Row = { id: string; name: string };
  const ref = createRef<CominsTableRef<Row>>();
  const table = (column: keyof Row) => (
    <CominsTable columns={[{ field: column }]} data={[{ id: "r1", name: "Ada" }]} ref={ref} />
  );
  let mounted = false;
  try {
    act(() => root.render(table("name")));
    mounted = true;
    const first = ref.current!;
    const copiedLayout = first.getColumnLayout;
    expect(copiedLayout().order).toEqual(["name"]);

    act(() => root.render(table("id")));
    const latest = ref.current!;
    expect(latest.getColumnLayout().order).toEqual(["id"]);
    expect(copiedLayout().order).toEqual(["name"]);

    act(() => root.unmount());
    mounted = false;
    expect(ref.current).toBeNull();
    expect(copiedLayout()).toEqual({ columns: {}, order: [] });
    expect(latest.getColumnLayout()).toEqual({ columns: {}, order: [] });
    expect(first.getSelection()).toEqual({ cell: null, range: null, rowIds: [] });
    await expect(latest.copySelection()).resolves.toBeNull();
  } finally {
    if (mounted) act(() => root.unmount());
    container.remove();
  }
});
