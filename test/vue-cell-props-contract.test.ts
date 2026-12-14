// @vitest-environment jsdom
import { createApp, h, nextTick, ref, shallowRef } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CominsTable from '../src/vue/CominsTable.vue';
import { createCominsTableState } from '../src/core/state/table';
import { copyCominsCell, isCominsCellDisabled } from '../src/core/editing/cells';
import { fillCominsCellRange, pasteCominsText } from '../src/core/editing/clipboard';
import { normalizeVueColumns, projectVueColumn } from '../src/vue/model';
import { projectVueClipboardState } from '../src/vue/clipboard-bridge';
import type { CominsCellRenderPayload, CominsTableColumn, CominsTableProps, CominsTableRef } from '../src/vue/types';

type Row = { id: string; name: string; profile: { score: number } };
type Payload = CominsCellRenderPayload<Row, number>;
const initial: Row[] = [
  { id: 'a', name: 'Alpha', profile: { score: 30 } },
  { id: 'b', name: 'Beta', profile: { score: 10 } },
  { id: 'c', name: 'Gamma', profile: { score: 20 } },
];
const cleanups: Array<() => void> = [];
afterEach(() => { cleanups.splice(0).reverse().forEach(close => close()); vi.restoreAllMocks(); });
// 아직 구현되지 않은 JS 입력도 mount하여 실제 연결 경로의 실패를 확인한다.
function columns(props: unknown): CominsTableColumn<Row>[] {
  return [{ field: 'profile.score', id: 'score', label: 'Score', sort: true,
    cell: { props, parseClipboard: ({ text }: { text: string }) => Number(text) } },
  { field: 'name', label: 'Name' }] as unknown as CominsTableColumn<Row>[];
}
async function mount(value: CominsTableColumn<Row>[], patch: Partial<CominsTableProps<Row>> = {}) {
  const input = shallowRef<CominsTableProps<Row>>({ data: initial, columns: value, getRowId: row => row.id,
    cellSelection: true, rowSelectionOnClick: false, clipboard: true, clipboardPaste: true, fillHandle: true, ...patch });
  const api = ref<CominsTableRef<Row>>(), errors: unknown[] = [], changes: Row[][] = [], clipboardErrors: Error[] = [];
  const clicked = vi.fn(), host = document.createElement('div'); document.body.append(host);
  const app = createApp({ render: () => h(CominsTable<Row>, { ...input.value, ref: api, onClickCell: clicked,
    onChangeData: (data: Row[]) => { changes.push(data); input.value = { ...input.value, data }; },
    onClipboardError: (error: Error) => clipboardErrors.push(error),
  }) });
  app.config.errorHandler = error => errors.push(error); app.mount(host); await nextTick();
  cleanups.push(() => { app.unmount(); host.remove(); });
  const cell = (index: number) => host.querySelector<HTMLElement>(`tr[data-comins-row-data-index="${index}"] td[data-comins-column-id="score"]`)!;
  return { input, api, errors, changes, clipboardErrors, clicked, host, cell };
}
function click(cell: Element, shiftKey = false) { cell.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey })); }
function projected(props: unknown, order: string[] = ['a', 'b', 'c'], disabled?: (row: Row, index: number) => boolean) {
  const metadata = normalizeVueColumns(columns(props));
  const state = createCominsTableState({ rows: initial, columns: metadata.map(projectVueColumn), getRowId: row => row.id });
  return projectVueClipboardState(state, metadata, order, disabled);
}

describe('Vue Cell dynamic props and style share one typed resolution contract (G04)', () => {
  it('executes a static props.style callback with nested value and sorted source/visible coordinates', async () => {
    const seen: Payload[] = [], style = vi.fn((payload: Payload) => { seen.push(payload); return { color: payload.value === 10 ? 'blue' : 'red' }; });
    const view = await mount(columns({ style }));
    expect(view.errors).toEqual([]); expect(view.cell(1).style.color).toBe('blue');
    view.api.value!.setSortState({ columnId: 'score', direction: 'asc' }); await nextTick();
    expect(seen.some(payload => payload.value === 10 && payload.row.id === 'b' && payload.row.index === 0 && payload.row.dataIndex === 1)).toBe(true);
    expect(seen.find(payload => payload.row.id === 'b')!.column).toMatchObject({ id: 'score', field: 'profile.score', index: 0 });
    expect(style).toHaveBeenCalled(); expect(initial[1]!.profile.score).toBe(10);
  });

  it('resolves props(payload), nested class/style callbacks and replacement callbacks without stale attributes', async () => {
    const first = vi.fn((payload: Payload) => ({ class: `first-${payload.value}`, style: ({ value }: Payload) => ({ color: value === 10 ? 'blue' : 'red' }) }));
    const view = await mount(columns(first));
    expect(view.errors).toEqual([]); expect(view.cell(1).classList.contains('first-10')).toBe(true); expect(view.cell(1).style.color).toBe('blue');
    const latest = vi.fn(({ value }: Payload) => ({ class: value === 10 ? 'latest' : undefined, style: () => undefined }));
    view.input.value = { ...view.input.value, columns: columns(latest) }; await nextTick();
    expect(view.cell(1).classList.contains('latest')).toBe(true); expect(view.cell(1).classList.contains('first-10')).toBe(false);
    expect(view.cell(1).style.color).toBe(''); expect(latest).toHaveBeenCalled();
    view.input.value = { ...view.input.value, data: initial.map(row => row.id === 'b' ? { ...row, profile: { score: 99 } } : row) }; await nextTick();
    expect(view.cell(1).classList.contains('latest')).toBe(false);
    expect(latest).toHaveBeenCalledWith(expect.objectContaining({ value: 99, row: expect.objectContaining({ id: 'b', dataIndex: 1 }) }));
    expect(view.errors).toEqual([]);
  });

  it.each(['static', 'resolver'] as const)('prevents disabled %s Cell click selection and notifications', async mode => {
    const props = { disabled: ({ row }: Payload) => row.id === 'b' };
    const view = await mount(columns(mode === 'resolver' ? () => props : props));
    expect(view.errors).toEqual([]); expect(view.cell(1).getAttribute('aria-disabled')).toBe('true');
    click(view.cell(1)); await nextTick();
    expect(view.api.value!.getSelection().cell).toBeNull(); expect(view.api.value!.getSelection().rowIds).toEqual([]);
    expect(view.clicked).not.toHaveBeenCalled();
    click(view.cell(0)); await nextTick();
    expect(view.api.value!.getSelection().cell).toEqual({ rowId: 'a', columnId: 'score' }); expect(view.clicked).toHaveBeenCalledTimes(1);
  });

  it('keeps row-disabled precedence over a resolver returning disabled:false', async () => {
    const view = await mount(columns(() => ({ disabled: false })), { rowProps: { disabled: row => row.id === 'b' } });
    expect(view.errors).toEqual([]); expect(view.cell(1).getAttribute('aria-disabled')).toBe('true');
    click(view.cell(1)); await nextTick(); expect(view.api.value!.getSelection().cell).toBeNull(); expect(view.clicked).not.toHaveBeenCalled();
    const state = projected(() => ({ disabled: false }), undefined, row => row.id === 'b');
    expect(copyCominsCell(state, { rowId: 'b', columnId: 'score' })).toBeNull();
  });

  it('evaluates resolved copyable/pasteable guards with current source and visible indexes', () => {
    const seen: Payload[] = [];
    const state = projected((payload: Payload) => { seen.push(payload); return { copyable: payload.row.id !== 'b', pasteable: ({ row }: Payload) => row.id !== 'b' }; }, ['b', 'c', 'a']);
    expect(copyCominsCell(state, { rowId: 'b', columnId: 'score' })).toBeNull();
    expect(pasteCominsText(state, { rowId: 'b', columnId: 'score' }, '90').rows).toBe(state.rows);
    expect(seen.some(payload => payload.value === 10 && payload.row.index === 0 && payload.row.dataIndex === 1)).toBe(true);
    const next = pasteCominsText(state, { rowId: 'a', columnId: 'score' }, '90');
    expect(next.rows[0]!.profile.score).toBe(90); expect(initial[0]!.profile.score).toBe(30);
  });

  it('uses resolved disabled guards in Core selection/clipboard projection', () => {
    const state = projected(({ row }: Payload) => ({ disabled: row.id === 'b' }));
    expect(isCominsCellDisabled(state, state.rows[1]!, 'b', state.columns[0]!)).toBe(true);
    expect(copyCominsCell(state, { rowId: 'b', columnId: 'score' })).toBeNull();
    expect(pasteCominsText(state, { rowId: 'b', columnId: 'score' }, '90')).toBe(state);
  });

  it('applies resolved guards to Fill using the existing Core skip policy without mutating originals', () => {
    const state = projected(({ row }: Payload) => ({ pasteable: row.id !== 'b' }));
    const next = fillCominsCellRange(state, { source: { rowId: 'a', columnId: 'score' },
      target: { anchor: { rowId: 'a', columnId: 'score' }, focus: { rowId: 'c', columnId: 'score' } } });
    expect(next.rows.map(row => row.profile.score)).toEqual([30, 10, 30]);
    expect(initial.map(row => row.profile.score)).toEqual([30, 10, 20]);
    const blocked = projected(() => ({ copyable: false }));
    expect(fillCominsCellRange(blocked, { source: { rowId: 'a', columnId: 'score' },
      target: { anchor: { rowId: 'a', columnId: 'score' }, focus: { rowId: 'c', columnId: 'score' } } })).toBe(blocked);
  });

  it.each([{ innerHTML: '<img src=x>' }, { textContent: 'replace' }, { onClick: () => undefined }, { disabled: 'yes' }, { colSpan: 0 }])
    ('rejects invalid resolved Cell props before clipboard evaluates them (%j)', value => {
      const state = projected(() => value);
      expect(() => copyCominsCell(state, { rowId: 'a', columnId: 'score' })).toThrow(/Vue Cell/);
    });
});
