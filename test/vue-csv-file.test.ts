import { describe, expect, it, vi } from 'vitest';
import { exportCominsRowsToCsv } from '../src/core';
import {
  CSV_FILE_MAX_BYTES, createCsvFileRows, exportCsvFileRows, readCsvFile,
  type CsvFileInput,
} from '../example/vue/export/csv-file';

function file(text: string): CsvFileInput {
  return bytes(new TextEncoder().encode(text));
}
function bytes(value: Uint8Array): CsvFileInput {
  return { size: value.byteLength, arrayBuffer: vi.fn(async () => Uint8Array.from(value).buffer) };
}

describe('Vue CSV file example application boundary', () => {
  it('returns detached sample rows with the exact React string IDs and numeric scores', () => {
    const first = createCsvFileRows();
    expect(first).toEqual([
      { id: '001', name: 'Alpha', score: 42 },
      { id: '002', name: 'Beta', score: 75 },
      { id: '003', name: 'Gamma', score: 90 },
    ]);
    first[0]!.name = 'Changed';
    expect(createCsvFileRows()[0]!.name).toBe('Alpha');
  });

  it('accepts exactly 1,000,000 bytes but refuses larger files before reading a buffer', async () => {
    expect(CSV_FILE_MAX_BYTES).toBe(1_000_000);
    const prefix = 'id,name,score\n001,';
    const suffix = ',42';
    const exact = file(prefix + 'A'.repeat(CSV_FILE_MAX_BYTES - prefix.length - suffix.length) + suffix);
    await expect(readCsvFile(exact)).resolves.toEqual([
      { id: '001', name: 'A'.repeat(CSV_FILE_MAX_BYTES - prefix.length - suffix.length), score: 42 },
    ]);
    const oversized = { size: CSV_FILE_MAX_BYTES + 1, arrayBuffer: vi.fn() };
    await expect(readCsvFile(oversized)).rejects.toThrow('File too large');
    expect(oversized.arrayBuffer).not.toHaveBeenCalled();
  });

  it('decodes UTF-8 strictly and propagates file read failures', async () => {
    await expect(readCsvFile(bytes(new Uint8Array([0xc3, 0x28])))).rejects.toThrow();
    await expect(readCsvFile({ size: 1, arrayBuffer: vi.fn().mockRejectedValue(new Error('Read failed')) }))
      .rejects.toThrow('Read failed');
  });

  it('preserves leading zeros, whitespace, quoted commas/newlines, Unicode and prototype-like IDs', async () => {
    await expect(readCsvFile(file('\ufeffid,name,score\r\n001,"한글, 이름",42\r\n__proto__,"two\nlines",-2.5\r\nconstructor, spaced ,1e2\r\n 001 ,Other,0')))
      .resolves.toEqual([
        { id: '001', name: '한글, 이름', score: 42 },
        { id: '__proto__', name: 'two\nlines', score: -2.5 },
        { id: 'constructor', name: ' spaced ', score: 100 },
        { id: ' 001 ', name: 'Other', score: 0 },
      ]);
  });

  it.each([
    ['empty file', ''],
    ['header only', 'id,name,score\n'],
    ['reordered columns', 'name,id,score\nAlpha,001,42'],
    ['extra columns', 'id,name,score,extra\n001,Alpha,42,x'],
    ['case-changed header', 'ID,name,score\n001,Alpha,42'],
    ['empty ID', 'id,name,score\n ,Alpha,42'],
    ['empty name', 'id,name,score\n001, ,42'],
    ['empty score', 'id,name,score\n001,Alpha, '],
    ['infinite score', 'id,name,score\n001,Alpha,Infinity'],
    ['NaN score', 'id,name,score\n001,Alpha,NaN'],
    ['duplicate ID', 'id,name,score\n001,Alpha,42\n001,Beta,75'],
    ['inconsistent fields', 'id,name,score\n001,Alpha,42\n002,Beta'],
    ['unclosed quote', 'id,name,score\n001,"Alpha,42'],
    ['text after closing quote', 'id,name,score\n001,"Alpha"x,42'],
  ])('rejects %s without replacing application-owned rows', async (_label, text) => {
    let rows = createCsvFileRows();
    const original = rows;
    const snapshot = JSON.stringify(rows);
    await expect(readCsvFile(file(text)).then(next => { rows = next; })).rejects.toThrow();
    expect(rows).toBe(original);
    expect(JSON.stringify(rows)).toBe(snapshot);
  });

  it('replaces rows only after the complete file has passed validation', async () => {
    let rows = createCsvFileRows();
    const original = rows;
    await expect(readCsvFile(file('id,name,score\n004,Valid,1\n005,Invalid,NaN'))
      .then(next => { rows = next; })).rejects.toThrow();
    expect(rows).toBe(original);
    rows = await readCsvFile(file('id,name,score\n004,Valid,1'));
    expect(rows).toEqual([{ id: '004', name: 'Valid', score: 1 }]);
    expect(original).toEqual(createCsvFileRows());
  });

  it.each(['=SUM(A1)', '+1', '-1', '@command', '  =SUM(A1)', '\tplain', '\rplain', '\nplain'])
  ('prefixes spreadsheet-sensitive ID and name %j without modifying Core or source data', async value => {
    const rows = [{ id: value, name: value, score: -42 }];
    const snapshot = JSON.stringify(rows);
    const output = exportCsvFileRows(rows);
    await expect(readCsvFile(file(output))).resolves.toEqual([{ id: `'${value}`, name: `'${value}`, score: -42 }]);
    expect(JSON.stringify(rows)).toBe(snapshot);
    const raw = exportCominsRowsToCsv({ rows, columns: [{ id: 'name', value: row => row.name }] });
    expect(raw).not.toBe(exportCominsRowsToCsv({ rows: [{ name: `'${value}` }], columns: [{ id: 'name', value: row => row.name }] }));
  });

  it('exports exact headers and quoting while keeping ordinary values and existing apostrophes intact', async () => {
    expect(exportCsvFileRows(createCsvFileRows())).toBe('id,name,score\n001,Alpha,42\n002,Beta,75\n003,Gamma,90');
    const rows = [{ id: '001', name: 'Alpha, "quoted"\nline', score: 0 }, { id: "'=1", name: ' plain', score: 2 }];
    await expect(readCsvFile(file(exportCsvFileRows(rows)))).resolves.toEqual(rows);
  });
});
