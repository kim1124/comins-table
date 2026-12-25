// @vitest-environment jsdom
import * as React from "react";
import { act, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CominsTable, createCominsTableTransferCoordinator } from "../src";

type Row = { id: string; name: string; city: string };
const getRowId = (row: Row) => row.id;
const rows = (ids: string): Row[] => [...ids].map(id => ({ id, name: id, city: id }));
const Activity = (React as { Activity?: typeof React.Activity }).Activity!;

let host: HTMLDivElement;
let root: Root;
let hit: Element | null;
const elementFromPoint = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  hit = null;
  Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => hit });
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  if (elementFromPoint) Object.defineProperty(document, "elementFromPoint", elementFromPoint);
  else Reflect.deleteProperty(document, "elementFromPoint");
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const fire = (target: EventTarget, type: string, clientX = 0) => act(() => {
  target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons: type === "pointerup" ? 0 : 1, clientX }));
});

describe.skipIf(!("Activity" in React)).each([false, true])("feedback left when Activity hides the table (StrictMode: %s)", strict => {
  const render = (content: React.ReactNode) => act(() => root.render(strict ? <StrictMode>{content}</StrictMode> : content));

  it("does not show the transfer rejection tooltip again", () => {
    const coordinator = createCominsTableTransferCoordinator<Row>({ onTransfer: () => {} });
    const data = rows("a");
    const show = (mode: "visible" | "hidden") => render(<>
      <Activity mode={mode}><CominsTable columns={[{ field: "name" }]} data={data} getRowId={getRowId} rowProps={{ draggable: true }} data-testid="source" tableTransfer={{ coordinator, scope: "t", tableId: "source" }} /></Activity>
      <CominsTable columns={[{ field: "name" }]} data={data} getRowId={getRowId} data-testid="target" tableTransfer={{ coordinator, scope: "t", tableId: "target" }} />
    </>);
    const shown = () => document.body.textContent!.includes("Duplicate ID");
    const reject = () => {
      hit = host.querySelector("[data-testid='target'] [data-testid='row-a']");
      fire(host.querySelector("[data-testid='source'] [data-testid='row-drag-handle-a']")!, "pointerdown");
      fire(window, "pointerup");
      expect(shown()).toBe(true);
    };
    show("visible");
    for (let round = 0; round < 2; round++) {
      reject();
      show("hidden");
      show("visible");
      expect(shown()).toBe(false);
    }
    // 다시 보인 뒤의 새 알림은 정해진 시간 동안 보인다.
    reject();
    act(() => { vi.advanceTimersByTime(1000); });
    expect(shown()).toBe(true);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(shown()).toBe(false);
  });

  it.each(["column", "column group"])("does not keep a %s marked as resizing", kind => {
    const props = kind === "column" ? {} : { columnGroups: [{ id: "g", label: "G", children: ["name", "city"] }] };
    const show = (mode: "visible" | "hidden") => render(
      <Activity mode={mode}><CominsTable {...{ columns: [{ field: "name", width: 100 }, { field: "city", width: 100 }], data: rows("ab"), getRowId, ...props } as never} /></Activity>,
    );
    const resizing = () => host.querySelector("[data-resizing]") !== null;
    show("visible");
    const handle = () => host.querySelector(`[data-testid='${kind === "column" ? "resize-name" : "resize-group-g"}']`)!;
    for (let round = 0; round < 2; round++) {
      fire(handle(), "pointerdown", 100);
      expect(resizing()).toBe(true);
      show("hidden");
      show("visible");
      expect(resizing()).toBe(false);
    }
    fire(handle(), "pointerdown", 100);
    expect(resizing()).toBe(true);
    fire(window, "pointerup", 100);
    expect(resizing()).toBe(false);
  });
});
