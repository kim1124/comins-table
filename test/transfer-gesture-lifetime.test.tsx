// @vitest-environment jsdom
import { act, Activity, StrictMode, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { CominsTable, createCominsTableTransferCoordinator } from "../src";

type Row = { id: string; groupId: string; name: string };
type Group = { id: string };
const columns = [{ field: "name" }];
const getRowId = (row: Row) => row.id;
const getGroupId = (group: Group) => group.id;
const getRowGroupId = (row: Row) => row.groupId;
const updateRowGroup = ({ row, toGroupId }: { row: Row; toGroupId: string | number }) => ({
  ...row, groupId: String(toGroupId),
});
const sourceRows = [{ id: "row-a", groupId: "group-a", name: "A" }];
const targetRows = [{ id: "row-b", groupId: "group-b", name: "B" }];
const sourceGroups = [{ id: "group-a" }];
const targetGroups = [{ id: "group-b" }];

it.each([
  { kind: "group", boundary: "remove source" },
  { kind: "group", boundary: "remove target" },
  { kind: "group", boundary: "hide target" },
  { kind: "row", boundary: "hide target" },
] as const)("does not publish a stale $kind target when canTransfer does $boundary", ({ kind, boundary }) => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const onTransfer = vi.fn();
  const onCanTransfer = vi.fn();
  const coordinator = createCominsTableTransferCoordinator<Row, Group>({ onTransfer });
  const point = Object.getOwnPropertyDescriptor(document, "elementFromPoint");

  function Tables() {
    const [changed, setChanged] = useState(false);
    return (
      <>
        {!(changed && boundary === "remove source") && (
          <CominsTable
            data-testid="source" columns={columns} data={sourceRows} getRowId={getRowId}
            rowProps={{ draggable: true }}
            rowGrouping={{
              getGroupId, getRowGroupId, setRowGroupId: updateRowGroup, groupDraggable: true,
              expandedGroupIds: ["group-a"], groups: sourceGroups,
            }}
            tableTransfer={{ coordinator, scope: "gesture", tableId: "source" }}
          />
        )}
        {!(changed && boundary === "remove target") && (
          <Activity mode={changed && boundary === "hide target" ? "hidden" : "visible"}>
            <CominsTable
              data-testid="target" columns={columns} data={targetRows} getRowId={getRowId}
              rowGrouping={{
                getGroupId, getRowGroupId, setRowGroupId: updateRowGroup,
                expandedGroupIds: ["group-b"], groups: targetGroups,
              }}
              tableTransfer={{
                coordinator, scope: "gesture", tableId: "target",
                canTransfer: () => {
                  onCanTransfer();
                  flushSync(() => setChanged(true));
                  return true;
                },
              }}
            />
          </Activity>
        )}
      </>
    );
  }

  try {
    act(() => root.render(<StrictMode><Tables /></StrictMode>));
    const from = kind === "group" ? "group-drag-handle-group-a" : "row-drag-handle-row-a";
    const into = kind === "group" ? "group-row-group-b" : "row-row-b";
    const source = host.querySelector<HTMLElement>(`[data-testid="${from}"]`)!;
    const target = host.querySelector<HTMLElement>(`[data-testid="${into}"]`)!;
    let hit: HTMLElement = source;
    Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => hit });

    act(() => source.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0, buttons: 1 })));
    hit = target;
    act(() => window.dispatchEvent(new MouseEvent("pointermove", { bubbles: true, buttons: 1 })));
    expect(onCanTransfer).toHaveBeenCalledOnce();
    expect(target.hasAttribute(`data-comins-${kind}-drop-valid`)).toBe(false);

    act(() => window.dispatchEvent(new MouseEvent("pointerup", { bubbles: true, button: 0 })));
    expect(onTransfer).not.toHaveBeenCalled();
  } finally {
    act(() => root.unmount());
    host.remove();
    if (point) Object.defineProperty(document, "elementFromPoint", point);
    else Reflect.deleteProperty(document, "elementFromPoint");
    vi.unstubAllGlobals();
  }
});
