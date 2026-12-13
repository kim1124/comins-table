// @vitest-environment jsdom
import { act, StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { CominsTable } from "../src";

vi.mock("react", async importOriginal => {
  const actual = await importOriginal<typeof import("react")>();
  return { ...actual, useEffect: vi.fn(actual.useEffect) };
});

it("omits the custom header cache publication effect from the built-in header path", () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const previous = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const onEffect = vi.mocked(useEffect);
  onEffect.mockClear();
  try {
    act(() => root.render(<CominsTable
      columnGroups={[{ id: "one", label: "Group", children: ["name", "age"] }]}
      columns={[{ field: "name", label: "Name" }, { field: "age", label: "Age", sort: true }]}
      data={[{ age: 24, name: "Ada" }]}
    />));
    expect(host.querySelectorAll("thead th")).toHaveLength(3);
    expect(host.querySelector("tbody td")?.textContent).toContain("Ada");
    const publications = onEffect.mock.calls.filter(([effect]) => String(effect).includes("headerRendererBodyRef.current"));
    expect(publications).toHaveLength(0);
  } finally {
    act(() => root.unmount());
    host.remove();
    globalThis.IS_REACT_ACT_ENVIRONMENT = previous;
  }
});

it("publishes the cache while a custom renderer is mounted and removes the owner with the renderer", () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const previous = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const onEffect = vi.mocked(useEffect);
  const data = [{ name: "Ada" }];
  const render = (custom: boolean) => act(() => root.render(<StrictMode><CominsTable
    columns={[{ field: "name", label: "Name", header: custom ? { render: () => <button>Custom header</button> } : undefined }]}
    data={data}
  /></StrictMode>));
  const publications = () => onEffect.mock.calls.filter(([effect]) => String(effect).includes("headerRendererBodyRef.current"));
  try {
    render(false);
    const header = host.querySelector("thead th");
    expect(header?.textContent).toContain("Name");
    onEffect.mockClear();
    render(true);
    expect(host.querySelector("thead th")).toBe(header);
    expect(header?.querySelector("button")?.textContent).toBe("Custom header");
    const publishedCacheRef = publications().at(-1)?.[1]?.[1] as { current: ReadonlyMap<string, unknown> | null } | undefined;
    expect(publishedCacheRef?.current?.size).toBe(1);
    render(false);
    expect(host.querySelector("thead th")).toBe(header);
    expect(header?.querySelector("button")).toBeNull();
    expect(publishedCacheRef?.current).toBeNull();

    onEffect.mockClear();
    render(false);
    expect(publications()).toHaveLength(0);
  } finally {
    act(() => root.unmount());
    host.remove();
    globalThis.IS_REACT_ACT_ENVIRONMENT = previous;
  }
});
