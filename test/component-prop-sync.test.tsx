// @vitest-environment jsdom
import { act, createRef, Profiler, StrictMode, useLayoutEffect, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CominsTable, type CominsTableRef } from "../src";

type Row = { id: string; name: string };
const getRowId = (row: Row) => row.id;
const rows = (ids: string, name?: string): Row[] => [...ids].map(id => ({ id, name: name ?? id }));

let host: HTMLDivElement;
let root: Root;
let ref: React.RefObject<CominsTableRef<Row> | null>;
/** 부모의 layout effect에서 한 번 실행한다. 표가 새 data를 받았지만 아직 조정하지 않은 때이다. */
let beforeReconcile: (() => void) | null;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  ref = createRef();
  beforeReconcile = null;
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });
function Parent({ children }: { children: ReactNode }) {
  useLayoutEffect(() => { const run = beforeReconcile; beforeReconcile = null; run?.(); });
  return <>{children}</>;
}

describe.each([false, true])("displayed content follows the latest props (StrictMode: %s)", strict => {
  const show = (props: object) => act(() => {
    const table = <Parent><CominsTable<Row> {...{ ref, columns: [{ field: "name" }], data: rows("ab"), getRowId, ...props } as never} /></Parent>;
    root.render(strict ? <StrictMode>{table}</StrictMode> : table);
  });

  describe("an input value the table did not accept", () => {
    const changed = vi.fn();
    const inputColumns = (key: string) => [{ field: "name", cell: { components: [{ type: "input", props: ({ value }: { value: unknown }) => ({ [key]: String(value) }), onValueChange: ({ value }: { value: string }) => changed(value) }] } }];
    const input = () => host.querySelector<HTMLInputElement>("[data-testid='cell-a-name'] input")!;
    const type = (value: string) => {
      input().focus();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input(), value);
      input().dispatchEvent(new Event("input", { bubbles: true }));
    };
    const edit = (value: string) => {
      // 행을 고르면 입력이 나타난다.
      if (!input()) act(() => ref.current!.setSelectedRow(0));
      act(() => type(value));
    };
    const enter = () => { input().dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })); };
    beforeEach(() => { changed.mockClear(); });

    it.each(["value", "defaultValue"])("shows the row value again and accepts the same text later (%s)", key => {
      const columns = inputColumns(key);
      show({ columns, data: rows("ab", "same") });
      edit("typed");
      beforeReconcile = enter;
      show({ columns, data: rows("ab", "same") });
      expect(changed.mock.calls).toEqual([["typed"]]);
      expect(input().value).toBe("same");

      edit("typed");
      act(enter);
      expect(changed.mock.calls).toEqual([["typed"], ["typed"]]);
      expect(input().value).toBe("typed");
    });
    it("shows the row value again when the edited row object is reused", () => {
      const columns = inputColumns("value"), [first, second] = rows("ab", "same");
      show({ columns, data: [first, second] });
      edit("typed");
      beforeReconcile = enter;
      show({ columns, data: [first, { ...second! }] });
      expect(input().value).toBe("same");
    });
    it("keeps text that is still being typed", () => {
      const columns = inputColumns("value");
      show({ columns, data: rows("ab", "same") });
      edit("typ");
      show({ columns, data: rows("ab", "same") });
      expect(input().value).toBe("typ");
    });
    it("keeps accepted text while the app shows its own value", () => {
      const columns = [{ field: "name", cell: { components: [{ type: "input", props: { value: "fixed" } }] } }];
      show({ columns });
      edit("typed");
      act(enter);
      show({ columns });
      expect(input().value).toBe("typed");
    });
  });

  describe.each(["checkbox", "toggle"] as const)("a %s change the app did not accept", type => {
    type Flag = { id: string; on: boolean };
    const flags = (on = false): Flag[] => [{ id: "a", on }, { id: "b", on: false }];
    const component = (key: string, onCheckedChange?: (payload: { checked: boolean }) => void) => ({ type, onCheckedChange, props: ({ value }: { value: unknown }) => ({ [key]: Boolean(value) }) });
    const flagColumns = (key = "checked", onCheckedChange?: (payload: { checked: boolean }) => void) =>
      [{ field: "on", label: "On", cell: { components: [component(key, onCheckedChange)] } }];
    const box = () => host.querySelector<HTMLElement>("[data-testid='cell-a-on'] :is(input, button)")!;
    const on = (element = box()) => element instanceof HTMLInputElement ? element.checked : element.getAttribute("aria-pressed") === "true";
    const toggle = () => act(() => box().click());

    it("returns to the row value when data is updated", () => {
      const columns = flagColumns();
      show({ columns, data: flags() });
      for (let round = 0; round < 2; round += 1) {
        toggle();
        expect(on()).toBe(true);
        show({ columns, data: flags() });
        expect(on()).toBe(false);
      }
    });
    it("returns to the row value when the update reuses the row object", () => {
      const columns = flagColumns(), [first, second] = flags();
      show({ columns, data: [first, second] });
      toggle();
      show({ columns, data: [first, { ...second! }] });
      expect(on()).toBe(false);
    });
    it("stays while only the selection, sort, or other props change", () => {
      const columns = flagColumns(), data = flags();
      show({ columns, data });
      toggle();
      act(() => ref.current!.setSelectedRow(1));
      act(() => ref.current!.setSortModel([{ columnId: "on", direction: "asc" }]));
      show({ columns, data, className: "changed" });
      expect(on()).toBe(true);
    });
    it("never shows the previous value while an accepted change is applied", async () => {
      const shown: boolean[] = [];
      let data = flags();
      const columns = flagColumns("checked", ({ checked }) => { data = flags(checked); paint(); });
      // onRender는 DOM을 바꾼 커밋마다 불린다.
      const paint = () => {
        const content = <Profiler id="table" onRender={() => { if (box()) shown.push(on()); }}>
          <Parent><CominsTable<Flag> {...{ columns, data, getRowId } as never} /></Parent>
        </Profiler>;
        root.render(strict ? <StrictMode>{content}</StrictMode> : content);
      };
      act(paint);
      shown.length = 0;
      await act(async () => box().click());
      expect(shown.length).toBeGreaterThan(1);
      expect(shown).not.toContain(false);
    });
    it("in a Tree, stays until the app gives a new tree", () => {
      const columns = [{ field: "id", label: "ID", sort: true }, ...flagColumns()];
      const tree = (items = flags()) => items.map(item => ({ item, children: [] }));
      const data = tree();
      show({ tree: true, columns, data });
      toggle();
      show({ tree: true, columns, data, className: "changed" });
      expect(on()).toBe(true);
      act(() => ref.current!.setSelectedRow(1));
      act(() => ref.current!.setSortModel([{ columnId: "id", direction: "desc" }]));
      expect(host.querySelector("[data-comins-row-data-index] [data-comins-cell-column-id='id']")!.textContent).toContain("b");
      expect(on()).toBe(true);
      show({ tree: true, columns, data: tree() });
      expect(on()).toBe(false);
    });
    it("stays when a render passes the same rows in a new array", () => {
      const columns = flagColumns(), data = flags();
      show({ columns, data });
      toggle();
      show({ columns, data: [...data] });
      expect(on()).toBe(true);
    });
    it("follows the header value when data is updated", () => {
      const columns = [{ field: "on", label: "On", header: { components: [{ type, props: { checked: false } }] } }];
      const header = () => host.querySelector<HTMLElement>("[data-comins-column-id='on'] :is(input[type='checkbox'], .comins-table__component-toggle)")!;
      show({ columns, data: flags() });
      act(() => header().click());
      expect(on(header())).toBe(true);
      show({ columns, data: flags() });
      expect(on(header())).toBe(false);
    });
    it("keeps its own state when the app gives no checked value", () => {
      const columns = flagColumns("defaultChecked");
      if (type === "toggle") return;
      show({ columns, data: flags() });
      toggle();
      show({ columns, data: flags() });
      expect(on()).toBe(true);
    });
  });

  describe("a removed theme prop", () => {
    const themed = () => {
      const table = host.querySelector<HTMLElement>(".comins-table")!;
      return table.classList.contains("dark") && table.classList.contains("text-[11px]") && table.style.color === "red";
    };
    const theme = { className: "dark", density: "compact", style: { color: "red" } };
    it.each(["the first render", "a later render"])("does not stay applied after %s", when => {
      if (when === "a later render") show({});
      show({ theme });
      expect(themed()).toBe(true);
      show({});
      expect(host.querySelector(".comins-table.dark")).toBeNull();
      expect(host.querySelector(".comins-table")!.classList.contains("text-[11px]")).toBe(false);
      expect(host.querySelector<HTMLElement>(".comins-table")!.style.color).toBe("");
      show({ theme });
      expect(themed()).toBe(true);
    });
  });

  // 안내서가 권하는 방법: 내부 상태가 있는 컴포넌트에는 row.id를 key로 준다.
  it.each([false, true])("keeps component state with its row when the component uses row.id as its key (virtualized: %s)", virtualized => {
    function Draft({ id }: { id: string }) { const [first] = useState(id); return <span className="draft">{first}</span>; }
    const columns = [{ field: "name", cell: { render: ({ row }: { row: Row }) => <Draft key={row.id} id={row.id} /> } }];
    show({ columns, virtualized, data: rows("abc") });
    show({ columns, virtualized, data: rows("bc") });
    expect([...host.querySelectorAll(".draft")].map(node => node.textContent)).toEqual(["b", "c"]);
  });
});
