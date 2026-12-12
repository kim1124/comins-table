import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CominsTable, useCominsViewport, type CominsTableColumn, type CominsTableRef, type CominsViewportRequest } from "../../src";
import { track } from "./probe";
import { holdRequests, request } from "./server";
import { useBench } from "./use-bench";

type Row = { id: number; query: string };
// 붙잡힌 응답이 컴포넌트 scope를 잡지 않도록 모듈 함수로 둔다. 남는 보유는 SDK 몫이다.
let lastRow: Row = { id: -1, query: "" };
const requestRows = (startIndex: number, count: number, query: string) => request(() => {
  const rows = Array.from({ length: count }, (_, offset) => ({ id: startIndex + offset, query }));
  track("row", rows[0]!);
  lastRow = rows[0]!;
  return rows;
});
const getRowId = (row: Row) => row.id;

export function ViewportPage() {
  const ref = useRef<CominsTableRef<Row>>(null);
  const [query, setQuery] = useState("A");
  const columns = useMemo<CominsTableColumn<Row>[]>(() => [
    { field: "id", label: "id", width: 120 },
    { field: "query", label: "query", width: 240, cell: { render: ({ row, value }) => <span data-cell={`${value}-${row.id}`}>{String(value)}</span> } },
  ], []);
  // signal을 일부러 무시한다. 취소를 지키지 않는 서버에서도 퇴역한 표가 풀려야 한다.
  const getRows = useCallback(({ startIndex, endIndex, signal }: CominsViewportRequest) => {
    track("signal", signal);
    return requestRows(startIndex, endIndex - startIndex, query);
  }, [query]);
  const viewport = useCominsViewport<Row>({ rowCount: 100_000, queryKey: query, getRows, blockSize: 50, cacheSize: 4 });
  track("data", viewport.data);
  const container = useBench(() => ({ callback: [getRows, setQuery], ref: [ref.current!] }), () => lastRow);
  // 주입 대상으로 쓴 뒤 픽스처 자신의 참조를 놓는다(위 useBench의 정리보다 뒤에 실행된다).
  useEffect(() => () => { lastRow = { id: -1, query: "" }; }, []);
  return (
    <main data-page="feature" data-query={query} ref={container}>
      <button data-query-button="A" onClick={() => setQuery("A")} type="button">A</button>
      <button data-query-button="B" onClick={() => setQuery("B")} type="button">B</button>
      <button data-hold onClick={() => holdRequests(true)} type="button">hold</button>
      <CominsTable {...viewport.tableProps} columns={columns} getRowId={getRowId} ref={ref} rowHeight={36} style={{ height: 500 }} />
    </main>
  );
}
