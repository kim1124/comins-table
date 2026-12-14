// @vitest-environment jsdom
import { createApp, h, nextTick, ref, shallowRef, type App } from 'vue';
import { afterEach, expect, it, vi } from 'vitest';
import CominsTable from '../src/vue/CominsTable.vue';
import { updateCominsTreeItem, type CominsTreeNode } from '../src/tree';
import type { CominsTableColumn, CominsTableProps, CominsTableRef } from '../src/vue/types';

type Row = { id: string; name: string; age: number };
const columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name' }, { field: 'age', label: 'Age' }];
function initial(): CominsTreeNode<Row>[] {
  return [{ item: { id: 'department', name: 'Department', age: 100 }, expand: false, children: [
    { item: { id: 'a', name: 'Leaf A', age: 10 } },
    { item: { id: 'team', name: 'Team', age: 200 }, expand: false, children: [{ item: { id: 'b', name: 'Leaf B', age: 20 } }] },
  ] }, { item: { id: 'c', name: 'Leaf C', age: 30 } }];
}
const cleanups: Array<() => void> = [];
async function mount(summary: NonNullable<CominsTableProps<Row>['summary']>) {
  const original = initial(), api = ref<CominsTableRef<Row>>();
  const input = shallowRef<CominsTableProps<Row>>({ data: [], columns, getRowId: row => row.id, tree: { nodes: original }, summary });
  const host = document.createElement('div'), errors: unknown[] = []; document.body.append(host);
  const changed = vi.fn((nodes: CominsTreeNode<Row>[]) => { input.value = { ...input.value, tree: { ...input.value.tree!, nodes } }; });
  const app: App = createApp({ render: () => h(CominsTable<Row>, { ...input.value, ref: api, onChangeTreeData: changed }) });
  app.config.errorHandler = error => errors.push(error); app.mount(host); await nextTick();
  cleanups.push(() => { app.unmount(); host.remove(); });
  const value = (id: string) => host.querySelector(`[data-comins-summary-column-id="${id}"]`)?.textContent;
  return { input, original, api, errors, host, value };
}
afterEach(() => { cleanups.splice(0).forEach(close => close()); vi.restoreAllMocks(); });

it('aggregates every Tree leaf and excludes branch items regardless of the actual expanded/collapsed projection', async () => {
  // React Tree wrapper supplies getCominsTreeLeafItems(data) to summaryRows.
  const view = await mount({ columns: { name: 'count', age: 'sum' } }); expect(view.errors).toEqual([]);
  const untouched = JSON.stringify(view.original);
  expect(view.host.querySelectorAll('tr[data-comins-row-data-index]')).toHaveLength(2);
  expect(view.value('name')).toBe('3'); expect(view.value('age')).toBe('60');
  view.api.value!.expand(); await nextTick();
  expect(view.host.querySelectorAll('tr[data-comins-row-data-index]')).toHaveLength(5);
  expect(view.value('name')).toBe('3'); expect(view.value('age')).toBe('60');
  view.api.value!.fold(); await nextTick();
  expect(view.host.querySelectorAll('tr[data-comins-row-data-index]')).toHaveLength(2);
  expect(view.value('name')).toBe('3'); expect(view.value('age')).toBe('60');
  expect(JSON.stringify(view.original)).toBe(untouched); expect(view.errors).toEqual([]);
});

it('passes hidden descendant leaf rows/values to custom summary callbacks and reflects immutable leaf edits without exposing branches', async () => {
  const aggregate = vi.fn(({ values }: { rows: readonly Row[]; values: readonly unknown[] }) => values.reduce<number>((sum, value) => sum + Number(value), 0));
  const format = vi.fn(({ value }: { value: import('vue').VNodeChild; rows: readonly Row[] }) => `Leaves ${value}`);
  const view = await mount({ columns: { age: { aggregate, format } } }); expect(view.errors).toEqual([]);
  expect(aggregate).toHaveBeenLastCalledWith(expect.objectContaining({ rows: [expect.objectContaining({ id: 'a' }), expect.objectContaining({ id: 'b' }), expect.objectContaining({ id: 'c' })], values: [10, 20, 30] }));
  expect(view.value('age')).toBe('Leaves 60');
  const nodes = updateCominsTreeItem(view.input.value.tree!.nodes, 'b', row => row.id, row => ({ ...row, age: 25 }));
  view.input.value = { ...view.input.value, tree: { ...view.input.value.tree!, nodes } }; await nextTick();
  expect(view.value('age')).toBe('Leaves 65');
  expect(format).toHaveBeenLastCalledWith(expect.objectContaining({ rows: [expect.objectContaining({ id: 'a' }), expect.objectContaining({ id: 'b', age: 25 }), expect.objectContaining({ id: 'c' })] }));
  expect(view.host.querySelectorAll('tr[data-comins-row-data-index]')).toHaveLength(2); expect(view.original[0]!.children![1]!.children![0]!.item.age).toBe(20);
});
