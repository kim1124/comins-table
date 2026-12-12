import { CominsXlsxError, exportCominsRowsToXlsx, importCominsRowsFromXlsx, inspectCominsXlsx } from "../../../src/xlsx";
import type { CominsXlsxCellValue } from "../../../src/xlsx";
import type { XlsxFileRequest, XlsxFileResponse, XlsxFileResult } from "./xlsx-file.protocol";

function readRows(bytes: Uint8Array, sheetName?: string) {
  return importCominsRowsFromXlsx({ bytes, sheetName, mapRow: row => row });
}

// The worker owns parsing/encoding; application callbacks never cross this boundary.
self.onmessage = async (event: MessageEvent<XlsxFileRequest>) => {
  const request = event.data;
  try {
    let result: XlsxFileResult;
    if (request.kind === "open") {
      const workbook = await inspectCominsXlsx({ bytes: request.bytes });
      const sheets = workbook.sheets.filter(sheet => sheet.visibility === "visible").map(sheet => sheet.name);
      const value = sheets.length > 1 ? { sheets } : { rows: await readRows(request.bytes, sheets[0]) };
      result = { kind: "open", value };
    } else if (request.kind === "import") result = { kind: "import", value: await readRows(request.bytes, request.sheetName) };
    else result = { kind: "export", value: await exportCominsRowsToXlsx({ rows: request.rows, styles: request.styles, columns: request.headers.map((id, index) => ({ id, value: (row: CominsXlsxCellValue[]) => row[index] })) }) };
    const response: XlsxFileResponse = { jobId: request.jobId, status: "ok", result };
    self.postMessage(response);
  } catch (error) {
    const response: XlsxFileResponse = { jobId: request.jobId, status: "error", kind: request.kind, code: error instanceof CominsXlsxError ? error.code : "WORKER_ERROR" };
    self.postMessage(response);
  }
};
