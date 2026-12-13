import { useEffect, useMemo, useRef, useState } from "react";
import { CominsTable, type CominsTableColumn } from "../../../src";
import type { CominsXlsxExportStyles, CominsXlsxImportRow } from "../../../src/xlsx";
import { FeatureSampleSection } from "../components/FeatureSampleSection";
import { ExportFormatIcon } from "../components/ExportFormatIcon";
import { FileImportControl } from "../components/FileImportControl";
import { Button } from "../components/ui/button";
import { defineLocalizedText, usePlaygroundLocale } from "../i18n/playground-locale";
import type { XlsxFileRequest, XlsxFileResponse, XlsxFileResult } from "./xlsx-file.protocol";
import { usePlaygroundDownload } from "./use-playground-download";
type Row = { id: string; name: string; score: number; active: boolean; date: string | null };

function previewChecksum(rows: readonly Row[]) {
  let hash = 2166136261;
  for (const { id, name, score, active, date } of rows) {
    const fields = JSON.stringify([id, name, score, active, date]);
    for (let index = 0; index < fields.length; index++) {
      hash = Math.imul(hash ^ fields.charCodeAt(index), 16777619);
    }
  }
  return (hash >>> 0).toString(16);
}
function createRows(count: number): Row[] {
  return Array.from({ length: count }, (_, i) => ({
    id: String(i + 1).padStart(5, "0"), name: `Row ${i + 1}`, score: i,
    active: i % 2 === 0, date: i % 3 === 0 ? "2026-10-12" : null,
  }));
}
const initial = createRows(1000);
const exportStyles: Record<string, CominsXlsxExportStyles> = {
  comins: { theme: "comins" },
  plain: { theme: "plain" },
  custom: { header: { backgroundColor: "#1D4ED8", textColor: "#FFFFFF" }, headerHeight: 28,
    columns: { name: { width: 24 }, score: { width: 14, body: { format: "#,##0.00", align: "right" } } } },
};
const emptySheets: readonly string[] = [];
const headers = ["id", "name", "score", "active", "date"];
const columns: CominsTableColumn<Row>[] = [
  { field: "id", label: "ID", width: 90 }, { field: "name", label: "Name", minWidth: 150 },
  { field: "score", label: "Score", width: 90 }, { field: "active", label: "Active", width: 90 }, { field: "date", label: "Date", minWidth: 130 },
];
function mapRows(payload: readonly CominsXlsxImportRow[]): Row[] {
  const ids = new Set<string>();
  const rows = payload.map(({ cells, headers: importedHeaders }) => {
    if (importedHeaders?.join(",") !== headers.join(",") || cells.length !== 5) throw new Error("INVALID_COLUMNS");
    const [id, name, score, active, date] = cells;
    if (typeof id !== "string" || !id.trim() || ids.has(id) || typeof name !== "string" || !name.trim() || typeof score !== "number" || !Number.isFinite(score) || typeof active !== "boolean" || (date !== null && typeof date !== "string")) throw new Error("INVALID_ROW");
    ids.add(id); return { id, name, score, active, date };
  });
  if (!rows.length) throw new Error("NO_DATA");
  return rows;
}
type SheetPickerProps = {
  sheets: readonly string[];
  busy: boolean;
  label: string;
  applyLabel: string;
  onApply: (sheet: string) => void;
};

function SheetPicker({ sheets, busy, label, applyLabel, onApply }: SheetPickerProps) {
  const [selection, setSelection] = useState<{ sheets: readonly string[]; name: string }>();
  const selected = selection?.sheets === sheets ? selection.name : sheets[0]!;
  return <div className="file-example__actions">
    <label className="file-example__field">
      <span className="file-example__label">{label}</span>
      <select aria-label={label} value={selected} disabled={busy}
        onChange={event => setSelection({ sheets, name: event.target.value })}>
        {sheets.map(name => <option key={name} value={name}>{name}</option>)}
      </select>
    </label>
    <Button disabled={busy} onClick={() => onApply(selected)}>{applyLabel}</Button>
  </div>;
}

export function XlsxFileSample() {
  const { text } = usePlaygroundLocale();
  const downloadFile = usePlaygroundDownload();
  const label = (ko: string, en: string) => text(defineLocalizedText(ko, en));
  const [stylePreset, setStylePreset] = useState("comins");
  const [rows, setRows] = useState(initial); const [busy, setBusy] = useState(false);
  const checksum = useMemo(() => previewChecksum(rows), [rows]);
  const [error, setError] = useState<string | null>(null); const [notice, setNotice] = useState<"ready" | "done" | "cancelled">("ready");
  const [sheets, setSheets] = useState(emptySheets);
  const generation = useRef(0); const jobIds = useRef(0);
  const source = useRef<Uint8Array | null>(null);
  const pending = useRef<{ worker: Worker; reject: (error: Error) => void } | null>(null);
  function stopWorker() { const job = pending.current; pending.current = null; if (job) { job.worker.terminate(); job.reject(new Error("CANCELLED")); } }
  useEffect(() => () => {
    generation.current++;
    const job = pending.current;
    pending.current = null;
    if (job) { job.worker.terminate(); job.reject(new Error("CANCELLED")); }
  }, []);
  function runJob(request: XlsxFileRequest, revision: number): Promise<XlsxFileResult> {
    return new Promise((resolve, reject) => {
      if (revision !== generation.current) { reject(new Error("CANCELLED")); return; }
      let worker: Worker;
      try { worker = new Worker(new URL("./xlsx-file.worker.ts", import.meta.url), { type: "module" }); }
      catch { reject(new Error("WORKER_ERROR")); return; }
      const finish = () => { worker.terminate(); if (pending.current?.worker === worker) pending.current = null; };
      pending.current = { worker, reject };
      worker.onmessage = (event: MessageEvent<XlsxFileResponse>) => {
        const response = event.data;
        if (response.jobId !== request.jobId || revision !== generation.current) return;
        finish(); if (response.status === "error") reject(new Error(response.code)); else if (response.result.kind !== request.kind) reject(new Error("WORKER_ERROR")); else resolve(response.result);
      };
      worker.onerror = event => { event.preventDefault(); finish(); reject(new Error("WORKER_ERROR")); };
      worker.onmessageerror = () => { finish(); reject(new Error("WORKER_ERROR")); };
      try { worker.postMessage(request); } catch { finish(); reject(new Error("WORKER_ERROR")); }
    });
  }
  function begin() { stopWorker(); const revision = ++generation.current; setBusy(true); setError(null); setNotice("ready"); return revision; }
  function fail(reason: unknown, revision: number) { if (revision === generation.current) setError(reason instanceof Error ? reason.message : "WORKER_ERROR"); }
  function commitImportedRows(imported: readonly CominsXlsxImportRow[]) {
    setRows(mapRows(imported)); setSheets(emptySheets); source.current = null; setNotice("done");
  }
  async function apply(bytes: Uint8Array, sheetName: string | undefined, revision: number) {
    const result = await runJob({ jobId: ++jobIds.current, kind: "import", bytes, sheetName }, revision);
    if (result.kind !== "import" || revision !== generation.current) return;
    commitImportedRows(result.value);
  }
  async function chooseFile(file: File) {
    const revision = begin(); setSheets(emptySheets); source.current = null;
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error("LIMIT_EXCEEDED");
      const bytes = new Uint8Array(await file.arrayBuffer()); if (revision !== generation.current) return;
      const result = await runJob({ jobId: ++jobIds.current, kind: "open", bytes }, revision);
      if (result.kind !== "open" || revision !== generation.current) return;
      if ("rows" in result.value) {
        commitImportedRows(result.value.rows);
      } else {
        const visible = result.value.sheets;
        source.current = bytes; setSheets(visible);
      }
    } catch (reason) { fail(reason, revision); if (revision === generation.current) source.current = null; }
    finally { if (revision === generation.current) setBusy(false); }
  }
  async function selectedSheet(sheet: string) {
    const bytes = source.current; if (!bytes) return; const revision = begin();
    try { await apply(bytes, sheet, revision); } catch (reason) { fail(reason, revision); }
    finally { if (revision === generation.current) setBusy(false); }
  }
  async function download() {
    const revision = begin();
    try {
      // Values are resolved in this application; the worker uses fixed scalar getters.
      const result = await runJob({ jobId: ++jobIds.current, kind: "export", headers, styles: exportStyles[stylePreset], rows: rows.map(row => [row.id, row.name, row.score, row.active, row.date]) }, revision);
      if (result.kind !== "export" || revision !== generation.current) return;
      downloadFile(new Blob([result.value as Uint8Array<ArrayBuffer>], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "comins-rows.xlsx");
    } catch (reason) { fail(reason, revision); }
    finally { if (revision === generation.current) setBusy(false); }
  }
  function cancel() { generation.current++; stopWorker(); source.current = null; setSheets(emptySheets); setBusy(false); setError(null); setNotice("cancelled"); }
  const preview = useMemo(() => (
    <CominsTable data-testid="xlsx-file-preview" data={rows} columns={columns} getRowId={row => row.id} className="example-table" pagination={{ pageIndex: 0, pageSize: Math.max(1, rows.length) }} virtualized theme={{ density: "compact" }} />
  ), [rows]);
  return <FeatureSampleSection id="xlsx-files" className="file-example" title={label("Excel 파일 가져오기·내보내기", "Excel file import and export")}
    description={label("일반 행의 id,name,score,active,date 열을 XLSX로 처리합니다. 숫자·boolean·문자열 타입과 수식의 저장된 결과를 유지합니다. 파일은 전용 Worker에서 처리하며 서버로 전송하지 않습니다. 1000·10000행 예제를 다운로드한 뒤 다시 가져올 수 있으며 전체 행을 내보냅니다. 기본 1000행으로 시작하며 전체 행을 표에서 확인합니다.", "Import/export ordinary id,name,score,active,date rows as XLSX. Numbers, booleans, strings and cached formula results retain their types. A dedicated Worker processes files locally. Load a 1000/10000-row example, download it and import it again. Starts with 1000 rows; the table and exports include every row.")}>
    <div className="file-example__controls">
      <div className="file-example__actions">
        <FileImportControl format="xlsx" accept=".xlsx" disabled={false}
          label={label("XLSX 파일 가져오기", "Import XLSX file")} onFile={file => void chooseFile(file)} />
        <Button onClick={() => void download()} disabled={busy} variant="primary">
          <ExportFormatIcon format="xlsx" /><span>{label("XLSX 다운로드", "Download XLSX")}</span>
        </Button>
        <label className="file-example__field">
          <span className="file-example__label">{label("Excel 스타일", "Excel style")}</span>
          <select aria-label={label("Excel 스타일", "Excel style")} value={stylePreset} disabled={busy} onChange={event => setStylePreset(event.target.value)}>
            <option value="comins">Comins</option><option value="plain">{label("기본 서식", "Plain")}</option><option value="custom">{label("사용자 지정", "Custom")}</option>
          </select>
        </label>
      </div>
      <div className="file-example__options">
        <div className="file-example__group" role="group" aria-label={label("예제 데이터", "Sample data")}>
          <span className="file-example__label">{label("예제 데이터", "Sample data")}</span>
          {[1000, 10000].map(count => <Button key={count} disabled={busy} onClick={() => {
            cancel(); setNotice("ready"); setRows(createRows(count));
          }} variant="outline"><span>{label(`${count}행 예제`, `${count}-row example`)}</span></Button>)}
        </div>
        <div className="file-example__group">
          <Button disabled={busy} onClick={() => { cancel(); setNotice("ready"); setRows(initial); }} variant="ghost"><span>{label("예제 초기화", "Reset example")}</span></Button>
          <Button onClick={cancel} variant="ghost"><span>{label("취소", "Cancel")}</span></Button>
        </div>
        <a className="file-example__fixture" href="/fixtures/xlsx-import-sample.xlsx" download>
          <ExportFormatIcon format="xlsx" /><span>{label("수식·날짜 예제 파일", "Formula/date sample file")}</span>
        </a>
      </div>
    </div>
    {!!sheets.length && <SheetPicker
      sheets={sheets}
      busy={busy}
      label={label("가져올 시트", "Sheet to import")}
      applyLabel={label("선택 시트 가져오기", "Import selected sheet")}
      onApply={selectedSheet}
    />}
    <p role="status" aria-live="polite">{busy ? label("처리 중", "Processing") : notice === "cancelled" ? label("취소됨", "Cancelled") : `${rows.length} ${label("행", "rows")}${notice === "done" ? ` · ${label("가져오기 완료", "Import complete")}` : ""}`}</p>
    {error && <p role="alert">{label("가져오기·내보내기 실패", "Import/export failed")}: {error}</p>}
    {preview}
    <output data-testid="xlsx-file-model" data-total-rows={rows.length} hidden>{checksum}</output>
  </FeatureSampleSection>;
}
