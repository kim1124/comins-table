// @vitest-environment jsdom
import * as React from "react";
import { act, createRef, StrictMode, useLayoutEffect, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  CominsTable, createCominsViewportData, reduceCominsViewportData, type CominsTableRef, type CominsTreeNode, type CominsViewportData,
} from "../src";

type Row = { id: string; name: string };
type Tree = CominsTreeNode<Row>[];
const getRowId = (row: Row) => row.id;
const columns = [{ field: "name" }];
const node = (version: string, id: string, rest: object = {}) => ({ item: { id, name: `${version}-${id}` }, ...rest }) as CominsTreeNode<Row>;
/** p 아래에 a, b가 있고 그 뒤에 c가 있다. */
const createTree = (version: string, { expand, extra }: { expand?: boolean; extra?: boolean } = {}): Tree => [
  node(version, "p", { children: [node(version, "a"), node(version, "b")], ...(expand === undefined ? {} : { expand }) }),
  node(version, "c"), ...(extra ? [node(version, "d")] : []),
];
const list = (tree: readonly CominsTreeNode<Row>[]): string[] =>
  tree.flatMap(({ item, children, expand }) => [item.name + (expand === false ? " folded" : ""), ...list(children ?? [])]);

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
/** 표보다 먼저 놓인 형제의 layout effect. 표의 layout effect보다 먼저 실행된다. */
let beforeTable: (() => void) | null;
let afterTable: (() => void) | null;
const originalElementFromPoint = document.elementFromPoint;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  beforeTable = afterTable = null;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  document.elementFromPoint = originalElementFromPoint;
  vi.unstubAllGlobals();
});
function Sibling() {
  useLayoutEffect(() => { const run = beforeTable; beforeTable = null; run?.(); });
  return null;
}
function Parent({ children }: { children: ReactNode }) {
  useLayoutEffect(() => { const run = afterTable; afterTable = null; run?.(); });
  return <><Sibling />{children}</>;
}
const find = (testId: string) => host.querySelector<HTMLElement>(`[data-testid='${testId}']`)!;
const mouse = (target: EventTarget, type: string, init: MouseEventInit = {}) => {
  target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...init }));
};
const press = (target: EventTarget, key: string) => {
  target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
};
const paste = (target: Element, text: string) => {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(event, "clipboardData", { value: { types: ["text/plain"], getData: () => text } });
  target.dispatchEvent(event);
};

describe.each([false, true])("changing a tree while it receives new data (StrictMode: %s)", strict => {
  const changed = vi.fn<(data: Tree) => void>(), dragged = vi.fn();
  const ref = createRef<CominsTableRef<Row>>();
  const treeRowDrag = {};
  beforeEach(() => { changed.mockReset(); dragged.mockReset(); });
  const show = (data: Tree, mode?: "visible" | "hidden") => act(() => {
    const table = <CominsTable<Row> {...{
      ref, tree: true, data, columns, getRowId, treeRowDrag, clipboardPaste: true, onChangeData: changed, onAfterDragRow: dragged,
    } as never} />;
    const Activity = (React as { Activity?: typeof React.Activity }).Activity!;
    const content = <Parent>{mode ? <Activity mode={mode}>{table}</Activity> : table}</Parent>;
    root.render(strict ? <StrictMode>{content}</StrictMode> : content);
  });
  const lastTree = () => list(changed.mock.lastCall![0]);
  const drags = [
    { input: "pointer", start: () => {
      document.elementFromPoint = () => find("row-a");
      act(() => mouse(find("row-drag-handle-b"), "pointerdown"));
      act(() => mouse(window, "pointermove", { clientY: -5 }));
    }, drop: () => mouse(window, "pointerup", { clientY: -5 }) },
    { input: "keyboard", start: () => {
      act(() => press(find("row-drag-handle-b"), " "));
      act(() => press(window, "ArrowUp"));
    }, drop: () => press(window, "Enter") },
  ];
  const outcome = () => dragged.mock.calls.map(([{ result, reason }]) => [result, reason]);

  it("folds and expands the new tree when called from a parent layout effect", () => {
    show(createTree("1"));
    afterTable = () => ref.current!.fold(["p"]);
    show(createTree("2", { extra: true }));
    expect(lastTree()).toEqual(["2-p folded", "2-a", "2-b", "2-c", "2-d"]);
    afterTable = () => ref.current!.expand();
    show(createTree("3", { expand: false, extra: true }));
    expect(changed).toHaveBeenCalledTimes(2);
    expect(lastTree()).toEqual(["3-p", "3-a", "3-b", "3-c", "3-d"]);
  });

  describe.each(drags)("$input drag", ({ start, drop }) => {
    it("cancels a drop that lands before the table takes in the new tree and moves the new rows afterwards", () => {
      show(createTree("1"));
      start();
      const attempt = vi.fn(drop);
      beforeTable = attempt;
      const next = createTree("2", { extra: true });
      show(next);
      expect(attempt).toHaveBeenCalledOnce();
      expect(changed).not.toHaveBeenCalled();
      expect(outcome()).toEqual([["cancelled", "stale-target"]]);

      start();
      act(drop);
      expect(outcome().at(-1)).toEqual(["moved", "drop"]);
      expect(changed).toHaveBeenCalledOnce();
      expect(lastTree()).toEqual(["2-p", "2-b", "2-a", "2-c", "2-d"]);
    });

    it("moves a row when the whole drag runs before the table renders again after a new tree", () => {
      show(createTree("1"));
      show(createTree("2"));
      act(() => { start(); drop(); });
      expect(outcome()).toEqual([["moved", "drop"]]);
      expect(lastTree()).toEqual(["2-p", "2-b", "2-a", "2-c"]);
    });

    it("moves a row in a commit that keeps the tree", () => {
      const data = createTree("1");
      show(data);
      start();
      beforeTable = drop;
      show(data);
      expect(outcome()).toEqual([["moved", "drop"]]);
      expect(lastTree()).toEqual(["1-p", "1-b", "1-a", "1-c"]);
    });
  });

  // 보이는 행이 그대로여서 표는 새 행으로 보지 않지만, 접힌 하위 행은 새 것이다.
  it("keeps new rows under a folded parent when a visible cell is edited", () => {
    const first = createTree("1", { expand: false });
    show(first);
    beforeTable = () => paste(find("cell-c-name"), "P");
    show([{ ...first[0]!, children: createTree("2")[0]!.children }, first[1]!] as Tree);
    expect(changed).toHaveBeenCalledOnce();
    expect(lastTree()).toEqual(["1-p folded", "2-a", "2-b", "P"]);
  });

  it("keeps the new parent and order of hidden rows when a visible cell is edited", () => {
    const leaf = (item: Row, children?: Tree) => ({ item, ...(children ? { children, expand: false } : {}) }) as CominsTreeNode<Row>;
    const [p, a, b, c] = ["p", "a", "b", "c"].map(id => ({ id, name: `1-${id}` })) as [Row, Row, Row, Row];
    show([leaf(p, [leaf(a), leaf(b)]), leaf(c, [])]);
    beforeTable = () => paste(find("cell-c-name"), "P");
    show([leaf(p, [leaf(b)]), leaf(c, [leaf(a)])]);
    expect(changed).toHaveBeenCalledOnce();
    expect(lastTree()).toEqual(["1-p folded", "1-b", "P folded", "1-a"]);
  });

  it.skipIf(!("Activity" in React))("accepts changes after the tree is replaced and returns while hidden", () => {
    const first = createTree("1");
    show(first, "visible");
    show(first, "hidden");
    show(createTree("2"), "hidden");
    show(createTree("3", { extra: true }), "hidden");
    show(first, "hidden");
    show(first, "visible");
    act(() => ref.current!.fold(["p"]));
    expect(lastTree()).toEqual(["1-p folded", "1-a", "1-b", "1-c"]);
    changed.mockClear();
    act(() => mouse(find("tree-expander-p"), "click"));
    expect(changed).toHaveBeenCalledOnce();
    expect(lastTree()).toEqual(["1-p folded", "1-a", "1-b", "1-c"]);
    for (const { start, drop } of drags) { start(); act(drop); }
    expect(outcome()).toEqual([["moved", "drop"], ["moved", "drop"]]);
    expect(lastTree()).toEqual(["1-p", "1-b", "1-a", "1-c"]);
  });

  it("accepts changes after the tree is replaced several times in a row", () => {
    show(createTree("1"));
    for (const version of ["2", "3"]) {
      drags[0]!.start();
      beforeTable = () => { drags[0]!.drop(); };
      show(createTree(version));
    }
    expect(changed).not.toHaveBeenCalled();
    expect(outcome()).toEqual([["cancelled", "stale-target"], ["cancelled", "stale-target"]]);
    for (const { start, drop } of drags) { start(); act(drop); }
    expect(changed).toHaveBeenCalledTimes(2);
    expect(lastTree()).toEqual(["3-p", "3-b", "3-a", "3-c"]);
  });
});

describe.each([false, true])("editing a Viewport while its snapshot changes (StrictMode: %s)", strict => {
  const signal = new AbortController().signal;
  const datasource = { revision: "r" };
  const request = (startIndex: number, requestId: string) => ({
    startIndex, endIndex: startIndex + 2, requestId, revision: "r", signal, retainRange: { startIndex: 0, endIndex: 4 },
  });
  const rows = (...ids: string[]): Row[] => ids.map(id => ({ id, name: `1-${id}` }));

  it("keeps a request that starts in the same commit, so its response is not lost", () => {
    const changed = vi.fn<(data: CominsViewportData<Row>) => void>();
    const show = (data: CominsViewportData<Row>) => act(() => {
      const content = <Parent><CominsTable<Row> {...{
        data, columns, getRowId, clipboardPaste: true, viewportDatasource: datasource, onViewportRequest: () => {}, onChangeData: changed,
      } as never} /></Parent>;
      root.render(strict ? <StrictMode>{content}</StrictMode> : content);
    });
    const empty = createCominsViewportData<Row>({ revision: "r", rowCount: 4, blockSize: 2 });
    const first = reduceCominsViewportData(
      reduceCominsViewportData(empty, { type: "request", request: request(0, "first") }),
      { type: "success", request: request(0, "first"), rows: rows("a", "b") },
    );
    show(first);
    changed.mockClear();
    beforeTable = () => paste(find("cell-a-name"), "P");
    show(reduceCominsViewportData(first, { type: "request", request: request(2, "second") }));
    const edits = changed.mock.calls.map(([data]) => data).filter(data => data.changes.length);
    expect(edits).toHaveLength(1);
    const loaded = reduceCominsViewportData(edits[0]!, { type: "success", request: request(2, "second"), rows: rows("c", "d") });
    expect(loaded.blocks.flatMap(block => block.rows.map(row => row.name))).toEqual(["P", "1-b", "1-c", "1-d"]);
  });
});
