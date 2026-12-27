// @vitest-environment jsdom
import * as React from "react";
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CominsTable, type CominsColumnFilterRule, type CominsValueFilterPanelRenderParams } from "../src";

type Row = { id: string; name: string; city: string };
const getRowId = (row: Row) => row.id;
const rows = (names: string): Row[] => [...names].map((name, index) => ({ id: `${index}`, name, city: `c${name}` }));
const cityRule: CominsColumnFilterRule = { columnId: "city", operator: "notEquals", value: "cc" };

const Activity = (React as { Activity?: typeof React.Activity }).Activity;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

describe.each([false, true])("value filter panel actions kept from an earlier render (StrictMode: %s)", strict => {
  let params: CominsValueFilterPanelRenderParams<Row>;
  let model: CominsColumnFilterRule[];
  let changed: ReturnType<typeof vi.fn>;
  let closed: ReturnType<typeof vi.fn>;
  let onClose: (columnId: string | null) => void;
  const columns = [
    { field: "name", filter: { kind: "text", mode: "values", panel: { render: (next: typeof params) => { params = next; return null; } } } },
    { field: "city", filter: { kind: "text" } },
  ];
  const show = (data = rows("abc"), open = true, readOnly = false, mode?: "visible" | "hidden") => act(() => {
    const table = <CominsTable<Row> {...{ columns, data, getRowId, columnFiltering: {
      model, openColumnId: open ? "name" : null, onChangeOpenColumnId: onClose, onChangeModel: readOnly ? undefined : (next: CominsColumnFilterRule[]) => { model = next; changed(next); },
    } } as never} />;
    const Hidden = Activity!, content = mode ? <Hidden mode={mode}>{table}</Hidden> : table;
    root.render(strict ? <StrictMode>{content}</StrictMode> : content);
  });
  const option = (from: typeof params, label: string) => from.options.find(item => item.label === label)!.id;
  beforeEach(() => { model = []; changed = vi.fn(); closed = vi.fn(); onClose = closed as never; });

  it("does not bring back another column's rule", () => {
    model = [cityRule];
    show();
    const saved = params;
    model = [];
    show();
    act(() => saved.actions.setOptionSelected(option(saved, "a"), false));
    expect(model).toEqual([{ columnId: "name", operator: "in", values: ["b", "c"] }]);
  });
  it("keeps another column's rule added later when it clears", () => {
    model = [{ columnId: "name", operator: "in", values: ["a"] }];
    show();
    const saved = params;
    model = [...model, cityRule];
    show();
    act(() => saved.actions.clear());
    expect(model).toEqual([cityRule]);
  });
  it("adds to the latest selected values", () => {
    model = [{ columnId: "name", operator: "in", values: ["a"] }];
    show();
    const saved = params;
    model = [{ columnId: "name", operator: "in", values: ["b"] }];
    show();
    act(() => saved.actions.setOptionSelected(option(saved, "c"), true));
    expect(model).toEqual([{ columnId: "name", operator: "in", values: ["b", "c"] }]);
  });
  it("uses the latest rows for all matching values", () => {
    show();
    const saved = params;
    // 이전 행에 없던 "x"만 고른 상태다. 이전 행으로 계산하면 "x"가 남는다.
    model = [{ columnId: "name", operator: "in", values: ["x"] }];
    show(rows("xy"));
    act(() => saved.actions.setVisibleSelected(false));
    expect(model).toEqual([{ columnId: "name", operator: "in", values: [] }]);
    act(() => saved.actions.setOptionSelected("missing", true));
    expect(changed).toHaveBeenCalledOnce();
  });
  it("still applies after the panel closes, to the latest model", () => {
    model = [cityRule];
    show();
    const saved = params;
    model = [];
    show(undefined, false);
    act(() => saved.actions.setOptionSelected(option(saved, "a"), false));
    expect(model).toEqual([{ columnId: "name", operator: "in", values: ["b", "c"] }]);
  });
  it("opens with an empty search after setQuery is called while closed", () => {
    show();
    const saved = params;
    show(undefined, false);
    act(() => saved.actions.setQuery("b"));
    show();
    expect(params.query).toBe("");
    expect(params.visibleOptions).toHaveLength(3);
  });
  it("does nothing after the column gets a condition filter", () => {
    show();
    const saved = params;
    const rule: CominsColumnFilterRule = { columnId: "name", operator: "equals", value: "a" };
    model = [rule];
    show();
    act(() => { saved.actions.setOptionSelected(option(saved, "a"), false); saved.actions.clear(); saved.actions.setQuery("zz"); saved.actions.close(); });
    expect(changed).not.toHaveBeenCalled();
    expect(closed).not.toHaveBeenCalled();
    model = [];
    show();
    expect(params.query).toBe("");
  });
  it("keeps search and close in a read-only panel", () => {
    show(undefined, true, true);
    act(() => params.actions.setQuery("b"));
    expect(params.query).toBe("b");
    act(() => params.actions.close());
    expect(closed).toHaveBeenCalledExactlyOnceWith(null);
  });
  it("does nothing after the table is removed", () => {
    show();
    const saved = params;
    act(() => root.render(null));
    act(() => { saved.actions.setOptionSelected(option(saved, "a"), false); saved.actions.clear(); saved.actions.close(); });
    expect(changed).not.toHaveBeenCalled();
    expect(closed).not.toHaveBeenCalled();
  });
  it("closes with the latest callback", () => {
    show();
    const saved = params, latest = vi.fn();
    onClose = latest;
    show();
    act(() => saved.actions.close());
    expect(closed).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledExactlyOnceWith(null);
    act(() => saved.getCloseProps().onClick!({} as never));
    expect(closed).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledTimes(2);
  });
  it.skipIf(!Activity)("does nothing while the table is hidden", () => {
    show(undefined, true, false, "visible");
    const saved = params;
    const run = () => act(() => { saved.actions.setOptionSelected(option(saved, "a"), false); saved.actions.close(); });
    show(undefined, true, false, "hidden");
    run();
    act(() => saved.actions.setQuery("zz"));
    show(rows("abcd"), true, false, "hidden");
    run();
    expect(changed).not.toHaveBeenCalled();
    expect(closed).not.toHaveBeenCalled();
    show(rows("abcd"), true, false, "visible");
    expect(params.query).toBe("");
    run();
    expect(model).toEqual([{ columnId: "name", operator: "in", values: ["b", "c", "d"] }]);
    expect(closed).toHaveBeenCalledOnce();
  });
  it("does nothing after the filter becomes read-only", () => {
    show();
    const saved = params;
    show(undefined, true, true);
    act(() => { saved.actions.setOptionSelected(option(saved, "a"), false); saved.actions.clear(); });
    expect(changed).not.toHaveBeenCalled();
  });
});
