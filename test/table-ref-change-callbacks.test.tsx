// @vitest-environment jsdom
import { act, createRef, startTransition, Suspense, useCallback, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CominsTable, type CominsTableColumn, type CominsTableRef } from "../src";

type Row = { id: string; name: string };
const rows = [{ id: "a", name: "A" }, { id: "b", name: "B" }];
const columns: CominsTableColumn<Row>[] = [{ field: "name", label: "Name", sort: true }, { field: "id", label: "ID" }];
const getRowId = ({ id }: Row) => id;

const actions = {
  onChangeSelection: (handle: CominsTableRef<Row>) => handle.setSelectedRows([1]),
  onChangeSort: (handle: CominsTableRef<Row>) => handle.setSortState({ columnId: "name", direction: "desc" }),
  onChangeSortModel: (handle: CominsTableRef<Row>) => handle.setSortModel([{ columnId: "name", direction: "desc" }]),
  onChangeColumnLayout: (handle: CominsTableRef<Row>) => handle.setColumnLayout({ columns: {}, order: ["id", "name"] }),
};

beforeEach(() => vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true));
afterEach(() => vi.unstubAllGlobals());

for (const [callback, changeState] of Object.entries(actions)) {
  it.each(["add", "replace", "remove", "unchanged"] as const)("uses the committed %s after a callback-only update for " + callback, (operation) => {
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const calls: string[] = [];
    const attachments: Array<CominsTableRef<Row> | null> = [];
    const attach = (handle: CominsTableRef<Row> | null) => { attachments.push(handle); };
    const old = () => { calls.push("old"); };
    const next = () => { calls.push("new"); };
    const render = (handler?: () => void) => (
      <CominsTable columns={columns} data={rows} getRowId={getRowId} ref={attach} {...{ [callback]: handler }} />
    );

    try {
      act(() => root.render(render(operation === "add" ? undefined : old)));
      const original = attachments[0]!;
      act(() => root.render(render(operation === "unchanged" ? old : operation === "remove" ? undefined : next)));
      expect(attachments).toEqual([original]);
      expect(calls).toEqual([]);
      act(() => changeState(original));
      const expected = operation === "remove" ? [] : [operation === "unchanged" ? "old" : "new"];
      expect(calls).toEqual(expected);
    } finally {
      act(() => root.unmount());
      host.remove();
    }
  });
}

it("publishes callbacks before a replacement callback ref calls a handle method", () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const calls: string[] = [];
  const old = () => { calls.push("old"); };
  const next = () => { calls.push("new"); };
  const initialRef = () => {};
  let reentered = false;
  const nextRef = (handle: CominsTableRef<Row> | null) => {
    if (handle && !reentered) {
      reentered = true;
      handle.setSelectedRows([1]);
    }
  };

  try {
    act(() => root.render(<CominsTable columns={columns} data={rows} getRowId={getRowId} ref={initialRef} onChangeSelection={old} />));
    act(() => root.render(<CominsTable columns={columns} data={rows} getRowId={getRowId} ref={nextRef} onChangeSelection={next} />));
    expect(reentered).toBe(true);
    expect(calls).toEqual(["new"]);
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

it("keeps the committed callback while a replacement render is suspended", async () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const ref = createRef<CominsTableRef<Row>>();
  const calls: string[] = [];
  const old = () => { calls.push("old"); };
  const next = () => { calls.push("new"); };
  const never = new Promise<never>(() => {});
  let attempted = false;

  function Suspend(): never {
    attempted = true;
    throw never;
  }

  function render(suspended: boolean) {
    return (
      <Suspense fallback={<span>Pending</span>}>
        <CominsTable columns={columns} data={rows} getRowId={getRowId} ref={ref} onChangeSelection={suspended ? next : old} />
        {suspended && <Suspend />}
      </Suspense>
    );
  }

  try {
    await act(async () => root.render(render(false)));
    const original = ref.current;
    await act(async () => startTransition(() => root.render(render(true))));
    expect(attempted).toBe(true);
    expect(host.textContent).not.toContain("Pending");
    expect(ref.current).toBe(original);
    await act(async () => original!.setSelectedRows([1]));
    expect(calls).toEqual(["old"]);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it.each(["after commit", "layout cleanup", "callback ref detach"] as const)(
  "publishes live row selections through the latest callback when a saved method runs from %s",
  (boundary) => {
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const ref = createRef<CominsTableRef<Row>>();
    const originalCallback = vi.fn();
    const currentCallback = vi.fn();
    const replacement = [{ id: "c", name: "C" }, { id: "a", name: "Updated A" }];
    let selectFromPreviousView: CominsTableRef<Row>["setSelectedRows"] | undefined;

    function select() {
      const method = selectFromPreviousView;
      selectFromPreviousView = undefined;
      method?.([1, 0]);
    }

    function Cell({ value }: { value: string }) {
      const attach = useCallback((element: HTMLSpanElement | null) => {
        if (!element && value === "A" && boundary === "callback ref detach") select();
      }, [value]);
      useLayoutEffect(() => () => {
        if (value === "A" && boundary === "layout cleanup") select();
      }, [value]);
      return <span ref={attach}>{value}</span>;
    }

    const selectionColumns: CominsTableColumn<Row>[] = [{
      field: "name",
      label: "Name",
      cell: { renderer: ({ value }) => <Cell value={String(value)} /> },
    }];
    const view = (data: Row[], onChangeSelection: typeof currentCallback) => (
      <CominsTable
        columns={selectionColumns}
        data={data}
        getRowId={getRowId}
        ref={ref}
        onChangeSelection={onChangeSelection}
      />
    );

    try {
      act(() => root.render(view(rows, originalCallback)));
      selectFromPreviousView = ref.current!.setSelectedRows;
      act(() => root.render(view(replacement, currentCallback)));
      if (boundary === "after commit") act(select);

      // After the commit the indexes identify the rows on screen now, not those of the saved handle's render.
      const expected = boundary === "after commit" ? ["a", "c"] : ["a"];
      expect(ref.current!.getSelection().rowIds).toEqual(expected);
      expect(ref.current!.getSelectedRows()).toEqual(replacement.filter(({ id }) => expected.includes(id)));
      expect(originalCallback).not.toHaveBeenCalled();
      expect(currentCallback).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ rowIds: expected }));
    } finally {
      selectFromPreviousView = undefined;
      act(() => root.unmount());
      host.remove();
    }
  },
);
