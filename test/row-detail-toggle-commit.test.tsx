// @vitest-environment jsdom
import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { act, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { CominsTable, type CominsTableColumn } from "../src";

type Row = { id: string; name: string };
const getRowId = (row: Row) => row.id;
const rowDetail = { render: ({ row }: { row: { data: Row } }) => row.data.name };

it("releases previous Table props while the first Row Detail handler stays reachable", () => {
  const fixture = resolve(dirname(fileURLToPath(import.meta.url)), "fixtures/row-detail-toggle-lifetime.mjs");
  execFileSync(process.execPath, ["--expose-gc", fixture], {
    env: { ...process.env, NODE_ENV: "production" },
    timeout: 10_000,
  });
}, 15_000);

it("uses the current Row Detail callback and expanded rows from a cell layout effect", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const first = vi.fn();
  const second = vi.fn();

  function PressFromLayout({ revision }: { revision: string }) {
    const anchor = useRef<HTMLSpanElement>(null);
    useLayoutEffect(() => {
      const toggle = anchor.current?.closest("td")?.querySelector<HTMLButtonElement>(".comins-row-detail-expander");
      expect(toggle).toBeInstanceOf(HTMLButtonElement);
      toggle!.click();
    }, [revision]);
    return <span ref={anchor}>{revision}</span>;
  }

  const columns: CominsTableColumn<Row>[] = [
    { field: "name", label: "Name", cell: { render: ({ row }) => <PressFromLayout revision={row.data.name} /> } },
  ];

  try {
    act(() => root.render(<CominsTable columns={columns} data={[{ id: "a", name: "initial" }]} getRowId={getRowId}
      rowDetail={rowDetail} expandedRowIds={["keep"]} onChangeExpandedRowIds={first} />));
    act(() => root.render(<CominsTable columns={columns} data={[{ id: "a", name: "updated" }]} getRowId={getRowId}
      rowDetail={rowDetail} expandedRowIds={["keep", "a"]} onChangeExpandedRowIds={second} />));
    expect(first.mock.calls).toEqual([[["keep", "a"]]]);
    expect(second.mock.calls).toEqual([[["keep"]]]);
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("keeps the focused draft and drag handle when Row Detail is enabled and disabled", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);

  function Editor() {
    const [draft, setDraft] = useState("");
    return <input aria-label="Draft" value={draft} data-draft={draft} onChange={event => setDraft(event.currentTarget.value)} />;
  }

  const data = [{ id: "a", name: "Alpha" }];
  const columns: CominsTableColumn<Row>[] = [{ field: "name", label: "Name", cell: { render: () => <Editor /> } }];
  const rowProps = { draggable: true };
  const render = (enabled: boolean) => act(() => root.render(<CominsTable columns={columns} data={data} getRowId={getRowId}
    rowProps={rowProps} rowDetail={enabled ? rowDetail : undefined} />));

  try {
    render(false);
    const input = host.querySelector("input")!;
    const drag = host.querySelector("[data-testid='row-drag-handle-a']");
    const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    expect(drag).not.toBeNull();
    for (const [enabled, text] of [[true, "unsaved-on"], [false, "unsaved-off"]] as const) {
      input.focus();
      act(() => {
        valueSetter.call(input, text);
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
      expect(input.dataset.draft).toBe(text);
      render(enabled);
      expect(host.querySelector("input")).toBe(input);
      expect(host.querySelector("[data-testid='row-drag-handle-a']")).toBe(drag);
      expect(Boolean(host.querySelector("[data-testid='row-detail-toggle-a']"))).toBe(enabled);
      expect(document.activeElement).toBe(input);
      expect(input.value).toBe(text);
      expect(input.dataset.draft).toBe(text);
    }
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
