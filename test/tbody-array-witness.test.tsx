// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { CominsTable } from "../src";

it("passes tbody sibling rows directly and preserves the data row through page loading", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const columns = [{ field: "name" as const }];
  const data = [{ id: 1, name: "Ada" }];
  const getRowId = (row: typeof data[number]) => row.id;
  const render = (loadingMore: boolean) => act(() => root.render(
    <CominsTable columns={columns} data={data} getRowId={getRowId} infiniteScroll hasMoreRows loadingMore={loadingMore} />,
  ));
  try {
    render(false);
    const body = host.querySelector(".comins-table__body-table tbody")!;
    const row = body.querySelector('[data-testid="row-1"]')!;
    expect(row).not.toBeNull();
    render(true);
    expect(body.querySelector('[data-testid="row-1"]')).toBe(row);
    expect(body.querySelector('[data-testid="data-table-infinite-loading-row"]')).not.toBeNull();
    const reactProps = Object.keys(body).find(key => key.startsWith("__reactProps$"))!;
    const children = (Reflect.get(body, reactProps) as { children: unknown[] }).children;
    expect(children.some(Array.isArray)).toBe(false);
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
