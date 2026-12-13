import { describe, expect, it } from "vitest";
// @ts-expect-error Independently authored OOXML fixture.
import { archive, workbookFiles, MAIN, REL } from "./fixtures/xlsx/build-fixtures.mjs";
import { importCominsRowsFromXlsx } from "../src/xlsx";
import { formatXlsxDate, isXlsxDateFormat, parseXlsxDateSerial } from "../src/xlsx/date-format";

// Expected text was compared with the engine used through 0.2.4 unless a comment says otherwise.
describe("XLSX date number formats", () => {
  it.each([
    ["yyyy-mm-dd", 45200.5, "2023-10-01"], ["m/d/yy h:mm", 45200.75, "10/1/23 18:00"], ["d-mmm-yy", 45200, "1-Oct-23"], ["mmmmm mmmm dddd ddd", 45200, "O October Sunday Sun"],
    ["h:mm:ss AM/PM", 0.5, "12:00:00 PM"], ["h:mm a/p", 0.25, "6:00 a"], ["hh:mm:ss.000", 0.123456789, "02:57:46.667"], ["mmss.0", 0.0012345, "0146.7"],
    ["[h]:mm:ss", 1.5, "36:00:00"], ["[mm]:ss", 0.1, "144:00"], ["[ss]", 0.001, "86"],
    ['yyyy"년" m"월" d"일"', 45200, "2023년 10월 1일"], ["[$-412]yyyy\\-mm\\-dd;@", 45200, "2023-10-01"], ["[Red]yyyy_)", 45200, "2023 "],
    ["bbbb", 45200, "2566"], ["e", 45200, "2023"], ["*-yyyy", 45200, "-2023"],
    ['yyyy;;"none"', 0, "none"], ["[<1]h:mm;yyyy", 0.25, "6:00"], ["[<1]h:mm;yyyy", 45200, "2023"], ["[<1]h:mm;#,##0.00", 12345.678, "12,345.68"], ["[<1]h:mm;0.00%", 1.23456, "123.46%"], ["[<1]h:mm;General", 45200.0123456789, "45200.01235"],
    ["[<1]h:mm;#,##0,", 1234567, "1,235"], ["[<1]h:mm;0.0,,", 1234567, "1.2"], ["[>=1e9]yyyy;0", 5, "5"], ["[<1]h:mm;#,##0,.0", 1234567, "1,234.6"], ['yyyy"[<limit]"', 45200, "2023[<limit]"], ["[>=1]yyyy;General", 0.00001, "0.00001"], ["[>=1]yyyy;General", 1e-10, "1E-10"], ["[>=1]yyyy;General", 0.123456789012, "0.123456789"],
    ["hh:mm", 0.99999999, "00:00"],
    // The previous engine rejected an unescaped dot and printed "46.60.60" for a single "s" with a fraction.
    ["dd.mm.yyyy", 45200, "01.10.2023"], ["s.00", 45200.123456, "46.60"],
  ])("formats %s", (format, serial, text) => {
    expect(isXlsxDateFormat(format)).toBe(true);
    expect(formatXlsxDate(format, serial, false)).toBe(text);
  });
  it("separates months from minutes", () => {
    expect(formatXlsxDate("mm/dd hh:mm", 45200.5, false)).toBe("10/01 12:00");
    expect(formatXlsxDate("mm:ss", 45200.5, false)).toBe("00:00");
    expect(formatXlsxDate("yyyy-mm h", 45200.5, false)).toBe("2023-10 12");
  });
  it("carries rounded time into the calendar of each date system", () => {
    expect(formatXlsxDate("yyyy-mm-dd hh:mm:ss", 1.999997, false)).toBe("1900-01-02 00:00:00");
    // The previous engine lost the 1904 offset here and printed AM/PM from before rounding.
    expect(formatXlsxDate("yyyy-mm-dd hh:mm:ss", 1.999997, true)).toBe("1904-01-03 00:00:00");
    expect(formatXlsxDate("h:mm AM/PM", 0.999997, false)).toBe("12:00 AM");
    expect(() => formatXlsxDate("yyyy-mm-dd hh:mm:ss", 2958463.999997 + 1, true)).toThrow();
  });
  it.each([[0, "1900-1-0"], [1, "1900-1-1"], [59, "1900-2-28"], [60, "1900-2-29"], [61, "1900-3-1"], [2958465, "9999-12-31"]])("maps 1900 serial %s", (serial, text) => {
    const date = parseXlsxDateSerial(serial, false)!;
    expect(`${date.year}-${date.month}-${date.day}`).toBe(text);
  });
  it.each(["0.00", "#,##0", "[$₩-412]#,##0", "0.00E+00", "# ?/?", "@", "General", '0"day"', "0\\d", "_-* #,##0_-;-* #,##0_-;_-* \"-\"_-;_-@_-", "[Red]0"])("keeps %s numeric", format => {
    expect(isXlsxDateFormat(format)).toBe(false);
  });
  // `yyyy*"` once restarted the scan forever.
  it.each(['yyyy"', 'yyyy*"x', "yyyy[", "hhh", "yyyy .0000", "B2yyyy", "yyyy 0", "[<1]h;# ?/?", "[<1]h;0/0", "[<x]h;yyyy", "[<1]h;000\\-00", "y;y;y;y;y", "yyyy년", "[hm]"])("rejects %s instead of guessing", format => {
    let result = "";
    try { result = formatXlsxDate(format, 45200, false); } catch { result = "rejected"; }
    expect(result).toBe(format === 'yyyy*"x' ? "2023x" : "rejected");
  });
});

const CONTENT = "application/vnd.openxmlformats-officedocument.spreadsheetml";
async function book({ cells, strings, styles, related = true }: { cells: string; strings?: string; styles?: string; related?: boolean }) {
  const files: [string, string][] = workbookFiles({ cells: `<row r="1">${cells}</row>`, dimension: "A1" });
  const append = (name: string, end: string, value: string) => { const file = files.find(([path]) => path === name)!; file[1] = file[1].replace(end, value + end); };
  for (const [part, xml] of [["sharedStrings", strings && `<sst xmlns="${MAIN}">${strings}</sst>`], ["styles", styles && `<styleSheet xmlns="${MAIN}">${styles}</styleSheet>`]] as const) if (xml) {
    files.push([`xl/${part}.xml`, xml]);
    append("[Content_Types].xml", "</Types>", `<Override PartName="/xl/${part}.xml" ContentType="${CONTENT}.${part}+xml"/>`);
    if (related) append("xl/_rels/workbook.xml.rels", "</Relationships>", `<Relationship Id="${part}" Type="${REL}/${part}" Target="${part}.xml"/>`);
  }
  return importCominsRowsFromXlsx({ bytes: await archive(files), hasHeader: false, mapRow: row => row.cells });
}
const shared = (...indexes: number[]) => indexes.map((index, column) => `<c r="${"ABCDEFGH"[column]}1" t="s"><v>${index}</v></c>`).join("");
describe("XLSX shared strings and styles", () => {
  it("reads plain, rich, empty, and escaped items without phonetic hints", async () => {
    const strings = `<si><t xml:space="preserve"> a </t></si><si><r><rPr><b/></rPr><t>굵은</t></r><r><t xml:space="preserve"> 글자</t></r><rPh sb="0" eb="1"><t>x</t></rPh></si><si><t>東京</t><rPh sb="0" eb="2"><t>トウキョウ</t></rPh><phoneticPr fontId="1"/></si><si/><si><t>a&amp;lt;&#x1F600;</t></si><si><t>_x005F_x0041__x0042_</t></si><si><t>1_x000D_\n2</t></si>`;
    expect(await book({ cells: shared(0, 1, 2, 3, 4, 5, 6), strings })).toEqual([[" a ", "굵은 글자", "東京", "", "a&lt;😀", "_x0041_B", "1\n2"]]);
  });
  it("uses parts declared only by content type", async () => {
    const styles = '<numFmts><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/></numFmts><cellXfs><xf numFmtId="164"/></cellXfs>';
    expect(await book({ cells: `${shared(0)}<c r="B1" s="0"><v>45200</v></c>`, strings: "<si><t>a</t></si>", styles, related: false })).toEqual([["a", "2023-10-01"]]);
  });
  it("rejects a missing shared string with its cell location", async () => {
    await expect(book({ cells: shared(1), strings: "<si><t>secret</t></si>" })).rejects.toMatchObject({ code: "INVALID_WORKBOOK", cellAddress: "A1" });
    await expect(book({ cells: shared(0) })).rejects.toMatchObject({ code: "INVALID_WORKBOOK", sheetName: "Sheet1" });
  });
  it("validates ISO offsets and applies the 1900 leap day to the UTC instant", async () => {
    const styles = '<cellXfs><xf numFmtId="2"/></cellXfs>'; const iso = (value: string) => book({ cells: `<c r="A1" t="d" s="0"><v>${value}</v></c>`, styles });
    expect(await iso("1900-02-28T22:00:00-02:00")).toEqual([[61]]);
    expect(await iso("1900-02-28T12:00:00Z")).toEqual([[59.5]]);
    await expect(iso("2023-10-01T12:00:00+24:00")).rejects.toMatchObject({ code: "INVALID_WORKBOOK", cellAddress: "A1" });
  });
  it("rejects cells hidden in alternate content and oversized format codes instead of losing values", async () => {
    await expect(book({ cells: '<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice><c r="A1"><v>42</v></c></mc:Choice></mc:AlternateContent>' })).rejects.toMatchObject({ code: "INVALID_WORKBOOK" });
    expect(await book({ cells: '<c r="A1"><v>42</v></c><mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"/>' })).toEqual([[42]]);
    const styles = `<numFmts><numFmt numFmtId="164" formatCode="${"y".repeat(256)}"/></numFmts><cellXfs><xf numFmtId="164"/></cellXfs>`;
    await expect(book({ cells: '<c r="A1" s="0"><v>1</v></c>', styles })).rejects.toMatchObject({ code: "UNSUPPORTED_VALUE" });
  });
  it("applies implied date formats to every cell and keeps ISO dates numeric under number formats", async () => {
    const styles = '<cellXfs><xf numFmtId="0"/><xf numFmtId="27"/><xf numFmtId="2"/></cellXfs>';
    const cells = '<c r="A1" s="1"><v>45200</v></c><c r="B1" s="1"><v>45200</v></c><c r="C1" t="d" s="2"><v>2023-10-01T12:00:00Z</v></c><c r="D1" s="2"><v>1.5</v></c>';
    expect(await book({ cells, styles })).toEqual([["10/1/23", "10/1/23", 45200.5, 1.5]]);
  });
});
