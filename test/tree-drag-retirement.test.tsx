// @vitest-environment jsdom
import { act, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { CominsTable } from "../src";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const handleSelector = '[data-testid="row-drag-handle-a"]';
const data = [{ item: { id: "a", title: "First" } }, { item: { id: "b", title: "Second" } }];
const columns = [{ field: "title" as const, label: "Title" }];
const treeRowDrag = {};
const getRowId = (row: { id: string }) => row.id;

it.each([
  ["keyboard", "unmount"],
  ["keyboard", "disable"],
  ["pointer", "unmount"],
  ["pointer", "disable"],
] as const)("does not start a %s drag when onBeforeRowDrag synchronously triggers %s", (input, mode) => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const before = vi.fn();
  const after = vi.fn();
  const onChangeData = vi.fn();

  function Probe() {
    const [active, setActive] = useState(true);
    if (!active && mode === "unmount") return null;
    return (
      <CominsTable
        tree
        data={data}
        columns={columns}
        getRowId={getRowId}
        onChangeData={onChangeData}
        treeRowDrag={active ? treeRowDrag : undefined}
        onAfterDragRow={after}
        onBeforeRowDrag={() => {
          before();
          flushSync(() => setActive(false));
        }}
      />
    );
  }

  act(() => root.render(<Probe />));
  const handle = host.querySelector<HTMLButtonElement>(handleSelector);
  const adds = vi.spyOn(window, "addEventListener");
  const gestureListeners = () => adds.mock.calls.filter(([type]) =>
    ["keydown", "blur", "pointermove", "pointerup", "pointercancel"].includes(type),
  );

  try {
    expect(handle).toBeInstanceOf(HTMLButtonElement);
    const event = input === "keyboard"
      ? new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true })
      : new MouseEvent("pointerdown", { button: 0, bubbles: true, cancelable: true });
    act(() => handle?.dispatchEvent(event));

    expect(before).toHaveBeenCalledOnce();
    expect(host.querySelector(handleSelector)).toBeNull();
    expect(gestureListeners()).toHaveLength(0);
    expect(after).not.toHaveBeenCalled();
    expect(onChangeData).not.toHaveBeenCalled();
  } finally {
    const listeners = gestureListeners();
    if (listeners.length) act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
    for (const [type, listener, options] of listeners) window.removeEventListener(type, listener, options);
    act(() => root.unmount());
    adds.mockRestore();
    host.remove();
  }
});
