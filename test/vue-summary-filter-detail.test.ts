// @vitest-environment jsdom
import { createApp, h, nextTick, ref, shallowRef, type App } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CominsTable from '../src/vue/CominsTable.vue';
import type { CominsTableColumn, CominsTableProps, CominsTableRef } from '../src/vue/types';
import type { CominsColumnFilterRule } from '../src/core/rows/filtering';

const cleanups: Array<() => void> = [];
async function mount<TData extends object>(props: CominsTableProps<TData>, listeners: Record<string, unknown> = {}) {
  const input = shallowRef(props);
  const api = ref<CominsTableRef<TData>>();
  const errors: unknown[] = [];
  const host = document.createElement('div');
  document.body.append(host);
  const app: App = createApp({ render: () => h(CominsTable<TData>, { ...input.value, ...listeners, ref: api }) });
  app.config.errorHandler = error => errors.push(error);
  app.mount(host);
  await nextTick();
  cleanups.push(() => { app.unmount(); host.remove(); });
  return { input, api, errors, host };
}
function click(target: Element) { target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); }
function texts(host: HTMLElement, selector: string) { return [...host.querySelectorAll(selector)].map(node => node.textContent); }
afterEach(() => { for (const close of cleanups.splice(0)) close(); vi.restoreAllMocks(); });

type SummaryRow = { id: string; item: string; quantity: number; unitPrice: number; amount: number; score: number };
const summaryRows: SummaryRow[] = [
  { amount: 200, id: 'summary-a', item: 'Alpha', quantity: 2, score: 80, unitPrice: 100 },
  { amount: 600, id: 'summary-b', item: 'Beta', quantity: 3, score: 90, unitPrice: 200 },
  { amount: 1500, id: 'summary-c', item: 'Gamma', quantity: 5, score: 70, unitPrice: 300 },
];
const summaryColumns: CominsTableColumn<SummaryRow>[] = [
  { field: 'item', label: 'item' }, { field: 'quantity', label: 'quantity' },
  { field: 'unitPrice', label: 'unitPrice' }, { field: 'amount', label: 'amount' }, { field: 'score', label: 'score' },
];
const summaryBase: CominsTableProps<SummaryRow> = { data: summaryRows, columns: summaryColumns, getRowId: row => row.id };

describe('Vue existing Summary API contracts used by the four React cards', () => {
  it('calculates count, sum, average, maximum and minimum without mutating the source', async () => {
    const original = JSON.stringify(summaryRows);
    const view = await mount({ ...summaryBase, summary: {
      columns: { item: 'count', quantity: 'sum', unitPrice: 'avg', amount: 'max', score: 'min' },
    } });
    expect(texts(view.host, 'tfoot td')).toEqual(['3', '10', '200', '1500', '70']);
    view.input.value = { ...view.input.value, data: [] };
    await nextTick();
    expect(texts(view.host, 'tfoot td')).toEqual(['0', '', '', '', '']);
    expect(JSON.stringify(summaryRows)).toBe(original);
    expect(view.errors).toEqual([]);
  });

  it('spans exactly the next visible columns while retaining following aggregate identities', async () => {
    const view = await mount({ ...summaryBase, summary: { columns: {
      item: { aggregate: () => 'Grand Total', colSpan: 3 }, amount: 'sum', score: 'avg',
    } } });
    const cells = view.host.querySelectorAll<HTMLTableCellElement>('tfoot td');
    expect(cells).toHaveLength(3);
    expect(cells[0]!.colSpan).toBe(3);
    expect(texts(view.host, 'tfoot td')).toEqual(['Grand Total', '2300', '80']);
    view.api.value!.setColumnLayout({ columns: { quantity: { hidden: true } }, order: ['item', 'quantity', 'unitPrice', 'amount', 'score'] });
    await nextTick();
    expect(texts(view.host, 'tfoot td')).toEqual(['Grand Total', '80']);
    expect(view.host.querySelector('tfoot td')!.getAttribute('colspan')).toBe('3');
    expect(view.errors).toEqual([]);
  });

  it('renders VNode formatting, row style and per-cell class, alignment and spans', async () => {
    const view = await mount({ ...summaryBase, summary: { columns: {
      item: { aggregate: () => 'Formatted', colSpan: 3 },
      amount: { aggregate: 'sum', format: ({ value }) => h('strong', `₩${Number(value).toLocaleString('en-US')}`) },
      score: { aggregate: 'avg', format: ({ value }) => `${Number(value).toFixed(1)} points` },
    } } });
    expect(view.host.querySelector('tfoot strong')!.textContent).toBe('₩2,300');
    expect(texts(view.host, 'tfoot td')).toEqual(['Formatted', '₩2,300', '80.0 points']);
    view.input.value = { ...summaryBase, summary: {
      class: 'summary-row-highlight', style: { fontWeight: 800 }, columns: {
        item: { aggregate: () => 'Styled Total', colSpan: 3 },
        amount: { aggregate: 'sum', class: 'summary-cell-emphasis', colSpan: 2, style: { textAlign: 'right' } },
      },
    } };
    await nextTick();
    const row = view.host.querySelector<HTMLElement>('tfoot tr')!;
    const amount = view.host.querySelector<HTMLTableCellElement>('[data-comins-summary-column-id="amount"]')!;
    expect(row.classList.contains('summary-row-highlight')).toBe(true);
    expect(row.style.fontWeight).toBe('800');
    expect(amount.classList.contains('summary-cell-emphasis')).toBe(true);
    expect(amount.style.textAlign).toBe('right');
    expect(amount.colSpan).toBe(2);
    expect(amount.textContent).toBe('2300');
    expect(view.errors).toEqual([]);
  });
});

type FilterRow = { id: string; name: string; amount: number; joinedAt: string; active: boolean; region: string; status: string };
const filterRows: FilterRow[] = [
  { active: true, amount: 120, id: 'filter-a', joinedAt: '2026-01-12', name: 'Alpha', region: 'east', status: 'Active' },
  { active: false, amount: 80, id: 'filter-b', joinedAt: '2026-02-03', name: 'Beta', region: 'west', status: 'Review' },
  { active: true, amount: 210, id: 'filter-c', joinedAt: '2026-02-18', name: 'Gamma', region: 'east', status: 'Active' },
  { active: false, amount: 140, id: 'filter-d', joinedAt: '2026-03-02', name: 'Delta', region: 'west', status: 'Paused' },
  { active: true, amount: 95, id: 'filter-e', joinedAt: '2026-03-15', name: 'Epsilon', region: 'west', status: 'Active' },
  { active: true, amount: 180, id: 'filter-f', joinedAt: '2026-04-09', name: 'Zeta', region: 'east', status: 'Review' },
];
const filterColumns: CominsTableColumn<FilterRow>[] = [
  { field: 'name', label: 'name', sort: true, filter: { kind: 'text' } },
  { field: 'amount', label: 'amount', sort: true, filter: { kind: 'number' } },
  { field: 'joinedAt', label: 'joinedAt', sort: true, filter: { kind: 'date' } },
  { field: 'active', label: 'active', sort: true, filter: { kind: 'boolean' } },
  { field: 'status', label: 'status', sort: true, filter: { kind: 'text' } },
];
const filterBase: CominsTableProps<FilterRow> = { data: filterRows, columns: filterColumns, getRowId: row => row.id };
function filterDialog(host: HTMLElement, columnId: string) {
  const id = host.querySelector(`button[aria-label="Filter ${columnId}"]`)?.getAttribute('aria-controls');
  return id ? document.getElementById(id) : null;
}
function sourceIndexes(host: HTMLElement) {
  return [...host.querySelectorAll<HTMLElement>('tbody tr[data-comins-row-data-index]')].map(row => Number(row.dataset.cominsRowDataIndex));
}

describe('Vue existing controlled Filtering API', () => {
  it('emits a canonical numeric rule without an unrelated upper bound and applies its controlled echo', async () => {
    const changed = vi.fn();
    const view = await mount({ ...filterBase, columnFiltering: { model: [], onChangeModel: changed } });
    click(view.host.querySelector('button[aria-label="Filter amount"]')!);
    await nextTick();
    const dialog = filterDialog(view.host, 'amount')!;
    const operator = dialog.querySelector<HTMLSelectElement>('[aria-label="Filter operator"]')!;
    operator.value = 'greaterThan';
    operator.dispatchEvent(new Event('change', { bubbles: true }));
    const value = dialog.querySelector<HTMLInputElement>('[aria-label="Filter value"]')!;
    value.value = '120';
    value.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();
    click([...dialog.querySelectorAll('button')].find(button => button.textContent === 'Apply')!);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(changed.mock.calls[0]![0]).toEqual([{ columnId: 'amount', operator: 'greaterThan', value: 120 }]);
    view.input.value = { ...view.input.value, columnFiltering: { model: changed.mock.calls[0]![0], onChangeModel: changed } };
    await nextTick();
    expect(sourceIndexes(view.host)).toEqual([2, 3, 5]);
    expect(view.errors).toEqual([]);
  });

  it.each(['amount', 'joinedAt', 'active'])('opens the %s filter with an equals draft and a true Boolean default', async columnId => {
    const view = await mount({ ...filterBase, columnFiltering: { model: [], onChangeModel: vi.fn() } });
    click(view.host.querySelector(`button[aria-label="Filter ${columnId}"]`)!);
    await nextTick();
    const dialog = filterDialog(view.host, columnId)!;
    expect(dialog.querySelector<HTMLSelectElement>('[aria-label="Filter operator"]')!.value).toBe('equals');
    if (columnId === 'active') {
      expect(dialog.querySelector<HTMLSelectElement>('[aria-label="Filter value"]')!.value).toBe('true');
    }
    expect(view.errors).toEqual([]);
  });

  it('keeps an incomplete between draft open without replacing the previously applied rule', async () => {
    const changed = vi.fn();
    const model: CominsColumnFilterRule[] = [{ columnId: 'amount', operator: 'greaterThan', value: 120 }];
    const view = await mount({ ...filterBase, columnFiltering: { model, onChangeModel: changed } });
    click(view.host.querySelector('button[aria-label="Filter amount"]')!);
    await nextTick();
    const dialog = filterDialog(view.host, 'amount')!;
    const operator = dialog.querySelector<HTMLSelectElement>('[aria-label="Filter operator"]')!;
    operator.value = 'between'; operator.dispatchEvent(new Event('change', { bubbles: true }));
    await nextTick();
    const lower = dialog.querySelector<HTMLInputElement>('[aria-label="Filter value"]')!;
    lower.value = '90'; lower.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();
    click([...dialog.querySelectorAll('button')].find(button => button.textContent === 'Apply')!);
    await nextTick();
    expect(changed).not.toHaveBeenCalled();
    expect(filterDialog(view.host, 'amount')).not.toBeNull();
    expect(sourceIndexes(view.host)).toEqual([2, 3, 5]);
    expect(model).toEqual([{ columnId: 'amount', operator: 'greaterThan', value: 120 }]);
    expect(view.errors).toEqual([]);
  });

  it('uses value-free empty operators without a draft input or irrelevant rule values', async () => {
    const changed = vi.fn();
    const view = await mount({ ...filterBase, columnFiltering: { model: [], onChangeModel: changed } });
    click(view.host.querySelector('button[aria-label="Filter name"]')!);
    await nextTick();
    const dialog = filterDialog(view.host, 'name')!;
    const operator = dialog.querySelector<HTMLSelectElement>('[aria-label="Filter operator"]')!;
    operator.value = 'isEmpty'; operator.dispatchEvent(new Event('change', { bubbles: true }));
    await nextTick();
    expect(dialog.querySelector('[aria-label="Filter value"]')).toBeNull();
    click([...dialog.querySelectorAll('button')].find(button => button.textContent === 'Apply')!);
    expect(changed).toHaveBeenCalledWith([{ columnId: 'name', operator: 'isEmpty' }]);
    expect(view.errors).toEqual([]);
  });

  it('restores normalized UTC date values and cancels drafts without committing before Clear', async () => {
    const changed = vi.fn();
    const view = await mount({ ...filterBase, columnFiltering: {
      model: [{ columnId: 'joinedAt', operator: 'equals', value: Date.UTC(2026, 1, 3) }], onChangeModel: changed,
    } });
    const open = async () => { click(view.host.querySelector('button[aria-label="Filter joinedAt"]')!); await nextTick(); };
    await open();
    const dialog = () => filterDialog(view.host, 'joinedAt')!;
    const value = dialog().querySelector<HTMLInputElement>('[aria-label="Filter value"]')!;
    expect(value.value).toBe('2026-02-03');
    value.value = '2026-03-01'; value.dispatchEvent(new Event('input', { bubbles: true }));
    await nextTick();
    click([...dialog().querySelectorAll('button')].find(button => button.textContent === 'Cancel')!);
    await nextTick();
    expect(filterDialog(view.host, 'joinedAt')).toBeNull();
    expect(changed).not.toHaveBeenCalled();
    await open();
    expect(dialog().querySelector<HTMLInputElement>('[aria-label="Filter value"]')!.value).toBe('2026-02-03');
    click([...dialog().querySelectorAll('button')].find(button => button.textContent === 'Clear')!);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(changed).toHaveBeenCalledWith([]);
    expect(view.errors).toEqual([]);
  });

  it.each<{ kind: string; model: CominsColumnFilterRule[]; indexes: number[] }>([
    { kind: 'text', model: [{ columnId: 'name', operator: 'contains', value: 'ta' }], indexes: [1, 3, 5] },
    { kind: 'number', model: [{ columnId: 'amount', operator: 'greaterThan', value: 120 }], indexes: [2, 3, 5] },
    { kind: 'UTC date', model: [{ columnId: 'joinedAt', operator: 'between', value: '2026-02-01', valueTo: '2026-03-01' }], indexes: [1, 2] },
    { kind: 'boolean', model: [{ columnId: 'active', operator: 'equals', value: true }], indexes: [0, 2, 4, 5] },
  ])('projects $kind rules with stable source IDs and leaves application data untouched', async ({ model, indexes }) => {
    const original = JSON.stringify(filterRows);
    const view = await mount({ ...filterBase, columnFiltering: { model } });
    expect(sourceIndexes(view.host)).toEqual(indexes);
    view.api.value!.setSelectedRows([0]);
    expect(view.api.value!.getSelectedRows()[0]!.id).toBe(filterRows[indexes[0]!]!.id);
    view.input.value = { ...filterBase, columnFiltering: { model: [] } };
    await nextTick();
    expect(sourceIndexes(view.host)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(JSON.stringify(filterRows)).toBe(original);
    expect(view.errors).toEqual([]);
  });

  it('combines rules using AND before sorting, updates summaries and preserves empty Group headings', async () => {
    const grouped = {
      groups: ['east', 'empty', 'west'], getGroupId: (group: unknown) => String(group),
      getRowGroupId: (row: FilterRow) => row.region, aggregations: { amount: 'sum' as const },
    };
    const view = await mount({ ...filterBase, rowGrouping: grouped,
      columnFiltering: { model: [{ columnId: 'status', operator: 'equals', value: 'Active' }] },
      summary: { columns: { name: 'count', amount: 'sum' } },
    });
    expect(sourceIndexes(view.host)).toEqual([0, 2, 4]);
    expect(view.host.querySelectorAll('.comins-table__group-row')).toHaveLength(3);
    expect(view.host.querySelector('[data-comins-summary-column-id="name"]')!.textContent).toBe('3');
    expect(view.host.querySelector('[data-comins-summary-column-id="amount"]')!.textContent).toBe('425');
    view.input.value = { ...view.input.value, columnFiltering: { model: [
      { columnId: 'name', operator: 'contains', value: 'a' },
      { columnId: 'amount', operator: 'greaterThan', value: 150 },
      { columnId: 'active', operator: 'equals', value: true },
    ] } };
    view.api.value!.setSortState({ columnId: 'amount', direction: 'desc' });
    await nextTick();
    expect(sourceIndexes(view.host)).toEqual([2, 5]);
    view.input.value = { ...view.input.value, columnFiltering: { model: [{ columnId: 'name', operator: 'equals', value: 'Missing' }] } };
    await nextTick();
    expect(sourceIndexes(view.host)).toEqual([]);
    expect(view.host.querySelectorAll('.comins-table__group-row')).toHaveLength(3);
    expect(view.host.querySelector('[data-comins-summary-column-id="amount"]')!.textContent).toBe('');
    expect(view.errors).toEqual([]);
  });
});

type DetailRow = { id: string; name: string; age: number; status: string };
const detailRows: DetailRow[] = Array.from({ length: 8 }, (_, index) => ({ id: `fixed-${index + 1}`, name: `Owner ${index + 1}`, age: 20 + index, status: 'Active' }));
const detailColumns: CominsTableColumn<DetailRow>[] = [
  { field: 'name', label: 'name', sort: true }, { field: 'age', label: 'age', sort: true }, { field: 'status', label: 'status' },
];
const detailBase: CominsTableProps<DetailRow> = { data: detailRows, columns: detailColumns, getRowId: row => row.id };

describe('Vue existing controlled Detail API before three-card Playground parity', () => {
  it('retains a fixed 240px owner through pagination and column reorder and emits controlled collapse once', async () => {
    const expanded = vi.fn();
    const renderRowDetail: NonNullable<CominsTableProps<DetailRow>['renderRowDetail']> = ({ row }) => h('strong', `Detail ${row.id}`);
    const rendered = vi.fn(renderRowDetail);
    const view = await mount({ ...detailBase, expandedRowIds: ['fixed-1'], rowDetailHeight: 240,
      renderRowDetail: rendered, pagination: { pageIndex: 0, pageSize: 4 },
    }, { onChangeExpandedRowIds: expanded });
    const detail = () => view.host.querySelector<HTMLElement>('.comins-table__row-detail');
    expect(detail()!.style.height).toBe('240px');
    expect(detail()!.textContent).toBe('Detail fixed-1');
    expect(rendered.mock.calls[0]![0].row).toMatchObject({ id: 'fixed-1', dataIndex: 0, index: 0 });
    view.api.value!.setColumnLayout({ columns: { age: { hidden: true } }, order: ['status', 'name', 'age'] });
    await nextTick();
    expect(view.host.querySelector('.comins-table__detail-cell')!.getAttribute('colspan')).toBe('2');
    expect(detail()!.textContent).toBe('Detail fixed-1');
    view.input.value = { ...view.input.value, pagination: { pageIndex: 1, pageSize: 4 } };
    await nextTick();
    expect(detail()).toBeNull();
    view.input.value = { ...view.input.value, pagination: { pageIndex: 0, pageSize: 4 } };
    await nextTick();
    expect(detail()!.style.height).toBe('240px');
    click(view.host.querySelector('[aria-label="Toggle row detail"]')!);
    expect(expanded).toHaveBeenCalledTimes(1);
    expect(expanded).toHaveBeenCalledWith([]);
    expect(view.input.value.expandedRowIds).toEqual(['fixed-1']);
    expect(view.errors).toEqual([]);
  });

  it('keeps auto Detail free of fixed pixel height and preserves the tall 960px style and native action ownership', async () => {
    const action = vi.fn(), rowClick = vi.fn();
    const renderRowDetail: NonNullable<CominsTableProps<DetailRow>['renderRowDetail']> = ({ row }) => h('div', [
      h('strong', row.data.name), h('button', { type: 'button', onClick: action }, 'Detail action'),
    ]);
    const view = await mount({ ...detailBase, expandedRowIds: ['fixed-1'], rowDetailHeight: () => 'auto', renderRowDetail }, { onClickRow: rowClick });
    const detail = () => view.host.querySelector<HTMLElement>('.comins-table__row-detail')!;
    expect(detail().style.height).toBe('');
    expect(view.host.querySelector('.comins-table__detail-row')!.hasAttribute('data-comins-detail-key')).toBe(true);
    click(detail().querySelector('button')!);
    expect(action).toHaveBeenCalledTimes(1);
    expect(rowClick).not.toHaveBeenCalled();
    expect(view.api.value!.getSelection().rowIds).toEqual([]);
    view.input.value = { ...view.input.value, rowDetailHeight: 960 };
    await nextTick();
    expect(detail().style.height).toBe('960px');
    expect(view.host.querySelector('.comins-table__detail-row')!.hasAttribute('data-comins-detail-key')).toBe(false);
    expect(view.errors).toEqual([]);
  });
});
