// @vitest-environment jsdom
import { createApp, h, nextTick, shallowRef } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CominsTable from '../src/vue/CominsTable.vue';
import type { CominsCellRenderPayload, CominsTableColumn, CominsTableProps } from '../src/vue/types';

type Row = { id: string; role: string; age: number };
const initial: Row[] = [
  { id: 'a', role: 'Owner', age: 30 },
  { id: 'b', role: 'Viewer', age: 10 },
  { id: 'c', role: 'Owner', age: 20 },
];
const cleanups: Array<() => void> = [];
function columns(className: (payload: CominsCellRenderPayload<Row, string>) => string | undefined): CominsTableColumn<Row>[] {
  return [
    { field: 'role', id: 'style', label: 'role', cell: { props: { class: className } } },
    { field: 'age', label: 'age', sort: true },
  ];
}
async function mount(value: CominsTableColumn<Row>[]) {
  const input = shallowRef<CominsTableProps<Row>>({ data: initial, columns: value, getRowId: row => row.id });
  const host = document.createElement('div');
  document.body.append(host);
  const errors: unknown[] = [];
  const app = createApp({ render: () => h(CominsTable<Row>, input.value) });
  app.config.errorHandler = error => errors.push(error);
  app.mount(host);
  await nextTick();
  cleanups.push(() => { app.unmount(); host.remove(); });
  return {
    input, host, errors,
    cells: () => [...host.querySelectorAll<HTMLTableCellElement>('tbody td[data-comins-column-id="style"]')],
  };
}
afterEach(() => { for (const close of cleanups.splice(0)) close(); vi.restoreAllMocks(); });

describe('Vue cell class resolver mirrors the React Cell style contract', () => {
  it('resolves each field value while preserving existing static classes and source rows', async () => {
    const snapshot = JSON.stringify(initial);
    const callback = vi.fn(({ value }: CominsCellRenderPayload<Row, string>) => value === 'Owner' ? 'cell-role-owner' : 'cell-role-muted');
    const view = await mount(columns(callback));
    expect(view.cells().map(cell => cell.classList.contains('cell-role-owner'))).toEqual([true, false, true]);
    expect(view.cells()[1]!.classList.contains('cell-role-muted')).toBe(true);
    expect(callback).toHaveBeenCalled();
    view.input.value = { ...view.input.value, columns: [
      { field: 'role', id: 'style', label: 'role', cell: { props: { class: 'static-cell-class' } } },
    ] };
    await nextTick();
    expect(view.cells().every(cell => cell.classList.contains('static-cell-class'))).toBe(true);
    expect(JSON.stringify(initial)).toBe(snapshot);
    expect(view.errors).toEqual([]);
  });

  it('refreshes typed value, source and visible indexes after sort and immutable data replacement', async () => {
    const callback = vi.fn(({ value, row, column }: CominsCellRenderPayload<Row, string>) =>
      `${value}-${row.id}-${row.dataIndex}-${row.index}-${column.id}-${column.index}`);
    const view = await mount(columns(callback));
    const sort = view.host.querySelector<HTMLButtonElement>('button[aria-label="Sort age"]')!;
    sort.click();
    await nextTick();
    expect(view.cells().map(cell => cell.className)).toEqual([
      expect.stringContaining('Viewer-b-1-0-style-0'),
      expect.stringContaining('Owner-c-2-1-style-0'),
      expect.stringContaining('Owner-a-0-2-style-0'),
    ]);
    view.input.value = { ...view.input.value, data: initial.map(row => row.id === 'b' ? { ...row, role: 'Editor', age: 40 } : row) };
    await nextTick();
    expect(view.cells().map(cell => cell.className)).toEqual([
      expect.stringContaining('Owner-c-2-0-style-0'),
      expect.stringContaining('Owner-a-0-1-style-0'),
      expect.stringContaining('Editor-b-1-2-style-0'),
    ]);
    const last = callback.mock.calls.findLast(([payload]) => payload.row.id === 'b')![0];
    expect(last.row.data).toEqual({ id: 'b', role: 'Editor', age: 40 });
    expect(initial[1]!.role).toBe('Viewer');
    expect(view.errors).toEqual([]);
  });

  it('uses the latest callback and removes a prior dynamic class when the resolver returns undefined', async () => {
    const view = await mount(columns(() => 'prior-cell-class'));
    expect(view.cells().every(cell => cell.classList.contains('prior-cell-class'))).toBe(true);
    const latest = vi.fn(({ value }: CominsCellRenderPayload<Row, string>) => value === 'Viewer' ? 'replacement-class' : undefined);
    view.input.value = { ...view.input.value, columns: columns(latest) };
    await nextTick();
    expect(view.cells().every(cell => !cell.classList.contains('prior-cell-class'))).toBe(true);
    expect(view.cells().map(cell => cell.classList.contains('replacement-class'))).toEqual([false, true, false]);
    expect(latest).toHaveBeenCalled();
    expect(view.errors).toEqual([]);
  });
});
