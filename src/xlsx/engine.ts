import type { CominsXlsxCellValue, CominsXlsxImportRow, XlsxCellDescriptor } from "../core/editing/xlsx-model";
import { normalizeCominsXlsxCell } from "../core/editing/xlsx-data";
import { formatXlsxDate, isXlsxDateFormat, parseXlsxDateSerial, xlsxFormatCode } from "./date-format";
import { CominsXlsxError, rethrowXlsxDataError } from "./errors";
import { cellAddress, readCominsXlsxSharedStrings, type XlsxCellMetadata, type XlsxSheetMetadata } from "./workbook";
import { decodeXlsxText } from "./xml";
import type { VerifiedXlsxContainer } from "./zip";
const DAY = 86_400_000;
function descriptor(meta: XlsxCellMetadata | undefined, sheet: XlsxSheetMetadata, strings: ReadonlyMap<number, string>, address: string, row: number): XlsxCellDescriptor {
  const base = { formula: meta?.formula ?? false, cachePresent: meta?.cachePresent ?? false, sheetName: sheet.name, cellAddress: address, rowNumber: row };
  if (!meta) return { ...base, kind: "blank" };
  if (meta.type === "e") return { ...base, kind: "error" };
  if (!meta.cachePresent && (base.formula || !meta.inlinePresent)) return { ...base, kind: "blank" };
  const value = meta.value ?? "";
  if (meta.type === "inlineStr") return { ...base, kind: "text", value: meta.inline ?? "" };
  if (meta.type === "str") return { ...base, kind: "text", value: decodeXlsxText(value) };
  if (meta.type === "s") {
    const text = strings.get(Number(value));
    if (text === undefined) throw new CominsXlsxError("INVALID_WORKBOOK", base);
    return { ...base, kind: "text", value: text };
  }
  if (meta.type === "b") {
    if (!["0", "1", "true", "false"].includes(value.trim())) throw new CominsXlsxError("INVALID_WORKBOOK", base);
    return { ...base, kind: "boolean", value: ["1", "true"].includes(value.trim()) };
  }
  let number = meta.type === "d" ? 0 : Number(value);
  let fallback = "General"; let instant: number | undefined;
  let date1904 = sheet.date1904;
  if (meta.type === "d") {
    const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(?:Z|([+-])(\d{2}):(\d{2}))?)?$/.exec(value);
    if (!match) throw new CominsXlsxError("INVALID_WORKBOOK", base);
    const fields = [Number(match[1]), Number(match[2]), Number(match[3]), Number(match[4] ?? 0), Number(match[5] ?? 0), Number(match[6] ?? 0), Number((match[7] ?? "").padEnd(3,"0"))] as const;
    const timestamp = Date.UTC(fields[0], fields[1]-1, fields[2], fields[3], fields[4], fields[5], fields[6]);
    const date = new Date(timestamp);
    if (fields[0] < 1900 || fields[0] > 9999 || date.getUTCFullYear() !== fields[0] || date.getUTCMonth()+1 !== fields[1] || date.getUTCDate() !== fields[2] || fields[3] > 23 || fields[4] > 59 || fields[5] > 59 || Number(match[9] ?? 0) > 23 || Number(match[10] ?? 0) > 59) throw new CominsXlsxError("INVALID_WORKBOOK", base);
    // ISO dates already own their calendar fields. Use a representable serial for formatting.
    date1904 = date1904 && timestamp >= Date.UTC(1904, 0, 1);
    number = (timestamp - (date1904 ? Date.UTC(1904,0,1) : Date.UTC(1899,11,30))) / DAY;
    if (!date1904 && timestamp < Date.UTC(1900,2,1)) number--;
    // Date text keeps the written calendar fields; a number format shows the UTC instant.
    const offset = match[8] ? (match[8] === "-" ? -1 : 1) * (Number(match[9]) * 60 + Number(match[10])) * 60_000 : 0;
    instant = (timestamp - offset - (sheet.date1904 ? Date.UTC(1904,0,1) : Date.UTC(1899,11,30))) / DAY;
    if (!sheet.date1904 && instant < 61) instant--;
    fallback = match[4] ? `yyyy-mm-dd hh:mm:ss${match[7] ? ".000" : ""}` : "yyyy-mm-dd";
  }
  const formatId = meta.style === undefined ? 0 : sheet.formatIds[meta.style] ?? 0;
  const code = xlsxFormatCode(formatId, sheet.formatCodes);
  const format = formatId === 14 ? "yyyy-mm-dd" : !code || /^general$/i.test(code) ? fallback : code;
  // Spreadsheets allow at most 255 characters. Longer codes would be scanned again for every cell.
  if (format.length > 255) throw new CominsXlsxError("UNSUPPORTED_VALUE", base);
  try {
    if (isXlsxDateFormat(format)) {
      if (!Number.isFinite(number) || number < 0) throw new CominsXlsxError("UNSUPPORTED_VALUE", base);
      if (format === "yyyy-mm-dd hh:mm:ss.000") {
        const day = Math.floor(number); const millis = Math.round((number-day) * DAY);
        const parsed = parseXlsxDateSerial(day + (millis === DAY ? 1 : 0), date1904);
        if (!parsed || parsed.year > 9999) throw new CominsXlsxError("UNSUPPORTED_VALUE", base);
        const time = millis % DAY; const pad = (value: number, width = 2) => String(value).padStart(width,"0");
        // Preserve millisecond Date precision instead of the formatter's 15-digit serial.
        const dateText = `${pad(parsed.year,4)}-${pad(parsed.month)}-${pad(parsed.day)} ${pad(Math.floor(time/3600000))}:${pad(Math.floor(time/60000)%60)}:${pad(Math.floor(time/1000)%60)}.${pad(time%1000,3)}`;
        return { ...base, kind: "date", dateText };
      }
      let dateNumber = number;
      // The serial range ends at 9999-12-31 00:00 in the 1900 system.
      // Equivalent 1904 serials preserve calendar fields; conditions/elapsed values cannot be shifted.
      if (!date1904 && number > 2958465 && number < 2958466) {
        if (/\[(?:[<>=]|[hms]+\])/i.test(format)) throw new CominsXlsxError("UNSUPPORTED_VALUE", base);
        dateNumber -= 1462; date1904 = true;
      }
      const parsed = parseXlsxDateSerial(dateNumber, date1904);
      if (!parsed || parsed.year > 9999) throw new CominsXlsxError("UNSUPPORTED_VALUE", base);
      const dateText = formatXlsxDate(format, dateNumber, date1904);
      if (!dateText) throw new CominsXlsxError("UNSUPPORTED_VALUE", base);
      return { ...base, kind: "date", dateText };
    }
  } catch { throw new CominsXlsxError("UNSUPPORTED_VALUE", base); }
  return { ...base, kind: "number", value: instant ?? number };
}
export function decodeCominsXlsxRows(container: VerifiedXlsxContainer, metadata: XlsxSheetMetadata, hasHeader: boolean): CominsXlsxImportRow[] {
  const strings = readCominsXlsxSharedStrings(container, metadata); const values: CominsXlsxCellValue[][] = [];
  try {
    for (let row = 1; row <= metadata.rows; row++) {
      const cells: CominsXlsxCellValue[] = [];
      for (let col = 1; col <= metadata.cols; col++) {
        const address = cellAddress(row, col);
        cells.push(normalizeCominsXlsxCell(descriptor(metadata.cells.get(address), metadata, strings, address, row)));
      }
      values.push(cells);
    }
  } catch (error) { rethrowXlsxDataError(error); }
  const headers = hasHeader && values.length ? values.shift()!.map(v => v === null ? "" : String(v)) : null;
  return values.map((cells, rowIndex) => ({ cells, headers, rowIndex, sheetRowNumber: rowIndex + (hasHeader ? 2 : 1) }));
}
