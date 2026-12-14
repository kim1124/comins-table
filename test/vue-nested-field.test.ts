// @vitest-environment jsdom
import { createApp, h, nextTick, ref, shallowRef } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CominsTable from '../src/vue/CominsTable.vue';
import { createCominsTableState, getCominsSortedRowIndexes } from '../src/core';
import { fillCominsCellRange, pasteCominsText } from '../src/core/editing/clipboard';
import { projectVueClipboardState } from '../src/vue/clipboard-bridge';
import { createVueCellPayload, normalizeVueColumns, projectVueColumn } from '../src/vue/model';
import { projectVueRows } from '../src/vue/rows';
import type { CominsTableColumn, CominsTableProps, CominsTableRef } from '../src/vue/types';

type Row = { id: string; profile: { score: number; name: string }; untouched: { flag: boolean } };
const makeRows = (): Row[] => [
  { id: 'a', profile: { score: 42, name: 'Alpha' }, untouched: { flag: true } },
  { id: 'b', profile: { score: 7, name: 'Beta' }, untouched: { flag: false } },
];
const cleanups: Array<() => void> = [];
afterEach(() => { for (const close of cleanups.splice(0)) close(); vi.restoreAllMocks(); });

async function mount(data: Row[], columns: CominsTableColumn<Row>[]) {
  const input = shallowRef<CominsTableProps<Row>>({ data, columns, getRowId: row => row.id,
    clipboard: true, clipboardPaste: true, cellSelection: true, fillHandle: true });
  const api = ref<CominsTableRef<Row>>();
  const changes: Row[][] = [], errors: unknown[] = [], clipboardErrors: Error[] = [];
  const host = document.createElement('div'); document.body.append(host);
  const app = createApp({ render: () => h(CominsTable<Row>, { ...input.value, ref: api,
    onChangeData: (next: Row[]) => { changes.push(next); input.value = { ...input.value, data: next }; },
    onClipboardError: (error: Error) => clipboardErrors.push(error),
  }) });
  app.config.errorHandler = error => errors.push(error);
  app.mount(host); await nextTick();
  cleanups.push(() => { app.unmount(); host.remove(); });
  const cell = (index: number, id = 'score') => host.querySelectorAll('tr[data-comins-row-data-index]')[index]!
    .querySelector<HTMLElement>(`td[data-comins-column-id="${id}"]`)!;
  return { input, api, changes, errors, clipboardErrors, host, cell };
}
function click(element: Element, init: MouseEventInit = {}) {
  element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...init }));
}
function clipboard(element: Element, kind: 'copy' | 'paste', text = '') {
  const values = new Map([['text/plain', text]]);
  const event = new Event(kind, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', { value: {
    types: ['text/plain'],
    getData: (type: string) => values.get(type) ?? '',
    setData: (type: string, value: string) => values.set(type, value),
  } });
  element.dispatchEvent(event);
  return values.get('text/plain');
}

describe('Vue nested field value contract (G12)', () => {
  it('uses one raw nested value for default display, format, render and tooltip metadata', async () => {
    const rows = makeRows();
    const seen: number[] = [];
    const rendered = vi.fn(({ value }: { value: number }) => h('i', `render:${value}`));
    const tooltip = vi.fn(({ value }: { value: number }) => `tooltip:${value}`);
    const columns: CominsTableColumn<Row>[] = [
      { field: 'profile.score', id: 'score', label: 'Raw' },
      { field: 'profile.score', id: 'formatted', label: 'Formatted', cell: {
        format: ({ value, row, column }) => { seen.push(value); expect(row.data.profile.score).toBe(value);
          expect(column.field).toBe('profile.score'); return h('b', `format:${value}`); },
      } },
      { field: 'profile.score', id: 'rendered', label: 'Rendered', cell: {
        render: rendered, tooltip,
      } },
    ];
    const view = await mount(rows, columns);
    expect(view.cell(0).textContent).toBe('42');
    expect(view.cell(0, 'formatted').querySelector('b')?.textContent).toBe('format:42');
    expect(view.cell(0, 'rendered').querySelector('i')?.textContent).toBe('render:42');
    view.cell(0, 'rendered').dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
    await nextTick();
    expect(document.querySelector('[role="tooltip"]')?.textContent).toBe('tooltip:42');
    expect(rendered).toHaveBeenCalled(); expect(tooltip).toHaveBeenCalledTimes(1);
    expect(seen).toContain(42); expect(seen).toContain(7);
    expect(view.errors).toEqual([]);
  });

  it('passes nested values and original rows to custom sort and custom filtering', () => {
    const rows = makeRows();
    const comparator = vi.fn((left: number, right: number, leftRow: Row, rightRow: Row) => {
      expect(left).toBe(leftRow.profile.score); expect(right).toBe(rightRow.profile.score);
      return left - right;
    });
    const filter = vi.fn(({ value, row }: { value: number; row: Row }) => {
      expect(value).toBe(row.profile.score); return value;
    });
    const columns = normalizeVueColumns<Row>([{ field: 'profile.score', id: 'score', label: 'Score',
      sort: comparator, filter: { kind: 'number', getValue: filter } }]);
    const state = createCominsTableState({ rows, getRowId: row => row.id,
      columns: columns.map(projectVueColumn), sortModel: [{ columnId: 'score', direction: 'asc' }] });
    expect(getCominsSortedRowIndexes(state)).toEqual([1, 0]);
    const filtered = projectVueRows(state, { columnFiltering: { model: [{ columnId: 'score', operator: 'greaterThan', value: 10 }] } });
    expect(filtered.map(row => row.rowId)).toEqual(['a']);
    expect(comparator).toHaveBeenCalled(); expect(filter).toHaveBeenCalledTimes(2);
  });

  it('shares raw nested values across copy, paste parser, selected cells and Fill without mutating input', async () => {
    const rows = makeRows(), before = JSON.stringify(rows);
    const parsed = vi.fn(({ value, text }: { value: number; text: string }) => {
      expect(value).toBe(7); return Number(text);
    });
    const guarded = vi.fn(({ value }: { value: number }) => Number.isFinite(value));
    const filled = vi.fn(({ value }: { value: unknown }) => { expect(value).toBe(42); return true; });
    const view = await mount(rows, [{ field: 'profile.score', id: 'score', label: 'Score', cell: {
      props: { copyable: guarded, pasteable: guarded }, parseClipboard: parsed, validateFill: filled,
    } }]);
    click(view.cell(0)); await nextTick();
    expect(view.api.value!.getSelectedCells()).toEqual([{ rowId: 'a', columnId: 'score', value: 42 }]);
    expect(clipboard(view.cell(0), 'copy')).toBe('42');
    click(view.cell(1)); await nextTick();
    clipboard(view.cell(1), 'paste', '90'); await nextTick();
    expect(view.errors).toEqual([]); expect(view.clipboardErrors).toEqual([]);
    expect(view.changes).toHaveLength(1);
    expect(view.changes[0]![1]!.profile.score).toBe(90);
    expect(view.cell(1).textContent).toBe('90');
    expect(parsed).toHaveBeenCalledTimes(1);
    expect(view.changes[0]![1]!.profile).not.toBe(rows[1]!.profile);
    expect(view.changes[0]![1]!.untouched).toBe(rows[1]!.untouched);
    click(view.cell(0)); click(view.cell(1), { shiftKey: true }); await nextTick();
    expect(view.api.value!.fillSelection('down')).toBe(true); await nextTick();
    expect(view.clipboardErrors).toEqual([]);
    expect(view.changes).toHaveLength(2);
    expect(view.changes.at(-1)!.map(row => row.profile.score)).toEqual([42, 42]);
    expect(view.cell(1).textContent).toBe('42');
    expect(filled).toHaveBeenCalled(); expect(guarded).toHaveBeenCalled();
    expect(JSON.stringify(rows)).toBe(before); expect(view.errors).toEqual([]);
  });

  it('keeps null and absent intermediate objects empty without reading a dotted literal property', () => {
    type Optional = { id: string; profile?: { score: number } | null };
    const [column] = normalizeVueColumns<Optional>([{ field: 'profile.score', label: 'Score' }]);
    for (const profile of [undefined, null, { score: 42 }]) {
      const row = { id: 'a', profile, 'profile.score': 999 };
      const payload = createVueCellPayload(column!, 0, { data: row, dataIndex: 0, index: 0,
        id: 'a', disabled: false, selected: false }, 0);
      expect(payload.value).toBe(profile?.score);
    }
  });

  it.each(['__proto__.g12Probe', 'constructor.prototype.g12Probe', 'prototype.g12Probe'])
    ('does not pollute Object.prototype or original rows through the Core path %s', field => {
      const before = Object.getOwnPropertyDescriptors(Object.prototype);
      const rows = [{ id: 'a' }, { id: 'b' }], original = JSON.stringify(rows);
      const columns = normalizeVueColumns([{ field, id: 'probe', label: 'Probe' }] as unknown as CominsTableColumn<{ id: string }>[]);
      const state = createCominsTableState({ rows, getRowId: row => row.id, columns: columns.map(projectVueColumn) });
      const projected = projectVueClipboardState(state, columns);
      const pasted = pasteCominsText(projected, { rowId: 'a', columnId: 'probe' }, 'g12-value', ['a', 'b']);
      fillCominsCellRange(pasted, {
        source: { anchor: { rowId: 'a', columnId: 'probe' }, focus: { rowId: 'a', columnId: 'probe' } },
        target: { anchor: { rowId: 'a', columnId: 'probe' }, focus: { rowId: 'b', columnId: 'probe' } },
      }, ['a', 'b']);
      expect(Object.getOwnPropertyDescriptors(Object.prototype)).toEqual(before);
      expect(Object.getPrototypeOf(rows[0])).toBe(Object.prototype);
      expect(JSON.stringify(rows)).toBe(original);
    });
});
