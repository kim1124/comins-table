import { useMemo, useRef, useState } from "react";
import { CominsTable, type CominsTableColumn } from "../../../src";
import { exportCominsRowsToCsv } from "../../../src/core";
import { useCominsLayoutEffect } from "../../../src/react/layout-effect";
import { FeatureSampleSection } from "../components/FeatureSampleSection";
import { Button } from "../components/ui/button";
import { ExportFormatIcon } from "../components/ExportFormatIcon";
import { FileImportControl } from "../components/FileImportControl";
import { defineLocalizedText, usePlaygroundLocale } from "../i18n/playground-locale";
import { usePlaygroundDownload } from "./use-playground-download";

import type { CsvFileReply, CsvFileRow as Row } from "./csv-file-import";

type ImportJob = { worker?: Worker; reader?: FileReader };

function createRows(count: number): Row[] {
  return Array.from({ length: count }, (_, index) => ({
    id: String(index + 1).padStart(5, "0"), name: `Row ${index + 1}`, score: index % 101,
  }));
}
const initialRows = createRows(1000);
const exportColumns = [
  { id: "id", value: (row: Row) => spreadsheetText(row.id) },
  { id: "name", value: (row: Row) => spreadsheetText(row.name) },
  { id: "score", value: (row: Row) => row.score },
];
const columns: CominsTableColumn<Row>[] = [
  { field: "id", label: "ID", width: 100 },
  { field: "name", label: "Name", minWidth: 180 },
  { field: "score", label: "Score", width: 100 },
];

// Application policy for files opened in spreadsheets; Core preserves original strings.
function spreadsheetText(value: string) {
  return /^[\t\r\n]|^\s*[=+\-@]/u.test(value) ? `'${value}` : value;
}

function stopCsvWorker(job: ImportJob) {
  const worker = job.worker;
  if (!worker) return;
  job.worker = undefined;
  worker.onmessage = null;
  worker.onerror = null;
  worker.onmessageerror = null;
  worker.terminate();
}

function stopCsvImport(job: ImportJob) {
  stopCsvWorker(job);
  const reader = job.reader;
  if (!reader) return;
  job.reader = undefined;
  reader.onload = null;
  reader.onerror = null;
  if (reader.readyState === FileReader.LOADING) reader.abort();
}

export function CsvFileSample() {
  const { text } = usePlaygroundLocale();
  const downloadFile = usePlaygroundDownload();
  const [rows, setRows] = useState(initialRows);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [imported, setImported] = useState(false);
  const pendingImport = useRef<ImportJob | null>(null);
  const output = useMemo(() => exportCominsRowsToCsv({ rows, columns: exportColumns }), [rows]);
  useCominsLayoutEffect(() => () => {
    const job = pendingImport.current;
    if (!job) return;
    pendingImport.current = null;
    stopCsvImport(job);
  }, []);
  function loadExample(count: number) {
    setRows(createRows(count));
    setFailed(false); setImported(false);
  }

  function importFile(file: File) {
    if (pendingImport.current) return;
    setFailed(false);
    setImported(false);
    // The demo limits file bytes before allocation; Core separately limits decoded text and cells.
    if (file.size > 1_000_000) {
      setFailed(true);
      return;
    }

    const job: ImportJob = {};
    pendingImport.current = job;
    setBusy(true);

    function finish(reply: CsvFileReply) {
      if (pendingImport.current !== job) return;
      pendingImport.current = null;
      stopCsvImport(job);
      if (reply.ok) {
        setRows(reply.rows);
        setImported(true);
      } else {
        setFailed(true);
      }
      setBusy(false);
    }

    function readOnMainThread() {
      if (pendingImport.current !== job || job.reader) return;
      stopCsvWorker(job);
      try {
        const reader = new FileReader();
        job.reader = reader;
        reader.onload = async () => {
          const bytes = reader.result;
          try {
            if (!(bytes instanceof ArrayBuffer)) throw new Error("CSV read failed");
            const { readCsvFileRows } = await import("./csv-file-import");
            if (pendingImport.current === job) finish({ ok: true, rows: readCsvFileRows(bytes) });
          } catch {
            finish({ ok: false });
          }
        };
        reader.onerror = () => finish({ ok: false });
        reader.readAsArrayBuffer(file);
      } catch {
        finish({ ok: false });
      }
    }

    try {
      const worker = new Worker(new URL("./csv-file.worker.ts", import.meta.url), { type: "module" });
      job.worker = worker;
      worker.onmessage = (event: MessageEvent<CsvFileReply>) => finish(event.data);
      worker.onerror = event => { event.preventDefault(); readOnMainThread(); };
      worker.onmessageerror = readOnMainThread;
      worker.postMessage(file);
    } catch {
      readOnMainThread();
    }
  }

  function download() {
    downloadFile(new Blob([output], { type: "text/csv;charset=utf-8" }), "comins-rows.csv");
  }

  const preview = useMemo(() => (
    <CominsTable data-testid="csv-file-preview" className="example-table" columns={columns} data={rows} getRowId={row => row.id}
      pagination={{ pageIndex: 0, pageSize: Math.max(1, rows.length) }} virtualized theme={{ density: "compact" }} />
  ), [rows]);
  return <FeatureSampleSection id="csv-files" className="file-example"
    title={text(defineLocalizedText("CSV 파일 가져오기·내보내기", "CSV file import and export"))}
    description={text(defineLocalizedText(
      "UTF-8 CSV(최대 1 MB)의 id,name,score 열을 사용합니다. ID는 고유해야 하며 이름과 숫자 점수가 필요합니다. 모든 행이 유효하면 현재 데이터를 교체합니다. 1000·10000행 예제를 다운로드한 뒤 다시 가져올 수 있습니다. 기본 1000행으로 시작하며 표와 CSV에 전체 행을 표시합니다. 파일은 서버로 전송하지 않습니다.",
      "Use a UTF-8 CSV (up to 1 MB) with id,name,score columns. IDs must be unique, with a name and numeric score. Valid files replace the current rows. Load a 1000/10000-row example, download it and import it again. Starts with 1000 rows; the table and CSV output include every row. Files are not sent to a server.",
    ))}>
    <div className="file-example__controls">
      <div className="file-example__actions">
        <FileImportControl format="csv" accept=".csv,text/csv" disabled={busy}
          label={text(defineLocalizedText("CSV 파일 가져오기", "Import CSV file"))} onFile={importFile} />
        <Button variant="primary" onClick={download} disabled={busy}>
          <ExportFormatIcon format="csv" /><span>{text(defineLocalizedText("CSV 다운로드", "Download CSV"))}</span>
        </Button>
      </div>
      <div className="file-example__options">
        <div className="file-example__group" role="group" aria-label={text(defineLocalizedText("예제 데이터", "Sample data"))}>
          <span className="file-example__label">{text(defineLocalizedText("예제 데이터", "Sample data"))}</span>
          {[1000, 10000].map(count => <Button key={count} variant="outline" disabled={busy} onClick={() => loadExample(count)}>
            <span>{text(defineLocalizedText(`${count}행 예제`, `${count}-row example`))}</span>
          </Button>)}
        </div>
        <Button variant="ghost" disabled={busy} onClick={() => { setRows(initialRows); setFailed(false); setImported(false); }}>
          <span>{text(defineLocalizedText("예제 초기화", "Reset sample"))}</span>
        </Button>
      </div>
    </div>
    <p role="status">{busy ? text(defineLocalizedText("읽는 중…", "Reading…"))
      : imported ? text(defineLocalizedText(`${rows.length}개 행을 가져왔습니다.`, `Imported ${rows.length} rows.`))
      : text(defineLocalizedText(`${rows.length}개 행`, `${rows.length} rows`))}</p>
    {failed && <p role="alert">{text(defineLocalizedText(
      "가져오지 못했습니다. UTF-8 인코딩, 1 MB 제한, CSV 구문과 열·행 값을 확인하십시오. 기존 데이터는 유지됩니다.",
      "Import failed. Check UTF-8 encoding, the 1 MB limit, CSV syntax, columns and row values. Existing data is unchanged.",
    ))}</p>}
    {preview}
    <pre className="state-output" data-testid="csv-file-output">{output}</pre>
    <p>{text(defineLocalizedText(
      "다운로드할 ID·이름이 수식 접두사(=, +, -, @) 또는 탭·줄바꿈으로 시작하면 작은따옴표를 앞에 추가합니다. 다시 가져오면 이 문자도 값에 포함됩니다.",
      "Downloaded IDs and names starting with a formula prefix (=, +, -, @), tab or newline receive a leading apostrophe. Reimporting keeps that character in the value.",
    ))}</p>
  </FeatureSampleSection>;
}
