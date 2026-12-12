import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CominsTable, type CominsLazyLoadRequest, type CominsTableColumn, type CominsTableRef } from "../../src";
import { track } from "./probe";
import { holdRequests, request, untilAborted } from "./server";
import { useBench } from "./use-bench";

type Row = { id: number; name: string };
const BATCH = 40, TOTAL = 400;
const createRows = (offset: number): Row[] => Array.from({ length: BATCH }, (_, index) => ({ id: offset + index, name: `Row ${offset + index}` }));
// 붙잡힌 응답이 컴포넌트 scope를 잡지 않도록 모듈 함수로 둔다. 남는 보유는 SDK 몫이다.
const requestRows = (offset: number) => request(() => { const rows = createRows(offset); track("row", rows[0]!); return rows; });
const ignore = () => {};
const getRowId = (row: Row) => row.id;

export function LazyLoadPage() {
  const lazyRef = useRef<CominsTableRef<Row>>(null);
  const infiniteRef = useRef<CominsTableRef<Row>>(null);
  const [lazyRows, setLazyRows] = useState<Row[]>([]);
  const [infiniteRows, setInfiniteRows] = useState(() => createRows(0));
  const [lazyPending, setLazyPending] = useState(0);
  const [infinitePending, setInfinitePending] = useState(0);
  const lifetime = useRef<AbortController | null>(null);
  const columns = useMemo<CominsTableColumn<Row>[]>(() => [{ field: "id", label: "id", width: 100 }, { field: "name", label: "name", width: 200 }], []);

  const load = useCallback((offset: number, signal: AbortSignal, setRows: typeof setLazyRows, setPending: typeof setLazyPending) => {
    const raw = requestRows(offset);
    track("promise", raw);
    setPending(value => value + 1);
    untilAborted(raw, signal).then(rows => {
      if (!rows) return;
      setRows(current => [...current, ...rows]);
      setPending(value => value - 1);
    }, ignore);
    return raw;
  }, []);
  // SDK에는 취소를 무시하는 raw promise를 그대로 돌려준다(공개 타입이 허용하는 사용법).
  const onLazyLoad = useCallback((next: CominsLazyLoadRequest) => {
    track("signal", next.signal);
    return load(next.offset, next.signal, setLazyRows, setLazyPending) as unknown as Promise<void>;
  }, [load]);
  const onLoadMore = () => { void load(infiniteRows.length, lifetime.current!.signal, setInfiniteRows, setInfinitePending).catch(ignore); };
  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    return () => controller.abort();
  }, []);
  const container = useBench(() => ({ row: infiniteRows, callback: [onLazyLoad, setLazyRows, setInfiniteRows], ref: [lazyRef.current!, infiniteRef.current!] }), () => infiniteRows[0]!);
  return (
    <main data-page="feature" ref={container}>
      <button data-hold onClick={() => holdRequests(true)} type="button">hold</button>
      <div className="bench-split">
        <section data-pending={lazyPending} data-rows={lazyRows.length} data-table="lazy">
          <CominsTable columns={columns} data={lazyRows} getRowId={getRowId} hasMoreRows={lazyRows.length < TOTAL} lazyLoad lazyLoadBatchSize={BATCH}
            onLazyLoad={onLazyLoad} pagination={{ pageIndex: 0, pageSize: TOTAL }} ref={lazyRef} rowHeight={36} style={{ height: 400 }} virtualized />
        </section>
        <section data-pending={infinitePending} data-rows={infiniteRows.length} data-table="infinite">
          <CominsTable columns={columns} data={infiniteRows} getRowId={getRowId} hasMoreRows={infiniteRows.length < TOTAL} infiniteScroll
            onLoadMore={onLoadMore} pagination={{ pageIndex: 0, pageSize: TOTAL }} ref={infiniteRef} rowHeight={36} style={{ height: 400 }} virtualized />
        </section>
      </div>
    </main>
  );
}
