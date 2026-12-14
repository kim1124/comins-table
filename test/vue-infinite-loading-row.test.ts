// @vitest-environment jsdom
import { createApp, h, nextTick, shallowRef } from 'vue';
import { afterEach, expect, it } from 'vitest';
import CominsTable from '../src/vue/CominsTable.vue';
import type { CominsTableProps } from '../src/vue/types';

type Row = { id: number; name: string };
const data = [{ id: 1, name: 'One' }, { id: 2, name: 'Two' }];
const cleanups: Array<() => void> = [];
afterEach(() => cleanups.splice(0).forEach(close => close()));

it.each(['infinite', 'lazy'] as const)('renders one real tbody loading row and the shared spinner for controlled %s append loading only', async mode => {
  const input = shallowRef<CominsTableProps<Row>>({ data, columns: [{ field: 'name', label: 'Name' }], getRowId: row => row.id,
    loadingMore: true, hasMoreRows: true, ...(mode === 'lazy' ? { lazyLoad: true } : { infiniteScroll: true }) });
  const host = document.createElement('div'); document.body.append(host);
  const app = createApp({ render: () => h(CominsTable<Row>, input.value) }); app.mount(host); cleanups.push(() => { app.unmount(); host.remove(); }); await nextTick();
  const row = host.querySelector('tbody tr.comins-table__infinite-loading-row');
  expect(row).not.toBeNull(); expect(host.querySelectorAll('tbody tr.comins-table__infinite-loading-row')).toHaveLength(1);
  expect(row!.querySelector('[data-testid="data-table-infinite-loading-row"]')?.getAttribute('colspan')).toBe('1');
  expect(row!.querySelector('[data-testid="data-table-infinite-loading-spinner"]')?.classList.contains('comins-table__loading-spinner')).toBe(true);
  expect(host.querySelector('.comins-table > [role="status"]')).toBeNull();
  expect(host.querySelectorAll('tr[data-comins-row-data-index]')).toHaveLength(2);
  input.value = { ...input.value, loadingMore: false }; await nextTick(); expect(host.querySelector('.comins-table__infinite-loading-row')).toBeNull();
  input.value = { ...input.value, loadingMore: true, hasMoreRows: false }; await nextTick(); expect(host.querySelector('.comins-table__infinite-loading-row')).toBeNull();
  expect(host.querySelector('.comins-table > [role="status"]')).toBeNull();
  input.value = { ...input.value, hasMoreRows: true, data: [] }; await nextTick(); expect(host.querySelector('.comins-table__infinite-loading-row')).toBeNull();
  expect(host.querySelector('[data-testid="data-table-empty-state"]')).not.toBeNull();
  input.value = { ...input.value, data, lazyLoad: false, infiniteScroll: false }; await nextTick(); expect(host.querySelector('.comins-table__infinite-loading-row')).toBeNull();
  expect(host.querySelector('.comins-table > [role="status"]')).toBeNull();
});
