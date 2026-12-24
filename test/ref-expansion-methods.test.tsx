// @vitest-environment jsdom
import * as React from "react";
import { act, createRef, StrictMode, useLayoutEffect, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CominsTable, type CominsTableRef, type CominsTreeNode } from "../src";

type Row = { groupId?: string; id: string; name: string };
type Tree = CominsTreeNode<Row>[];
type Handle = CominsTableRef<Row>;
const columns = [{ field: "name" }];
const getRowId = (row: Row) => row.id;
/** p > (a > a1), q > q1 */
const createTree = (version: string, folded: readonly string[] = [], extra = false): Tree => {
  const node = (id: string, children?: Tree): CominsTreeNode<Row> =>
    ({ item: { id, name: `${version}-${id}` }, ...(children ? { children, expand: !folded.includes(id) } : {}) });
  return [node("p", [node("a", [node("a1")])]), node("q", [node("q1")]), ...(extra ? [node("r", [node("r1")])] : [])];
};
const list = (tree: readonly CominsTreeNode<Row>[]): string[] =>
  tree.flatMap(({ item, children, expand }) => [item.name + (expand === false ? " folded" : ""), ...list(children ?? [])]);

const groupRows = (...groupIds: string[]): Row[] => groupIds.map(id => ({ groupId: id, id: `row-${id}`, name: id }));
const getGroupId = (group: { id: string }) => group.id;
const getRowGroupId = (row: Row) => row.groupId!;

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
let ref: React.RefObject<Handle | null>;
/** 표보다 먼저 놓인 형제의 layout effect. 표가 새 ref를 게시하기 전에 실행된다. */
let beforeTable: (() => void) | null;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  beforeTable = null;
  ref = createRef<Handle>();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});
function Sibling() {
  useLayoutEffect(() => { const run = beforeTable; beforeTable = null; run?.(); });
  return null;
}

/** 꺼내 둔 함수는 처음 한 번만, 매번 읽는 호출은 부를 때마다 ref.current에서 읽는다. */
const readers = {
  copied: () => {
    const { expand, expandGroups, fold, foldGroups } = ref.current!;
    return () => ({ expand, expandGroups, fold, foldGroups });
  },
  "read each time": () => () => ref.current!,
};

describe.each([false, true])("expansion ref methods (StrictMode: %s)", strict => {
  const render = (table: ReactNode, mode?: "visible" | "hidden") => act(() => {
    const Activity = (React as { Activity?: typeof React.Activity }).Activity!;
    const content = <><Sibling />{mode ? <Activity mode={mode}>{table}</Activity> : table}</>;
    root.render(strict ? <StrictMode>{content}</StrictMode> : content);
  });
  const tree = (data: Tree, onChangeData?: (data: Tree) => void, mode?: "visible" | "hidden") => render(
    <CominsTable<Row> {...{ ref, tree: true, data, columns, getRowId, onChangeData } as never} />, mode,
  );
  type Grouping = { expanded: readonly string[]; groups: readonly string[]; onChange?: (ids: readonly string[]) => void };
  const grouped = (grouping: Grouping | null, mode?: "visible" | "hidden") => render(
    <CominsTable<Row> {...{
      ref, columns, getRowId, data: groupRows(...(grouping?.groups ?? ["a", "b"])),
      ...(grouping ? { rowGrouping: {
        expandedGroupIds: grouping.expanded, getGroupId, getRowGroupId, groups: grouping.groups.map(id => ({ id })),
        onChangeExpandedGroupIds: grouping.onChange,
      } } : {}),
    } as never} />, mode,
  );

  describe.each(Object.keys(readers) as (keyof typeof readers)[])("%s", how => {
    it("folds and expands the latest tree through the latest callback", () => {
      const old = vi.fn(), changed = vi.fn<(data: Tree) => void>();
      tree(createTree("1"), old);
      const get = readers[how]();
      tree(createTree("2", ["q"], true), changed);
      act(() => get().fold());
      expect(list(changed.mock.lastCall![0])).toEqual(["2-p folded", "2-a folded", "2-a1", "2-q folded", "2-q1", "2-r folded", "2-r1"]);
      act(() => get().fold(["a", "unknown"]));
      expect(list(changed.mock.lastCall![0])).toEqual(["2-p", "2-a folded", "2-a1", "2-q folded", "2-q1", "2-r", "2-r1"]);
      act(() => get().expand());
      expect(list(changed.mock.lastCall![0])).toEqual(["2-p", "2-a", "2-a1", "2-q", "2-q1", "2-r", "2-r1"]);
      expect(changed).toHaveBeenCalledTimes(3);

      act(() => { get().fold([]); get().expand([]); get().expand(["p"]); get().fold(["q"]); get().fold(["a1"]); });
      expect(changed).toHaveBeenCalledTimes(3);
      expect(old).not.toHaveBeenCalled();
    });

    it("uses the latest groups, expanded ids, and callback", () => {
      const old = vi.fn(), changed = vi.fn<(ids: readonly string[]) => void>();
      grouped({ expanded: ["a"], groups: ["a", "b", "c"], onChange: old });
      const get = readers[how]();
      // a는 삭제, d는 추가되었고 b는 앱이 펼쳤다.
      grouped({ expanded: ["b"], groups: ["b", "c", "d"], onChange: changed });
      act(() => get().expandGroups());
      expect(changed.mock.lastCall).toEqual([["b", "c", "d"]]);
      act(() => get().expandGroups(["a", "d"]));
      expect(changed.mock.lastCall).toEqual([["b", "d"]]);
      act(() => get().foldGroups());
      expect(changed.mock.lastCall).toEqual([[]]);
      act(() => get().foldGroups(["a", "b"]));
      expect(changed.mock.lastCall).toEqual([[]]);
      expect(changed).toHaveBeenCalledTimes(4);

      act(() => {
        get().expandGroups([]); get().foldGroups([]); get().expandGroups(["a"]); get().foldGroups(["a"]);
        get().expandGroups(["b"]); get().foldGroups(["c"]);
      });
      expect(changed).toHaveBeenCalledTimes(4);
      expect(old).not.toHaveBeenCalled();
    });

    it("uses each new callback when only the callback changes", () => {
      const treeCalls = [vi.fn(), vi.fn()], data = createTree("1");
      tree(data, treeCalls[0]);
      const getTree = readers[how]();
      tree(data, treeCalls[1]);
      act(() => getTree().fold(["p"]));
      expect(treeCalls.map(call => call.mock.calls.length)).toEqual([0, 1]);
      tree(data);
      act(() => getTree().fold(["p"]));
      expect(treeCalls.map(call => call.mock.calls.length)).toEqual([0, 1]);

      const groupCalls = [vi.fn(), vi.fn()], rows = groupRows("a"), groups = [{ id: "a" }], expandedGroupIds = ["a"];
      const show = (onChangeExpandedGroupIds: () => void) => render(<CominsTable<Row> {...{
        ref, columns, data: rows, getRowId, rowGrouping: { expandedGroupIds, getGroupId, getRowGroupId, groups, onChangeExpandedGroupIds },
      } as never} />);
      show(groupCalls[0]!);
      const getGroups = readers[how]();
      show(groupCalls[1]!);
      act(() => getGroups().foldGroups());
      expect(groupCalls.map(call => call.mock.calls.length)).toEqual([0, 1]);
    });

    it("follows row grouping as it is turned off and on", () => {
      const first = vi.fn(), second = vi.fn();
      grouped({ expanded: [], groups: ["a", "b"], onChange: first });
      const get = readers[how]();
      grouped(null);
      act(() => { get().expandGroups(); get().foldGroups(); get().expand(); get().fold(); });
      expect(first).not.toHaveBeenCalled();
      grouped({ expanded: ["b"], groups: ["b", "c"], onChange: second });
      act(() => get().expandGroups());
      expect(second.mock.calls).toEqual([[["b", "c"]]]);
      expect(first).not.toHaveBeenCalled();
    });
  });

  it("uses the new model in a layout effect that runs before the table publishes its ref", () => {
    const treeChanged = vi.fn<(data: Tree) => void>(), groupsChanged = vi.fn();
    tree(createTree("1"), treeChanged);
    const { fold } = ref.current!;
    beforeTable = () => fold(["q"]);
    tree(createTree("2", [], true), treeChanged);
    expect(treeChanged).toHaveBeenCalledOnce();
    expect(list(treeChanged.mock.lastCall![0])).toEqual(["2-p", "2-a", "2-a1", "2-q folded", "2-q1", "2-r", "2-r1"]);

    grouped({ expanded: ["a"], groups: ["a", "b"], onChange: groupsChanged });
    const { expandGroups } = ref.current!;
    beforeTable = () => expandGroups(["c"]);
    grouped({ expanded: ["b"], groups: ["b", "c"], onChange: groupsChanged });
    expect(groupsChanged.mock.calls).toEqual([[["b", "c"]]]);
  });

  it("ignores methods of an unmounted table, also when another table takes its place", () => {
    const changed = vi.fn(), ids = vi.fn();
    tree(createTree("1"), changed);
    const fromTree = readers.copied()();
    // Tree와 일반 표는 서로 다른 표로 다시 마운트된다.
    grouped({ expanded: ["a"], groups: ["a", "b"], onChange: ids });
    const fromGroups = readers.copied()();
    act(() => { fromTree.fold(); fromTree.expandGroups(); });
    tree(createTree("2"), changed);
    act(() => { fromTree.fold(); fromGroups.foldGroups(); fromGroups.fold(); });
    expect(changed).not.toHaveBeenCalled();
    const { fold } = ref.current!;
    render(null);
    act(() => { fold(); fromTree.fold(); fromGroups.expandGroups(); });
    expect(changed).not.toHaveBeenCalled();
    expect(ids).not.toHaveBeenCalled();

    tree(createTree("3"), changed);
    act(() => ref.current!.fold(["q"]));
    expect(changed).toHaveBeenCalledOnce();
  });

  it("keeps methods copied in the first layout effect working", () => {
    const changed = vi.fn<(data: Tree) => void>();
    let copied: Pick<Handle, "fold"> | null = null;
    function CopyOnce() {
      useLayoutEffect(() => { copied ??= { fold: ref.current!.fold }; }, []);
      return null;
    }
    const show = (version: string) => render(
      <><CominsTable<Row> {...{ ref, tree: true, data: createTree(version), columns, getRowId, onChangeData: changed } as never} /><CopyOnce /></>,
    );
    show("1");
    act(() => copied!.fold(["q"]));
    expect(list(changed.mock.lastCall![0])).toContain("1-q folded");
    show("2");
    act(() => copied!.fold(["q"]));
    expect(list(changed.mock.lastCall![0])).toContain("2-q folded");
    expect(changed).toHaveBeenCalledTimes(2);
  });

  it.skipIf(!("Activity" in React))("ignores copied methods while hidden and uses the latest model when displayed again", () => {
    const changed = vi.fn<(data: Tree) => void>(), ids = vi.fn();
    const first = createTree("1");
    tree(first, changed, "visible");
    const { fold } = ref.current!;
    tree(first, changed, "hidden");
    act(() => fold(["q"]));
    tree(createTree("2"), changed, "hidden");
    act(() => fold(["q"]));
    expect(changed).not.toHaveBeenCalled();
    tree(first, changed, "hidden");
    tree(first, changed, "visible");
    act(() => fold(["q"]));
    expect(changed).toHaveBeenCalledOnce();
    expect(list(changed.mock.lastCall![0])).toContain("1-q folded");

    grouped({ expanded: ["a"], groups: ["a", "b"], onChange: ids }, "visible");
    const { expandGroups } = ref.current!;
    grouped({ expanded: ["b"], groups: ["b", "c"], onChange: ids }, "hidden");
    act(() => expandGroups());
    expect(ids).not.toHaveBeenCalled();
    grouped({ expanded: ["b"], groups: ["b", "c"], onChange: ids }, "visible");
    act(() => expandGroups());
    expect(ids.mock.calls).toEqual([[["b", "c"]]]);
  });

  it("replaces the ref handle at the same updates as before", () => {
    const data = groupRows("a"), rowGrouping = {
      expandedGroupIds: ["a"], getGroupId, getRowGroupId, groups: [{ id: "a" }], onChangeExpandedGroupIds: () => {},
    };
    const show = (props: object) => {
      render(<CominsTable<Row> {...{ ref, columns, data, getRowId, rowGrouping, ...props } as never} />);
      return ref.current;
    };
    const handle = show({});
    expect(show({ onChangeSelection: () => {} })).toBe(handle);
    expect(show({ rowGrouping: { ...rowGrouping, onChangeExpandedGroupIds: () => {} } })).not.toBe(handle);

    const nodes = createTree("1"), changed = () => {};
    tree(nodes, changed);
    const treeHandle = ref.current;
    tree(nodes, () => {});
    expect(ref.current).not.toBe(treeHandle);
  });
});
