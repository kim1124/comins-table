import { useEffect, useMemo, useRef, useState } from "react";
import { CominsTable, type CominsTableColumn, type CominsTableRef } from "../../src";
import { track } from "./probe";
import { useBench } from "./use-bench";

type Row = { id: string; first: string; second: string };
const createRows = (): Row[] => Array.from({ length: 12 }, (_, index) => ({ id: `row-${index}`, first: `f${index}`, second: `s${index}` }));
const getRowId = (row: Row) => row.id;

export function ClipboardPage() {
  const ref = useRef<CominsTableRef<Row>>(null);
  const [rows, setRows] = useState(createRows);
  const [commits, setCommits] = useState(0);
  const [copied, setCopied] = useState("");
  const columns = useMemo<CominsTableColumn<Row>[]>(() => [
    { field: "first", label: "first", width: 240, cell: { render: ({ value }) => <span data-value={String(value)}>{String(value)}</span> } },
    { field: "second", label: "second", width: 240 },
  ], []);
  useEffect(() => {
    // 사용자의 OS 클립보드를 읽거나 덮지 않도록, 포커스된 셀에 clipboard 이벤트만 직접 보낸다.
    let text = "";
    const key = (event: KeyboardEvent) => {
      if (event.key !== "F7" && event.key !== "F8") return;
      const clipboardData = new DataTransfer();
      if (event.key === "F8") clipboardData.setData("text/plain", text);
      document.activeElement!.dispatchEvent(new ClipboardEvent(event.key === "F7" ? "copy" : "paste", { bubbles: true, cancelable: true, clipboardData }));
      if (event.key === "F7") { text = clipboardData.getData("text/plain"); setCopied(text.replace(/\s+/gu, ",")); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const change = (next: Row[]) => { track("row", ...next); setRows(next); setCommits(value => value + 1); };
  const container = useBench(() => ({ row: rows, callback: [setRows, setCommits], ref: [ref.current!] }), () => rows[0]!);
  return (
    <main data-commits={commits} data-copied={copied} data-page="feature" ref={container}>
      <CominsTable cellSelection clipboard clipboardPaste columns={columns} data={rows} fillHandle getRowId={getRowId} onChangeData={change}
        pagination={{ pageIndex: 0, pageSize: 12 }} ref={ref} rowSelectionOnClick={false} />
    </main>
  );
}
