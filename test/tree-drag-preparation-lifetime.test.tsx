// @vitest-environment jsdom
import { act, Activity, StrictMode, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { CominsTable } from "../src";

const rows = [{ item: { id: "a", name: "A" } }, { item: { id: "b", name: "B" } }];
const columns = [{ field: "name" }];
const changeData = () => {};

it("does not publish a preview after getRowId disconnects the Tree during move preparation", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  let armed = false;
  let setHidden: (hidden: boolean) => void = () => {};
  const readId = (item: (typeof rows)[number]["item"]) => {
    if (armed) {
      armed = false;
      flushSync(() => setHidden(true));
    }
    return item.id;
  };
  const rules = { canDrop: () => { armed = true; return true; } };
  const drag = vi.fn();
  const after = vi.fn();
  const button = () => host.querySelector<HTMLElement>('[data-testid="row-drag-handle-a"]')!;
  const send = (key: string) => act(() => button().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));

  function Screen() {
    const [hidden, updateHidden] = useState(false);
    setHidden = updateHidden;
    return (
      <Activity mode={hidden ? "hidden" : "visible"}>
        <div data-probe>
          <CominsTable tree data={rows} columns={columns} getRowId={readId} treeRowDrag={rules}
            onChangeData={changeData} onRowDrag={drag} onAfterDragRow={after} />
        </div>
      </Activity>
    );
  }

  try {
    act(() => root.render(<StrictMode><Screen /></StrictMode>));
    send(" ");
    send("ArrowDown");
    expect(host.querySelector<HTMLElement>("[data-probe]")?.style.display).toBe("none");
    expect(after).toHaveBeenCalledOnce();
    expect(after.mock.calls[0]?.[0].result).toBe("cancelled");
    act(() => setHidden(false));
    expect({
      notifications: drag.mock.calls.length,
      preview: host.querySelector("[data-comins-tree-drop]")?.getAttribute("data-testid") ?? null,
    }).toEqual({ notifications: 0, preview: null });
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("does not apply a Tree move after its final canDrop disconnects the table", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  let checks = 0;
  let setHidden: (hidden: boolean) => void = () => {};
  const readId = (item: (typeof rows)[number]["item"]) => item.id;
  const rules = { canDrop: () => {
    if (++checks === 2) flushSync(() => setHidden(true));
    return true;
  } };
  const changed = vi.fn();
  const after = vi.fn();
  const send = (key: string) => act(() => host.querySelector('[data-testid="row-drag-handle-a"]')!
    .dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));

  function Screen() {
    const [hidden, updateHidden] = useState(false);
    setHidden = updateHidden;
    return (
      <Activity mode={hidden ? "hidden" : "visible"}>
        <div data-probe>
          <CominsTable tree data={rows} columns={columns} getRowId={readId} treeRowDrag={rules}
            onChangeData={changed} onAfterDragRow={after} />
        </div>
      </Activity>
    );
  }

  try {
    act(() => root.render(<StrictMode><Screen /></StrictMode>));
    send(" ");
    send("ArrowDown");
    expect(host.querySelector('[data-comins-tree-drop-valid="true"]')).toBeTruthy();
    send("Enter");
    expect(checks).toBe(2);
    expect(host.querySelector<HTMLElement>("[data-probe]")?.style.display).toBe("none");
    expect(after).toHaveBeenCalledOnce();
    expect({
      changed: changed.mock.calls.length,
      result: after.mock.calls[0]?.[0].result,
    }).toEqual({ changed: 0, result: "cancelled" });
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("restores focus and announces an approved move after the data callback hides the Tree", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  let setHidden: (hidden: boolean) => void = () => {};
  let getterReads = 0;
  let countGetter = false;
  let approvals = 0;
  const getRowId = (item: (typeof rows)[number]["item"]) => item.id;
  const after = vi.fn();
  const button = () => host.querySelector<HTMLElement>('[data-testid="row-drag-handle-a"]')!;
  const rules = {
    get allowReparent() {
      if (countGetter) getterReads++;
      return true;
    },
    canDrop: () => {
      if (++approvals === 2) countGetter = true;
      return true;
    },
  };

  function Screen() {
    const [hidden, updateHidden] = useState(false);
    const [data, setData] = useState(rows);
    setHidden = updateHidden;
    return (
      <Activity mode={hidden ? "hidden" : "visible"}>
        <div data-probe>
          <CominsTable tree data={data} columns={columns} getRowId={getRowId} treeRowDrag={rules}
            onChangeData={next => {
              countGetter = false;
              flushSync(() => { setData(next); setHidden(true); });
            }}
            onAfterDragRow={after} />
        </div>
      </Activity>
    );
  }

  try {
    act(() => root.render(<StrictMode><Screen /></StrictMode>));
    act(() => button().focus());
    for (const key of [" ", "ArrowDown", "Enter"]) {
      act(() => button().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));
    }
    expect(approvals).toBe(2);
    expect(getterReads).toBe(1);
    expect(host.querySelector<HTMLElement>("[data-probe]")?.style.display).toBe("none");
    expect(after).toHaveBeenCalledOnce();
    expect(after.mock.calls[0]?.[0]).toMatchObject({ result: "moved", reason: "drop" });
    act(() => setHidden(false));
    expect(document.activeElement).toBe(button());
    expect(host.querySelector('[role="status"]')?.textContent).toBe("Moved a");
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
