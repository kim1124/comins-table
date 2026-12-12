// @vitest-environment jsdom

import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { act, createRef, useCallback, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { CominsTable, type CominsTableRef, type CominsTreeNode } from "../src";

type Row = { id: number | string; name: string };
const columns = [{ field: "name", label: "Name" }];
const getRowId = (row: Row) => row.id;
const makeTree = (revision: string): CominsTreeNode<Row>[] => [1, "1"].map((id) => ({
  item: { id, name: typeof id },
  expand: false,
  children: [{ item: { id: `${typeof id}-${revision}`, name: revision } }],
}));

function getDisclosure(anchor: HTMLElement) {
  return anchor.closest(".comins-tree-cell-content")!.querySelector<HTMLButtonElement>("button.comins-tree-expander")!;
}

function mount() {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  return {
    host, root,
    close() {
      act(() => root.unmount());
      host.remove();
      vi.unstubAllGlobals();
    },
  };
}

it("releases replaced and unmounted Tree data while the original disclosure callbacks remain reachable", () => {
  const fixture = resolve(dirname(fileURLToPath(import.meta.url)), "fixtures/tree-disclosure-lifetime.mjs");
  execFileSync(process.execPath, ["--expose-gc", fixture], {
    env: { ...process.env, NODE_ENV: "production" },
    timeout: 10_000,
  });
}, 15_000);

it.each(["ref", "layout"] as const)("uses the newly committed Tree command from a descendant %s", (phase) => {
  const { root, close } = mount();
  const first = vi.fn();
  const latest = vi.fn();

  function Activate({ revision }: { revision: string }) {
    const anchor = useRef<HTMLSpanElement>(null);
    useLayoutEffect(() => {
      if (phase === "layout" && revision === "updated") getDisclosure(anchor.current!).click();
    }, [revision]);
    const activateFromRef = useCallback((node: HTMLSpanElement | null) => {
      if (node && revision === "updated") getDisclosure(node).click();
    }, [revision]);
    return <span ref={phase === "layout" ? anchor : activateFromRef} />;
  }

  const render = (revision: string, onChangeData: typeof latest) => act(() => root.render(
    <CominsTable tree columns={columns} data={makeTree(revision)} getRowId={getRowId}
      onChangeData={onChangeData} treeSlots={{ trailing: ({ rowId }) =>
        typeof rowId === "number" ? <Activate revision={revision} /> : null,
      }} />,
  ));

  try {
    render("initial", first);
    render("updated", latest);
    expect(first).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledTimes(1);
    const [next] = latest.mock.calls[0]! as [CominsTreeNode<Row>[]];
    expect(next.map(node => [node.item.id, node.children?.[0]?.item.id, node.expand])).toEqual([
      [1, "number-updated", true],
      ["1", "string-updated", false],
    ]);
  } finally {
    close();
  }
});

it("preserves pointer, focus, slots and distinct typed IDs across synchronous Tree changes", () => {
  const { root, host, close } = mount();
  const ref = createRef<CominsTableRef<Row>>();
  const onChange = vi.fn();
  const rowClick = vi.fn();
  const slotClick = vi.fn();
  const pointerDown = vi.fn();
  const mouseDown = vi.fn();

  function ControlledTree() {
    const [data, setData] = useState(() => makeTree("initial"));
    return <div onMouseDown={mouseDown} onPointerDown={pointerDown}>
      <CominsTable tree ref={ref} columns={columns} data={data} getRowId={getRowId}
        onClickRow={rowClick} onChangeData={(next) => {
          onChange(next);
          setData(next);
        }}
        treeSlots={{ trailing: ({ rowId }) => rowId === 1 || rowId === "1"
          ? <button className="comins-tree-expander" data-slot-id={typeof rowId} onClick={slotClick} type="button">Action</button>
          : null }} />
    </div>;
  }

  try {
    act(() => root.render(<ControlledTree />));
    const slot = host.querySelector<HTMLButtonElement>('[data-slot-id="number"]')!;
    const numberDisclosure = getDisclosure(slot);
    const stringDisclosure = getDisclosure(host.querySelector('[data-slot-id="string"]')!);
    const svg = numberDisclosure.querySelector("svg")!;
    act(() => {
      numberDisclosure.focus();
      for (const type of ["pointerdown", "mousedown"]) {
        const event = new MouseEvent(type, { bubbles: true, cancelable: true });
        expect(svg.dispatchEvent(event)).toBe(true);
      }
      slot.click();
    });
    expect(onChange).not.toHaveBeenCalled();
    expect(slotClick).toHaveBeenCalledTimes(1);
    expect(pointerDown).not.toHaveBeenCalled();
    expect(mouseDown).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(numberDisclosure);
    rowClick.mockClear();

    act(() => {
      flushSync(() => {
        const click = new MouseEvent("click", { bubbles: true, cancelable: true });
        expect(svg.dispatchEvent(click)).toBe(false);
      });
      expect(numberDisclosure.getAttribute("aria-expanded")).toBe("true");
      expect(stringDisclosure.getAttribute("aria-expanded")).toBe("false");
      stringDisclosure.click();
    });
    expect(rowClick).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(numberDisclosure);
    expect(onChange.mock.calls.map(([next]) => next.map((node: CominsTreeNode<Row>) => [node.item.id, node.expand]))).toEqual([
      [[1, true], ["1", false]],
      [[1, true], ["1", true]],
    ]);

    act(() => ref.current!.fold([1]));
    expect(numberDisclosure.getAttribute("aria-expanded")).toBe("false");
    expect(stringDisclosure.getAttribute("aria-expanded")).toBe("true");
  } finally {
    close();
  }
});
