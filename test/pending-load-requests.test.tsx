// @vitest-environment jsdom
import { act, StrictMode, useLayoutEffect, useState, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CominsTable, createCominsViewportData, reduceCominsViewportData, useCominsViewport,
  type CominsLazyLoadRequest, type CominsViewportRequest,
} from "../src";
import { planViewportRequests } from "../src/core/viewport/requests";

type Row = { id: number; name: string };
const getRowId = (row: Row) => row.id;
const columns = [{ field: "name", label: "Name" }];
const rows = (from: number, to: number): Row[] => Array.from({ length: to - from }, (_, index) => ({ id: from + index, name: `R${from + index}` }));

let host: HTMLDivElement;
let root: Root;
/** 다음 커밋의 부모 layout effect에서 한 번 실행한다. 표는 아직 새 data를 조정하지 않았다. */
let beforeReconcile: (() => void) | null;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  beforeReconcile = null;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });
function Parent({ children }: { children: ReactNode }) {
  useLayoutEffect(() => { const run = beforeReconcile; beforeReconcile = null; run?.(); });
  return <>{children}</>;
}

describe.each([false, true])("load requests during an update (StrictMode: %s)", strict => {
  const render = (content: ReactNode) => act(async () => root.render(strict ? <StrictMode>{content}</StrictMode> : content));
  const scroll = () => { host.querySelector(".comins-table__body-viewport")!.dispatchEvent(new Event("scroll")); };

  describe("onLazyLoad", () => {
    const offsets = async (when: "before reconciliation" | "after reconciliation", next: Row[]) => {
      const requests: CominsLazyLoadRequest[] = [];
      const onLazyLoad = (request: CominsLazyLoadRequest) => { if (request.reason === "scroll") requests.push(request); };
      const show = (data: Row[]) => render(
        <Parent><CominsTable columns={columns} data={data} getRowId={getRowId} lazyLoad lazyLoadBatchSize={5} hasMoreRows onLazyLoad={onLazyLoad} /></Parent>,
      );
      await show(rows(0, 5));
      await act(async () => scroll());
      if (when === "before reconciliation") beforeReconcile = scroll;
      await show(next);
      if (when === "after reconciliation") await act(async () => scroll());
      // 막힌 상태가 남지 않아 다음 스크롤도 계속 요청한다.
      await act(async () => scroll());
      return requests.map(request => request.offset);
    };
    it.each(["before reconciliation", "after reconciliation"] as const)("asks for the rows after the new page when scrolled %s", async when => {
      expect(await offsets(when, rows(0, 10))).toEqual([5, 10, 10]);
    });
    it.each(["before reconciliation", "after reconciliation"] as const)("uses the shorter data when scrolled %s", async when => {
      expect(await offsets(when, rows(20, 23))).toEqual([5, 3, 3]);
    });
  });

  it("asks the new onLazyLoad for the new rows when a sibling before the table scrolls it", async () => {
    const calls: string[] = [];
    let scrollNow = false;
    function Sibling() { useLayoutEffect(() => { if (scrollNow) { scrollNow = false; scroll(); } }); return null; }
    const show = (name: string, data: Row[]) => render(<><Sibling /><CominsTable columns={columns} data={data} getRowId={getRowId} lazyLoad hasMoreRows
      onLazyLoad={({ offset, reason }) => { if (reason === "scroll") calls.push(`${name}:${offset}`); }} /></>);
    await show("old", rows(0, 5));
    scrollNow = true;
    await show("new", rows(20, 23));
    expect(calls).toEqual(["new:3"]);
  });

  describe("onLoadMore", () => {
    const loader = () => {
      const onLoadMore = vi.fn();
      const show = (data: Row[], loadingMore = false) => render(
        <Parent><CominsTable columns={columns} data={data} getRowId={getRowId} infiniteScroll hasMoreRows loadingMore={loadingMore} onLoadMore={onLoadMore} pagination={{ pageIndex: 0, pageSize: 100 }} /></Parent>,
      );
      return { onLoadMore, show, bottom: () => act(async () => scroll()) };
    };
    const first = rows(0, 5);
    it.each([
      ["other rows", rows(100, 105)],
      ["the same IDs loaded again", rows(0, 5)],
      ["the same first row", [first[0]!, ...rows(101, 105)]],
    ])("asks again after a list of the same length replaces the rows: %s", async (_name, next) => {
      const { onLoadMore, show, bottom } = loader();
      await show(first);
      await bottom();
      await show(first, true);
      await show(next);
      await bottom();
      await bottom();
      expect(onLoadMore).toHaveBeenCalledTimes(2);
    });
    it("does not ask again when the same rows arrive in a new array", async () => {
      const { onLoadMore, show, bottom } = loader();
      await show(first);
      await bottom();
      await show([...first]);
      await bottom();
      expect(onLoadMore).toHaveBeenCalledTimes(1);
    });
    it("keeps asking after appended rows and stops while loading", async () => {
      const { onLoadMore, show, bottom } = loader();
      await show(first);
      await bottom();
      await show([...first, ...rows(5, 10)], true);
      await bottom();
      expect(onLoadMore).toHaveBeenCalledTimes(1);
      await show([...first, ...rows(5, 10)]);
      await bottom();
      expect(onLoadMore).toHaveBeenCalledTimes(2);
    });
  });

  it("sends a Viewport request that has not started yet to the latest onViewportRequest", async () => {
    const calls: string[] = [];
    function Direct() {
      const [token, setToken] = useState("old");
      const [data] = useState(() => createCominsViewportData<Row>({ revision: "a", rowCount: 4, blockSize: 2 }));
      useLayoutEffect(() => { setToken("new"); }, []);
      return <CominsTable data={data} columns={columns} getRowId={getRowId} viewportDatasource={{ revision: "a" }} onViewportRequest={() => { calls.push(token); }} />;
    }
    await render(<Direct />);
    expect(calls).toEqual(["new", "new"]);
  });

  it.each([1, 2, 3])("retries a failed Viewport block once for %s Retry clicks", async clicks => {
    const started: number[] = [];
    let waiting: (() => void)[] = [];
    let fail = true;
    // 토큰 갱신처럼 request 이벤트를 늦게 반영하는 소비자.
    function Late() {
      const [data, setData] = useState(() => createCominsViewportData<Row>({ revision: "a", rowCount: 2, blockSize: 2 }));
      const load = async (request: CominsViewportRequest) => {
        started.push(request.startIndex);
        await new Promise<void>(resolve => waiting.push(resolve));
        setData(current => reduceCominsViewportData(current, { type: "request", request }));
        setData(current => reduceCominsViewportData(current, fail ? { type: "error", request } : { type: "success", request, rows: rows(0, 2) }));
      };
      return <CominsTable data={data} columns={columns} getRowId={getRowId} viewportDatasource={{ revision: "a" }} onChangeData={setData} onViewportRequest={load} />;
    }
    const settle = () => act(async () => { const run = waiting; waiting = []; run.forEach(resolve => resolve()); });
    await render(<Late />);
    await settle();
    fail = false;
    const before = started.length;
    for (let index = 0; index < clicks; index += 1) {
      await act(async () => host.querySelector<HTMLElement>("[data-testid='viewport-retry']")!.click());
    }
    await settle();
    await settle();
    expect(started.slice(before)).toEqual([0]);
    expect(host.querySelector("[data-testid='cell-0-name']")!.textContent).toBe("R0");
  });

  it("ignores data that an earlier query's onChangeData reports", async () => {
    let current!: ReturnType<typeof useCominsViewport<Row>>;
    const edits = vi.fn();
    function Harness({ queryKey }: { queryKey: string }) {
      current = useCominsViewport<Row>({ rowCount: 2, blockSize: 2, queryKey, getRows: () => rows(0, 2), onEdit: changes => edits(queryKey, changes) });
      return null;
    }
    const edit = (viewport: typeof current) => act(() => viewport.tableProps.onChangeData(
      reduceCominsViewportData(viewport.data, { type: "patch", changes: [{ index: 0, row: { id: 0, name: "edited" } }] }),
    ));
    const load = async () => {
      const request = { revision: current.data.revision, requestId: "1", startIndex: 0, endIndex: 2, retainRange: { startIndex: 0, endIndex: 2 }, signal: new AbortController().signal };
      await act(async () => { await current.tableProps.onViewportRequest(request); });
    };
    await render(<Harness queryKey="a" />);
    await load();
    const old = current;
    await render(<Harness queryKey="b" />);
    await load();
    edit(old);
    expect(edits).not.toHaveBeenCalled();
    edit(current);
    expect(edits.mock.calls.map(([queryKey]) => queryKey)).toEqual(["b"]);
    // 같은 queryKey로 돌아와도 앞서 닫힌 질의의 수정은 전달하지 않는다.
    await render(<Harness queryKey="a" />);
    edit(old);
    expect(edits).toHaveBeenCalledOnce();
  });
});

it("consumes a retry of a running block even when no request slot is free", () => {
  const data = createCominsViewportData<Row>({ revision: "a", rowCount: 6, blockSize: 2 });
  const active = [0, 2].map(startIndex => ({ done: false, request: { startIndex, endIndex: startIndex + 2, requestId: `r${startIndex}`, revision: "a", retainRange: { startIndex: 0, endIndex: 6 } } }));
  const plan = planViewportRequests({ data, range: { startIndex: 0, endIndex: 6 }, active, retryStarts: [2, 4], maxConcurrent: 2 });
  // 실행 중인 블록의 재시도만 소비하고, 자리가 없어 못 보낸 블록의 재시도는 남긴다.
  expect(plan.consumedRetryStarts).toEqual([2]);
  expect(plan.startRanges).toEqual([]);

  // 앞에 자리가 없어 못 보낸 블록이 있어도 뒤의 실행 중인 블록까지 확인한다.
  const later = [2, 4].map(startIndex => ({ done: false, request: { startIndex, endIndex: startIndex + 2, requestId: `r${startIndex}`, revision: "a", retainRange: { startIndex: 0, endIndex: 6 } } }));
  expect(planViewportRequests({ data, range: { startIndex: 0, endIndex: 6 }, active: later, retryStarts: [4], maxConcurrent: 2 }))
    .toMatchObject({ consumedRetryStarts: [4], startRanges: [] });
});

it("keeps a retry while the failed request it replaces is still settling", () => {
  const request = { startIndex: 0, endIndex: 2, requestId: "r0", revision: "a", retainRange: { startIndex: 0, endIndex: 2 } };
  const failed = reduceCominsViewportData(
    reduceCominsViewportData(createCominsViewportData<Row>({ revision: "a", rowCount: 2, blockSize: 2 }), { type: "request", request: { ...request, signal: new AbortController().signal } }),
    { type: "error", request: { ...request, signal: new AbortController().signal } },
  );
  const plan = (done: boolean) => planViewportRequests({ data: failed, range: { startIndex: 0, endIndex: 2 }, active: [{ done, request }], retryStarts: [0] });
  expect(plan(false)).toMatchObject({ consumedRetryStarts: [], startRanges: [] });
  expect(plan(true)).toMatchObject({ consumedRetryStarts: [0], releaseRequestIds: ["r0"], startRanges: [{ startIndex: 0, endIndex: 2 }] });
});
