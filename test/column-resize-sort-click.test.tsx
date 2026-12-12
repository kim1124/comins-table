// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { CominsTable } from "../src";

const rows = [{ id: "a", name: "First" }];
const columns = [{ field: "name" as const, width: 100, minWidth: 80, sort: true as const }];

it("does not sort when a resize ends on its own header past the minimum width", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const onChangeSort = vi.fn();
  const fire = (target: EventTarget, type: string, clientX: number) => act(() => {
    target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX }));
  });
  try {
    act(() => root.render(<CominsTable columns={columns} data={rows} getRowId={row => row.id} onChangeSort={onChangeSort} />));
    const header = host.querySelector('[data-testid="header-name"]')!;
    fire(host.querySelector('[data-testid="resize-name"]')!, "pointerdown", 100);
    fire(window, "pointermove", 10);
    // The handle stops at the minimum width, so the pointer is released over the header.
    fire(header, "pointerup", 10);
    fire(header, "click", 10);
    expect(onChangeSort).not.toHaveBeenCalled();

    act(() => { vi.runAllTimers(); });
    fire(header, "click", 10);
    expect(onChangeSort).toHaveBeenCalledOnce();
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
