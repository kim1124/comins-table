// @vitest-environment jsdom
import { createApp, h, nextTick, shallowRef } from 'vue';
import { afterEach, expect, it, vi } from 'vitest';
import CominsTable from '../src/vue/CominsTable.vue';
import { validateVueTableInput } from '../src/vue/model';
import type { CominsTableProps } from '../src/vue/types';

type Row = { id: number; name: string };
const base: CominsTableProps<Row> = { data: [], columns: [{ field: 'name', label: 'Name' }], getRowId: row => row.id };
const cleanups: Array<() => void> = [];
afterEach(() => { cleanups.splice(0).forEach(close => close()); vi.restoreAllMocks(); });

it('validates the two explicit Loading options without admitting unknown props or non-finite counts', () => {
  expect(() => validateVueTableInput({ ...base, persistHeaderWhenEmpty: false, skeletonRowCount: 2.9 })).not.toThrow();
  for (const value of ['false', null, 1]) expect(() => validateVueTableInput({ ...base, persistHeaderWhenEmpty: value } as unknown as CominsTableProps<Row>)).toThrow('Invalid Vue empty-header flag');
  for (const value of ['5', null, NaN, Infinity]) expect(() => validateVueTableInput({ ...base, skeletonRowCount: value } as unknown as CominsTableProps<Row>)).toThrow('Invalid Vue skeleton row count');
  expect(() => validateVueTableInput({ ...base, skeletonRowCont: 5 } as unknown as CominsTableProps<Row>)).toThrow('Unsupported Vue Table option');
});

it.each([
  { count: undefined, pageSize: undefined, expected: 1 },
  { count: undefined, pageSize: 3, expected: 3 },
  { count: undefined, pageSize: 20, expected: 5 },
  { count: 0, pageSize: undefined, expected: 1 },
  { count: -2, pageSize: undefined, expected: 1 },
  { count: 2.9, pageSize: undefined, expected: 2 },
])('normalizes skeleton count $count/pageSize $pageSize to $expected while preserving explicit showHeader:false', async ({ count, pageSize, expected }) => {
  const input = shallowRef<CominsTableProps<Row>>({ ...base, loading: true, showHeader: false, skeletonRowCount: count,
    pagination: pageSize === undefined ? undefined : { pageIndex: 0, pageSize } });
  const host = document.createElement('div'); document.body.append(host);
  const app = createApp({ render: () => h(CominsTable<Row>, input.value) }); app.mount(host); cleanups.push(() => { app.unmount(); host.remove(); }); await nextTick();
  expect(host.querySelectorAll('[data-testid="loading-skeleton-row"]')).toHaveLength(expected);
  expect(host.querySelector('thead')).toBeNull(); expect(host.querySelector('[data-testid="data-table-loading-overlay"]')).not.toBeNull();
  input.value = { ...input.value, loading: false }; await nextTick(); expect(host.querySelector('thead')).toBeNull();
  expect(host.querySelector('[data-testid="data-table-empty-state"]')).not.toBeNull();
  input.value = { ...input.value, showHeader: true }; await nextTick(); expect(host.querySelector('thead')).not.toBeNull();
});

it('keeps an active Lazy request through callback identity/normalized batch stability, but aborts a real batch change', async () => {
  type Request = Parameters<NonNullable<CominsTableProps<Row>['onLazyLoad']>>[0];
  const requests: Request[] = [], first = vi.fn((request: Request) => { requests.push(request); return new Promise<void>(() => {}); });
  const second = vi.fn((request: Request) => { requests.push(request); return new Promise<void>(() => {}); });
  const input = shallowRef<CominsTableProps<Row>>({ ...base, lazyLoad: true, lazyLoadBatchSize: 1.2, onLazyLoad: first });
  const host = document.createElement('div'); document.body.append(host);
  const app = createApp({ render: () => h(CominsTable<Row>, input.value) }); app.mount(host); cleanups.push(() => { app.unmount(); host.remove(); });
  await vi.waitFor(() => expect(requests).toHaveLength(1)); expect(requests[0]!.limit).toBe(1);
  input.value = { ...input.value, onLazyLoad: second, lazyLoadBatchSize: 1.9 }; await nextTick(); await nextTick();
  expect(requests[0]!.signal.aborted).toBe(false); expect(second).not.toHaveBeenCalled();
  input.value = { ...input.value, lazyLoadBatchSize: 2.1 }; await nextTick();
  expect(requests[0]!.signal.aborted).toBe(true); await vi.waitFor(() => expect(second).toHaveBeenCalledTimes(1));
  expect(requests[1]).toMatchObject({ offset: 0, limit: 2, reason: 'initial' });
});

it('preserves Infinite row-count deduplication across same-length immutable data replacement', async () => {
  const rows: Row[] = [{ id: 1, name: 'One' }, { id: 2, name: 'Two' }], load = vi.fn();
  const input = shallowRef<CominsTableProps<Row>>({ ...base, data: rows, infiniteScroll: true, hasMoreRows: true, onLoadMore: load });
  const host = document.createElement('div'); document.body.append(host);
  const app = createApp({ render: () => h(CominsTable<Row>, input.value) }); app.mount(host); cleanups.push(() => { app.unmount(); host.remove(); }); await nextTick();
  const viewport = host.querySelector<HTMLElement>('.comins-table__body-viewport')!;
  Object.defineProperties(viewport, { clientHeight: { configurable: true, value: 100 }, scrollHeight: { configurable: true, value: 200 }, scrollTop: { configurable: true, value: 100 } });
  viewport.dispatchEvent(new Event('scroll')); expect(load).toHaveBeenCalledTimes(1);
  input.value = { ...input.value, data: rows.map(row => ({ ...row, name: `${row.name} updated` })) }; await nextTick();
  viewport.dispatchEvent(new Event('scroll')); expect(load).toHaveBeenCalledTimes(1);
  input.value = { ...input.value, data: [...input.value.data, { id: 3, name: 'Three' }] }; await nextTick();
  viewport.dispatchEvent(new Event('scroll')); expect(load).toHaveBeenCalledTimes(2);
});

it.each(['infinite', 'lazy'] as const)('uses the actual React default 160px scroll boundary for %s loading', async mode => {
  const load = vi.fn(), input: CominsTableProps<Row> = { ...base, data: [{ id: 1, name: 'One' }], hasMoreRows: true,
    ...(mode === 'lazy' ? { lazyLoad: true, onLazyLoad: load } : { infiniteScroll: true, onLoadMore: load }) };
  const host = document.createElement('div'); document.body.append(host);
  const app = createApp({ render: () => h(CominsTable<Row>, input) }); app.mount(host); cleanups.push(() => { app.unmount(); host.remove(); });
  if (mode === 'lazy') {
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(host.textContent).not.toContain('Loading more'));
  }
  const initial = mode === 'lazy' ? 1 : 0, viewport = host.querySelector<HTMLElement>('.comins-table__body-viewport')!;
  let top = 39;
  Object.defineProperties(viewport, { clientHeight: { configurable: true, value: 100 }, scrollHeight: { configurable: true, value: 300 }, scrollTop: { configurable: true, get: () => top } });
  viewport.dispatchEvent(new Event('scroll')); expect(load).toHaveBeenCalledTimes(initial);
  top = 40; viewport.dispatchEvent(new Event('scroll'));
  await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(initial + 1));
  if (mode === 'lazy') expect(load).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 1, reason: 'scroll' }));
});
