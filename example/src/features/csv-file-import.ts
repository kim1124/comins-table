import { importCominsRowsFromCsv } from "../../../src/core/editing/import";

export type CsvFileRow = { id: string; name: string; score: number };
export type CsvFileReply = { ok: true; rows: CsvFileRow[] } | { ok: false };

export function readCsvFileRows(bytes: ArrayBuffer): CsvFileRow[] {
  const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  const ids = new Set<string>();
  const rows = importCominsRowsFromCsv<CsvFileRow>({ text, mapRow: ({ cells, headers }) => {
    if (headers?.length !== 3 || headers.join(",") !== "id,name,score") throw new Error("Unexpected columns");
    const [id, name, rawScore] = cells;
    const score = Number(rawScore);
    if (!id?.trim() || !name?.trim() || !rawScore?.trim() || !Number.isFinite(score) || ids.has(id)) {
      throw new Error("Invalid row");
    }
    ids.add(id);
    return { id, name, score };
  } });
  if (!rows.length) throw new Error("No data rows");
  return rows;
}
