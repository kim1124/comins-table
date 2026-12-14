import { exportCominsRowsToCsv, importCominsRowsFromCsv } from '../../../src/core';

export type CsvFileRow = { id: string; name: string; score: number };
export type CsvFileInput = Pick<File, 'size' | 'arrayBuffer'>;

// React Playground와 동일한 파일 경계. Core의 문자·셀 제한은 별도로 유지합니다.
export const CSV_FILE_MAX_BYTES = 1_000_000;

export function createCsvFileRows(): CsvFileRow[] {
  return [
    { id: '001', name: 'Alpha', score: 42 },
    { id: '002', name: 'Beta', score: 75 },
    { id: '003', name: 'Gamma', score: 90 },
  ];
}

export async function readCsvFile(file: CsvFileInput): Promise<CsvFileRow[]> {
  // 배열 버퍼를 할당하기 전에 byte 크기를 제한합니다.
  if (file.size > CSV_FILE_MAX_BYTES) throw new Error('File too large');
  const csv = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
  const ids = new Set<string>();
  const rows = importCominsRowsFromCsv<CsvFileRow>({
    text: csv,
    mapRow: ({ cells, headers }) => {
      if (headers?.length !== 3 || headers.join(',') !== 'id,name,score') {
        throw new Error('Unexpected columns');
      }
      const [id, name, rawScore] = cells;
      const score = Number(rawScore);
      if (!id?.trim() || !name?.trim() || !rawScore?.trim() || !Number.isFinite(score) || ids.has(id)) {
        throw new Error('Invalid row');
      }
      ids.add(id);
      return { id, name, score };
    },
  });
  if (!rows.length) throw new Error('No data rows');
  return rows;
}

// 수식 방어는 다운로드 예제의 정책이며 Core 원본 문자열 정책을 변경하지 않습니다.
function spreadsheetText(value: string): string {
  return /^[\t\r\n]|^\s*[=+\-@]/u.test(value) ? `'${value}` : value;
}

export function exportCsvFileRows(rows: readonly CsvFileRow[]): string {
  return exportCominsRowsToCsv({
    rows,
    columns: [
      { id: 'id', value: (row: CsvFileRow) => spreadsheetText(row.id) },
      { id: 'name', value: (row: CsvFileRow) => spreadsheetText(row.name) },
      { id: 'score', value: (row: CsvFileRow) => row.score },
    ],
  });
}
