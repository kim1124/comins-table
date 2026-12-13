// @vitest-environment jsdom
import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import * as React from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { CominsTable, useCominsViewport, type CominsViewportRequest } from "../src";

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);
const { act, Suspense, StrictMode, useLayoutEffect, useEffect, useState } = React;
const Activity = (Object.keys(React).includes("Activity") ? Reflect.get(React, "Activity") : undefined) as React.ComponentType<{ mode: "visible" | "hidden"; children: React.ReactNode }> | undefined;

const observation = vi.hoisted(() => ({ onUpdate: null as (() => void) | null, wrappers: new WeakMap<object, (action: unknown) => void>() }));
vi.mock("react", async () => {
  const real = await vi.importActual<typeof import("react")>("react");
  return {
    ...real,
    useState: ((initial: unknown) => {
      const [value, dispatch] = real.useState(initial);
      if (!initial || typeof initial !== "object" || !("initial" in initial) || !("data" in initial)) return [value, dispatch];
      let observed = observation.wrappers.get(dispatch);
      if (!observed) {
        observed = action => { observation.onUpdate?.(); dispatch(action); };
        observation.wrappers.set(dispatch, observed);
      }
      return [value, observed];
    }) as typeof real.useState,
  };
});

type Row = { id: number; name: string };
const blocked = new Promise<void>(() => {});
const columns = [{ field: "name", label: "Name" }];
const getRowId = (row: Row) => row.id;
const rows: Row[] = [{ id: 1, name: "Loaded A" }, { id: 2, name: "Loaded B" }];
const staleRows = rows.map(row => ({ ...row, name: "Retired row" }));

function Gate({ hide }: { hide: boolean }) {
  if (hide) throw blocked;
  return null;
}

it.each(["suspense-success", "suspense-error", ...(Activity ? ["activity-cancel"] : [])])("settles in actual Provider and Table with %s", async kind => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const requests: CominsViewportRequest[] = [];
  const pending: Array<{ resolve: (rows: Row[]) => void; reject: (error: Error) => void }> = [];
  let live!: ReturnType<typeof useCominsViewport<Row>>;
  function Owner() {
    live = useCominsViewport({
      queryKey: "A", rowCount: 2, blockSize: 2,
      getRows: request => {
        requests.push(request);
        return new Promise<Row[]>((resolve, reject) => { pending.push({ resolve, reject }); });
      },
    });
    return <CominsTable {...live.tableProps} columns={columns} getRowId={getRowId} />;
  }
  const show = (hide: boolean) => act(async () => {
    root.render(<StrictMode>{kind === "activity-cancel" && Activity
      ? <Activity mode={hide ? "hidden" : "visible"}><Owner /></Activity>
      : <Suspense fallback={<span>FALLBACK</span>}><Owner /><Gate hide={hide} /></Suspense>
    }</StrictMode>);
  });

  try {
    await show(false);
    expect(requests).toHaveLength(1);
    expect(live.data.requests[0]?.status).toBe("loading");
    await show(true);
    if (kind.startsWith("suspense")) expect(host.textContent).toContain("FALLBACK");
    expect(requests[0]!.signal.aborted).toBe(kind === "activity-cancel");

    if (kind !== "activity-cancel") {
      await act(async () => {
        if (kind === "suspense-error") pending[0]!.reject(new Error("source"));
        else pending[0]!.resolve(rows);
      });
    }
    await show(false);

    if (kind === "suspense-error") {
      expect(live.data.requests.map(request => request.status)).toEqual(["error"]);
      expect(requests).toHaveLength(1);
      const button = host.querySelector<HTMLButtonElement>("[data-testid='viewport-retry']");
      expect(button).not.toBeNull();
      await act(async () => { button!.click(); });
    }
    if (kind === "suspense-error" || kind === "activity-cancel") {
      expect(requests.map(request => request.startIndex)).toEqual([0, 0]);
      expect(requests[0]!.requestId).not.toEqual(requests[1]!.requestId);
      if (kind === "activity-cancel") {
        await act(async () => { pending[0]!.resolve(staleRows); });
        expect(live.data.requests[0]?.requestId).toBe(requests[1]!.requestId);
        expect(live.data.blocks).toHaveLength(0);
      }
      await act(async () => { pending[1]!.resolve(rows); });
    } else {
      expect(requests).toHaveLength(1);
    }
    expect(live.data.requests).toHaveLength(0);
    expect(live.data.blocks.map(block => block.rows)).toEqual([rows]);
    expect(host.querySelector("[data-testid='row-1']")?.textContent).toContain("Loaded A");
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

function makeRequest(signal: AbortSignal, requestId: string): CominsViewportRequest {
  return { revision: "A", requestId, startIndex: 0, endIndex: 2, retainRange: { startIndex: 0, endIndex: 2 }, signal };
}

it("uses the new datasource for a descendant layout request after a generation change", async () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const calls: string[] = [];
  type Request = ReturnType<typeof useCominsViewport<Row>>["tableProps"]["onViewportRequest"];
  function Prefetch({ request }: { request: Request }) {
    useLayoutEffect(() => {
      const current = makeRequest(new AbortController().signal, "prefetch");
      void request({ ...current, revision: "B" });
    }, [request]);
    return null;
  }
  function Owner({ queryKey, showTable = false }: { queryKey: string; showTable?: boolean }) {
    const { tableProps } = useCominsViewport<Row>({
      queryKey, rowCount: 2, blockSize: 2,
      getRows(request) {
        calls.push(`${queryKey} for ${request.revision}`);
        return rows.map(row => ({ ...row, name: `from-${queryKey}` }));
      },
    });
    if (showTable) return <CominsTable {...tableProps} columns={columns} getRowId={getRowId} />;
    return queryKey === "B" ? <Prefetch request={tableProps.onViewportRequest} /> : null;
  }
  try {
    await act(async () => { root.render(<Owner queryKey="A" />); });
    await act(async () => { root.render(<Owner queryKey="B" />); });
    await act(async () => { root.render(<Owner queryKey="B" showTable />); });
    expect(calls).toEqual(["B for B"]);
    expect(host.querySelector("[data-testid='row-1']")?.textContent).toContain("from-B");
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("acknowledges a request that begins in the executor microtask after a Suspense hide", async () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const startedWhileHidden: boolean[] = [];
  let reveal!: () => void;
  function Owner() {
    const { tableProps } = useCominsViewport({
      queryKey: "A", rowCount: 2, blockSize: 2,
      getRows() {
        startedWhileHidden.push(host.textContent?.includes("FALLBACK") === true);
        return rows;
      },
    });
    return <CominsTable {...tableProps} columns={columns} getRowId={getRowId} />;
  }
  function App() {
    const [hide, setHide] = useState(false);
    useLayoutEffect(() => {
      setHide(true);
      reveal = () => setHide(false);
    }, []);
    return <Suspense fallback={<span>FALLBACK</span>}><Owner /><Gate hide={hide} /></Suspense>;
  }
  try {
    await act(async () => { root.render(<App />); });
    expect(host.textContent).toContain("FALLBACK");
    expect(startedWhileHidden).toEqual([true]);
    await act(async () => { reveal(); });
    expect(host.querySelector("[data-testid='row-1']")?.textContent).toContain("Loaded A");
    expect(startedWhileHidden).toEqual([true]);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("never dispatches cancel in the deletion layout phase or late completion after passive disposal", async () => {
  const root = createRoot(document.createElement("div"));
  const controller = new AbortController();
  const otherController = new AbortController();
  const pending: Array<(rows: Row[]) => void> = [];
  let live!: ReturnType<typeof useCominsViewport<Row>>;
  let passiveDisposed = false;
  let retiredUpdates = 0;
  function Owner() {
    live = useCominsViewport({
      queryKey: "A", rowCount: 2, blockSize: 2,
      getRows: () => new Promise<Row[]>(resolve => { pending.push(resolve); }),
    });
    useEffect(() => () => { passiveDisposed = true; }, []);
    return null;
  }
  function App({ show }: { show: boolean }) {
    useLayoutEffect(() => {
      if (!show) {
        expect(passiveDisposed).toBe(false);
        observation.onUpdate = () => { retiredUpdates++; };
        controller.abort();
      }
    }, [show]);
    return show ? <Owner /> : null;
  }
  try {
    await act(async () => { root.render(<App show />); });
    let cancelled!: Promise<void>;
    let finishing!: Promise<void>;
    await act(async () => {
      cancelled = live.tableProps.onViewportRequest(makeRequest(controller.signal, "cancel"));
      finishing = live.tableProps.onViewportRequest(makeRequest(otherController.signal, "late"));
    });
    expect(pending).toHaveLength(2);
    expect(live.data.requests[0]?.status).toBe("loading");
    await act(async () => { root.render(<App show={false} />); });
    expect(passiveDisposed).toBe(true);
    await act(async () => { pending[1]!(staleRows); await finishing; await cancelled; });
    expect(retiredUpdates).toBe(0);
  } finally {
    observation.onUpdate = null;
    await act(async () => root.unmount());
  }
});

it("releases old viewport options and their callback closures across generations", () => {
  const fixture = resolve(dirname(fileURLToPath(import.meta.url)), "fixtures/viewport-provider-lifetime.mjs");
  execFileSync(process.execPath, ["--expose-gc", fixture], { encoding: "utf8", timeout: 5_000 });
});
