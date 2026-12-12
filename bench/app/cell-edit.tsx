import { useMemo, useRef, useState } from "react";
import { CominsTable, type CominsTableColumn, type CominsTableRef } from "../../src";
import { track } from "./probe";
import { useBench } from "./use-bench";

type Row = { id: string; name: string };
const createRows = (): Row[] => Array.from({ length: 30 }, (_, index) => ({ id: `row-${index}`, name: `n${index}` }));
const getRowId = (row: Row) => row.id;

export function CellEditPage() {
  const ref = useRef<CominsTableRef<Row>>(null);
  const [rows, setRows] = useState(createRows);
  // 확정된 입력은 표가 onChangeData로 돌려준다. 편집기는 선택된 행 하나에만 나타난다.
  const columns = useMemo<CominsTableColumn<Row>[]>(() => [
    { field: "name", id: "edit", label: "edit", width: 240, cell: { components: [{
      type: "input", props: ({ value }: { value: unknown }) => ({ "aria-label": "edit", value: String(value) }),
    }] } },
    { field: "name", id: "committed", label: "committed", width: 240, cell: { render: ({ value }) => <span data-committed={String(value)}>{String(value)}</span> } },
  ] as CominsTableColumn<Row>[], []);
  const container = useBench(() => ({ row: rows, callback: [setRows], ref: [ref.current!] }), () => rows[0]!);
  return (
    <main data-page="feature" ref={container}>
      <CominsTable columns={columns} data={rows} getRowId={getRowId} onChangeData={next => { track("row", ...next); setRows(next); }} pagination={{ pageIndex: 0, pageSize: 30 }} ref={ref} style={{ height: 500 }} />
    </main>
  );
}
