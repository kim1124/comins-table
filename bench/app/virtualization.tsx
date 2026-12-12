import { useCallback, useMemo, useRef, useState } from "react";
import { CominsTable, type CominsTableColumn, type CominsTableRef } from "../../src";
import { useBench } from "./use-bench";

type Row = { id: number; name: string; value: number };
const ROWS = 100_000;
const createRows = (): Row[] => Array.from({ length: ROWS }, (_, id) => ({ id, name: `Row ${id}`, value: id * 2 }));

export function VirtualizationPage() {
  const ref = useRef<CominsTableRef<Row>>(null);
  const [rows, setRows] = useState(createRows);
  const columns = useMemo<CominsTableColumn<Row>[]>(() => [{ field: "id", label: "id", width: 120 }, { field: "name", label: "name", width: 240 }, { field: "value", label: "value", width: 160 }], []);
  const getRowId = useCallback((row: Row) => row.id, []);
  // 10만 행 전부가 아니라 배열 자체와 1,000행마다 한 건을 등록한다.
  const container = useBench(() => ({ data: [rows], row: rows.filter((_, index) => index % 1000 === 0), callback: [getRowId, setRows], ref: [ref.current!] }), () => rows[0]!);
  return (
    <main data-page="feature" ref={container}>
      <CominsTable columns={columns} data={rows} getRowId={getRowId} onChangeData={setRows} ref={ref} rowHeight={36} style={{ height: 500 }} virtualized />
    </main>
  );
}
