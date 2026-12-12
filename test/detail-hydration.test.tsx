// @vitest-environment jsdom
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { expect, it, vi } from "vitest";

import { CominsTable } from "../src";

it("keeps Row Detail controls unique and stable across hydration", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const data = [
    { id: 7, name: "number" },
    { id: "7", name: "string" },
    { id: "a? b%한", name: "escaped" },
  ];
  const columns = [{ field: "name" as const }];
  const identifierPrefix = "same-row-";

  function Sample() {
    return (
      <>
        {[0, 1].map(index => (
          <CominsTable
            key={index}
            columns={columns}
            data={data}
            getRowId={row => row.id}
            expandedRowIds={data.map(row => row.id)}
            onChangeExpandedRowIds={() => undefined}
            rowDetail={{ render: ({ row }) => <div>{row.data.name} detail</div> }}
          />
        ))}
      </>
    );
  }

  const host = document.createElement("div");
  document.body.append(host);
  let root: ReturnType<typeof hydrateRoot> | undefined;

  try {
    host.innerHTML = renderToString(<Sample />, { identifierPrefix });
    const readControls = () => Array.from(
      host.querySelectorAll<HTMLButtonElement>("button.comins-row-detail-expander"),
      button => ({
        id: button.id,
        controls: button.getAttribute("aria-controls"),
        table: button.closest("[data-comins-table-instance-id]"),
      }),
    );

    const initial = readControls();
    expect(initial).toHaveLength(6);
    expect(new Set(initial.flatMap(({ id, controls }) => [id, controls])).size).toBe(12);
    for (const { id, controls, table } of initial) {
      expect(controls).toBeTruthy();
      const detail = document.getElementById(controls!);
      expect(table?.contains(detail)).toBe(true);
      expect(detail?.getAttribute("aria-labelledby")).toBe(id);
    }

    const onRecoverableError = vi.fn();
    await act(async () => {
      root = hydrateRoot(host, <Sample />, { identifierPrefix, onRecoverableError });
    });
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(readControls()).toEqual(initial);
  } finally {
    if (root) await act(async () => root?.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
