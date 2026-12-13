import type { CominsXlsxExportStyles, CominsXlsxCellValue, CominsXlsxErrorCode, CominsXlsxImportRow } from "../../../src/xlsx";
export type XlsxFileRequest = { jobId: number } & (
  | { kind: "open"; bytes: Uint8Array }
  | { kind: "import"; bytes: Uint8Array; sheetName?: string }
  | { kind: "export"; headers: string[]; rows: CominsXlsxCellValue[][]; styles?: CominsXlsxExportStyles }
);
export type XlsxFileResult =
  | { kind: "open"; value: { rows: CominsXlsxImportRow[] } | { sheets: string[] } }
  | { kind: "import"; value: CominsXlsxImportRow[] }
  | { kind: "export"; value: Uint8Array };
export type XlsxFileResponse = { jobId: number } & (
  | { status: "ok"; result: XlsxFileResult }
  | { status: "error"; kind: XlsxFileRequest["kind"]; code: CominsXlsxErrorCode | "WORKER_ERROR" }
);
