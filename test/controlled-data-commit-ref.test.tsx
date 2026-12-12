// @vitest-environment jsdom
import { act, createRef, useCallback, useLayoutEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { CominsTable, type CominsTableColumn, type CominsTableRef } from "../src";

it("gives a custom cell layout effect the selected row from its current DOM commit", () => {
  type Row = { id: string; name: string };
  const initial = [{ id: "a", name: "Alpha" }, { id: "b", name: "Beta" }];
  const replacement = [{ id: "a", name: "Updated Alpha" }, initial[1]!];
  const getRowId = (row: Row) => row.id;
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const ref = createRef<CominsTableRef<Row>>();
  let published: CominsTableRef<Row> | null = null;
  const reads: Array<{ displayed: string | null; selected: string[] | undefined }> = [];

  function NameCell({ value }: { value: string }) {
    const label = useRef<HTMLSpanElement>(null);
    useLayoutEffect(() => {
      if (value === "Updated Alpha") {
        reads.push({
          displayed: label.current?.textContent ?? null,
          selected: published?.getSelectedRows().map(row => row.name),
        });
      }
    }, [value]);
    return <span ref={label}>{value}</span>;
  }

  const columns: CominsTableColumn<Row>[] = [
    { field: "name", cell: { renderer: ({ value }) => <NameCell value={String(value)} /> } },
  ];
  const render = (rows: Row[]) => <CominsTable columns={columns} data={rows} getRowId={getRowId} ref={ref} />;

  try {
    act(() => root.render(render(initial)));
    published = ref.current;
    act(() => published!.setSelectedRows([0]));
    expect(published?.getSelectedRows()).toEqual([initial[0]]);
    act(() => root.render(render(replacement)));
    expect(reads).toEqual([{ displayed: "Updated Alpha", selected: ["Updated Alpha"] }]);
  } finally {
    act(() => root.unmount());
    container.remove();
  }
});

it.each(["layout cleanup", "ref detach"] as const)(
  "keeps committed replacement rows when a custom cell changes selection from its %s",
  (source) => {
    type Row = { id: string; name: string };
    const initial = [{ id: "a", name: "Alpha" }, { id: "b", name: "Beta" }];
    const replacement = [{ id: "a", name: "Updated Alpha" }, { id: "b", name: "Updated Beta" }];
    const getRowId = (row: Row) => row.id;
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    const ref = createRef<CominsTableRef<Row>>();
    let published: CominsTableRef<Row> | null = null;
    let selectedInCleanup = false;

    function selectAfterDetach(value: string) {
      if (value === "Alpha" && !selectedInCleanup && published) {
        selectedInCleanup = true;
        published.setSelectedRows([1]);
      }
    }

    function NameCell({ value }: { value: string }) {
      useLayoutEffect(() => () => {
        if (source === "layout cleanup") selectAfterDetach(value);
      }, [value]);
      const attach = useCallback((node: HTMLSpanElement | null) => {
        if (node === null && source === "ref detach") selectAfterDetach(value);
      }, [value]);
      return <span ref={attach}>{value}</span>;
    }

    const columns: CominsTableColumn<Row>[] = [
      { field: "name", cell: { renderer: ({ value }) => <NameCell value={String(value)} /> } },
    ];
    const render = (rows: Row[]) => <CominsTable columns={columns} data={rows} getRowId={getRowId} ref={ref} />;
    const readRows = () => [...container.querySelectorAll("tbody tr[data-comins-row-data-index]")]
      .map(row => row.textContent.trim());

    try {
      act(() => root.render(render(initial)));
      published = ref.current;
      act(() => published!.setSelectedRows([0]));
      act(() => root.render(render(replacement)));
      expect(selectedInCleanup).toBe(true);
      expect(readRows()).toEqual(["Updated Alpha", "Updated Beta"]);
      expect(published?.getSelectedRows()).toEqual([replacement[1]]);
      act(() => root.render(render(replacement)));
      expect(readRows()).toEqual(["Updated Alpha", "Updated Beta"]);
      expect(published?.getSelection().rowIds).toEqual(["b"]);
    } finally {
      act(() => root.unmount());
      container.remove();
    }
  },
);
