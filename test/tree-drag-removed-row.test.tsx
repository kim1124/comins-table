// @vitest-environment jsdom
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CominsTable, type CominsTreeNode } from "../src";

type Row = { id: string; name: string };
type Tree = CominsTreeNode<Row>[];
const getRowId = (row: Row) => row.id;
const columns = [{ field: "name", width: 100 }];
const treeRowDrag = { allowReparent: true };
const tree = (ids: string): Tree => [...ids].map(id => ({ item: { id, name: id } }));

let host: HTMLDivElement;
let root: Root;
const elementFromPoint = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  if (elementFromPoint) Object.defineProperty(document, "elementFromPoint", elementFromPoint);
  else Reflect.deleteProperty(document, "elementFromPoint");
  vi.unstubAllGlobals();
});
const find = (testId: string) => host.querySelector<HTMLElement>(`[data-testid='${testId}']`)!;
const key = (target: EventTarget, value: string) => target.dispatchEvent(new KeyboardEvent("keydown", { key: value, bubbles: true, cancelable: true }));
const pointer = (target: EventTarget, type: string) =>
  target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons: type === "pointerup" ? 0 : 1, clientY: -5 }));
const focused = () => (document.activeElement as HTMLElement).dataset.testid;

describe.each([false, true])("focus after a dragged tree row is removed (StrictMode: %s)", strict => {
  let changed: ReturnType<typeof vi.fn<(data: Tree) => void>>;
  const content = (data: Tree) => {
    const table = <><button data-testid="outside" /><CominsTable<Row> {...{ tree: true, columns, data, getRowId, treeRowDrag, onChangeData: changed, rowProps: { draggable: true } } as never} /></>;
    return strict ? <StrictMode>{table}</StrictMode> : table;
  };
  const show = (data: Tree) => act(() => root.render(content(data)));
  beforeEach(() => { changed = vi.fn(); });

  it.each(["keyboard drag in progress", "keyboard drop", "pointer drop"])("does not take focus when the row returns: %s", scenario => {
    show(tree("abc"));
    const handle = find("row-drag-handle-b");
    act(() => handle.focus());
    act(() => {
      if (scenario === "pointer drop") {
        Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => find("row-a") });
        pointer(handle, "pointerdown");
        pointer(window, "pointermove");
      } else {
        key(handle, " ");
      }
    });
    act(() => {
      if (scenario !== "pointer drop") key(window, "ArrowUp");
    });
    act(() => {
      if (scenario === "keyboard drop") key(window, "Enter");
      if (scenario === "pointer drop") pointer(window, "pointerup");
      // 앱이 이동을 반영하지 않고 그 행을 뺀다.
      root.render(content(tree("ac")));
    });
    expect(changed).toHaveBeenCalledTimes(scenario === "keyboard drag in progress" ? 0 : 1);
    act(() => find("outside").focus());
    show(tree("acd"));
    expect(focused()).toBe("outside");
    show(tree("abc"));
    expect(focused()).toBe("outside");
  });

  it("moves focus to the moved row when the app applies the drop later", () => {
    show(tree("abc"));
    const handle = find("row-drag-handle-b");
    act(() => handle.focus());
    act(() => { key(handle, " "); });
    act(() => { key(window, "ArrowUp"); });
    act(() => { key(window, "Enter"); });
    expect(changed).toHaveBeenCalledOnce();
    show(changed.mock.lastCall![0]);
    expect([...host.querySelectorAll("[data-comins-row-data-index]")].map(row => (row as HTMLElement).dataset.testid)).toEqual(["row-b", "row-a", "row-c"]);
    expect(focused()).toBe("row-drag-handle-b");
  });
});
