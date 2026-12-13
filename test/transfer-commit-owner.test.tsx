// @vitest-environment jsdom
import { act, startTransition, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { CominsTable, createCominsTableTransferCoordinator } from "../src";
import { getCominsTableTransferRegistration } from "../src/react/table-transfer";

type Row = { id: number; name: string };
const data: Row[] = [{ id: 1, name: "First" }];
const columns = [{ field: "name" as const }];
const getRowId = (row: Row) => row.id;

it("publishes table transfer callbacks only after commit", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const coordinator = createCominsTableTransferCoordinator<Row>({ onTransfer: vi.fn() });
  const original = { coordinator, scope: "scope", tableId: "table", canTransfer: vi.fn(() => true) };
  const next = { ...original, canTransfer: vi.fn(() => false) };
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  let release!: () => void;
  let pending = true;
  const resource = new Promise<void>(resolve => { release = () => { pending = false; resolve(); }; });
  const Blocker = vi.fn(function Blocker({ blocked }: { blocked: boolean }) {
    if (blocked && pending) throw resource;
    return null;
  });

  function tree(blocked: boolean, config: typeof original) {
    return <Suspense fallback={<output>Waiting</output>}>
      <CominsTable columns={columns} data={data} getRowId={getRowId} tableTransfer={config} />
      <Blocker blocked={blocked} />
    </Suspense>;
  }

  try {
    await act(async () => { root.render(tree(false, original)); });
    const registration = getCominsTableTransferRegistration(coordinator, "scope", "table")!;
    expect(registration.getSnapshot()?.config.canTransfer).toBe(original.canTransfer);
    const originalDom = host.querySelector("[data-comins-table-instance-id]");
    await act(async () => { startTransition(() => root.render(tree(true, next))); });
    expect(Blocker).toHaveBeenCalledWith({ blocked: true }, undefined);
    expect(host.querySelector("[data-comins-table-instance-id]")).toBe(originalDom);
    expect(registration.getSnapshot()?.config.canTransfer).toBe(original.canTransfer);
    await act(async () => { release(); await resource; });
    expect(getCominsTableTransferRegistration(coordinator, "scope", "table")).toBe(registration);
    expect(registration.getSnapshot()?.config.canTransfer).toBe(next.canTransfer);
  } finally {
    release();
    await act(async () => { root.unmount(); });
    host.remove();
    vi.unstubAllGlobals();
  }
});


it("clears the transfer snapshot when a registration is retained across table unmount", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const coordinator = createCominsTableTransferCoordinator<Row>({ onTransfer: vi.fn() });
  const config = { coordinator, scope: "scope", tableId: "table" };
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);

  try {
    act(() => root.render(<CominsTable columns={columns} data={data} getRowId={getRowId} tableTransfer={config} />));
    const registration = getCominsTableTransferRegistration(coordinator, "scope", "table")!;
    expect(registration.getSnapshot()?.endpoint.data).toBe(data);
    act(() => root.render(null));
    expect(getCominsTableTransferRegistration(coordinator, "scope", "table")).toBeNull();
    expect(registration.getSnapshot()).toBeNull();
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
