// @vitest-environment jsdom
import { createApp, h, nextTick, ref, type App } from 'vue';
import { afterEach, expect, it, vi } from 'vitest';
import ContextMenu from '../example/vue/ContextMenu.vue';
import CominsTable from '../src/vue/CominsTable.vue';
import type { CominsTableColumn, CominsTableProps, CominsTableRef } from '../src/vue/types';
let app: App | undefined;
let host: HTMLElement | undefined;
let opener: HTMLButtonElement | undefined;
afterEach(() => { app?.unmount(); host?.remove(); opener?.remove(); app = undefined; host = undefined; opener = undefined; });
async function mountMenu() {
  host = document.createElement('div'); opener = document.createElement('button');
  document.body.append(host, opener); opener.focus();
  const close = vi.fn(), select = vi.fn();
  app = createApp({ render: () => h(ContextMenu, { label: 'Actions', position: { x: 20, y: 30 }, opener,
    items: [{ label: 'View', onSelect: select }, { label: 'Update', disabled: true, onSelect: select }, { label: 'Create', onSelect: select }], onClose: close }) });
  app.mount(host); await nextTick();
  return { close, select, menu: document.querySelector<HTMLElement>('[role="menu"]')! };
}
it('keeps the menu open through host programmatic scrolling after opener focus', async () => {
  const view = await mountMenu();
  document.body.dispatchEvent(new Event('scroll', { bubbles: false }));
  expect(view.close).not.toHaveBeenCalled();
  expect(document.activeElement?.textContent).toBe('View');
});
it('skips disabled items, restores opener focus and releases outside listeners on unmount', async () => {
  const view = await mountMenu();
  view.menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
  expect(document.activeElement?.textContent).toBe('Create');
  view.menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  expect(view.close).toHaveBeenCalledTimes(1); expect(document.activeElement).toBe(opener);
  app!.unmount(); app = undefined;
  document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  expect(view.close).toHaveBeenCalledTimes(1);
  expect(document.querySelector('[role="menu"]')).toBeNull();
});

type Row = { id: string | number; name: string; score: number };
const contextRows: Row[] = [
  { id: 1, name: 'Parent', score: 2 },
  { id: '1', name: 'Child', score: 1 },
];
const contextColumns: CominsTableColumn<Row>[] = [
  { field: 'name', label: 'Name' },
  { field: 'score', label: 'Score', sort: true },
];

async function mountContextTable(options: Partial<CominsTableProps<Row>> = {}, listeners: Record<string, unknown> = {}) {
  const api = ref<CominsTableRef<Row>>();
  const errors: unknown[] = [];
  host = document.createElement('div');
  document.body.append(host);
  app = createApp({
    render: () => h(CominsTable<Row>, {
      data: contextRows,
      columns: contextColumns,
      getRowId: (row: Row) => row.id,
      ...options,
      ...listeners,
      ref: api,
    }),
  });
  app.config.errorHandler = error => errors.push(error);
  app.mount(host);
  await nextTick();
  return { api, errors, host };
}

function contextRequest(target: Element, prevented = false) {
  const event = new MouseEvent('contextmenu', {
    bubbles: true, cancelable: true, clientX: 25, clientY: 40,
  });
  if (prevented) event.preventDefault();
  target.dispatchEvent(event);
  return event;
}

it('preserves Tree typed identities and leaf coordinates without treating its disclosure as a context target', async () => {
  const cell = vi.fn(), row = vi.fn();
  const nodes = [{ item: contextRows[0]!, expand: true, children: [{ item: contextRows[1]! }] }];
  const original = JSON.stringify(nodes);
  const view = await mountContextTable({ data: [], tree: { nodes } }, {
    onContextMenuCell: cell, onContextMenuRow: row,
  });
  view.api.value!.setSelectedRows([0, 1]);
  await nextTick();
  const leaves = view.host.querySelectorAll('tr[data-comins-row-data-index]');
  const child = leaves[1]!;
  contextRequest(child.querySelector('td')!);
  expect(cell).toHaveBeenCalledTimes(1);
  expect(row).not.toHaveBeenCalled();
  expect(cell.mock.calls[0]![0]).toMatchObject({
    index: 1, row: { id: '1', data: contextRows[1], dataIndex: 1, index: 1 },
    column: { id: 'name', index: 0 }, value: 'Child',
  });
  expect(cell.mock.calls[0]![0].event).toBeInstanceOf(MouseEvent);
  expect(view.api.value!.getSelection().rowIds).toEqual([1, '1']);
  contextRequest(child);
  expect(row).toHaveBeenCalledTimes(1);
  expect(row.mock.calls[0]![0].row.id).toBe('1');
  const disclosure = contextRequest(view.host.querySelector('.comins-tree-expander')!);
  expect(disclosure.defaultPrevented).toBe(false);
  expect(cell).toHaveBeenCalledTimes(1);
  expect(row).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(nodes)).toBe(original);
  expect(view.errors).toEqual([]);
});

it('notifies only Group leaves and never manufactures a leaf payload for a Group heading', async () => {
  const cell = vi.fn(), row = vi.fn();
  const view = await mountContextTable({
    rowGrouping: { groups: ['all'], getGroupId: group => String(group), getRowGroupId: () => 'all' },
  }, { onContextMenuCell: cell, onContextMenuRow: row });
  const heading = view.host.querySelector('.comins-table__group-row')!;
  contextRequest(heading.querySelector('td')!);
  expect(cell).not.toHaveBeenCalled();
  expect(row).not.toHaveBeenCalled();
  expect(view.api.value!.getSelection().rowIds).toEqual([]);
  const leaf = view.host.querySelectorAll('tr[data-comins-row-data-index]')[1]!;
  contextRequest(leaf.querySelector('td')!);
  expect(cell).toHaveBeenCalledTimes(1);
  expect(cell.mock.calls[0]![0]).toMatchObject({
    row: { id: '1', dataIndex: 1, index: 1 }, value: 'Child',
  });
  expect(view.api.value!.getSelection().rowIds).toEqual(['1']);
  expect(view.errors).toEqual([]);
});

it('blocks disabled Row context notifications and preserves the existing enabled selection', async () => {
  const cell = vi.fn(), row = vi.fn();
  const view = await mountContextTable({ rowProps: { disabled: item => item.id === '1' } }, {
    onContextMenuCell: cell, onContextMenuRow: row,
  });
  view.api.value!.setSelectedRow(0);
  const disabled = view.host.querySelectorAll('tr[data-comins-row-data-index]')[1]!;
  contextRequest(disabled.querySelector('td')!);
  contextRequest(disabled);
  disabled.querySelector('td')!.dispatchEvent(new KeyboardEvent('keydown', {
    key: 'F10', shiftKey: true, bubbles: true, cancelable: true,
  }));
  expect(cell).not.toHaveBeenCalled();
  expect(row).not.toHaveBeenCalled();
  expect(view.api.value!.getSelection().rowIds).toEqual([1]);
  expect(view.errors).toEqual([]);
});

it('blocks a disabled Cell context request without disabling the rest of its Row', async () => {
  const cell = vi.fn(), row = vi.fn();
  const view = await mountContextTable({ columns: [
    { field: 'name', label: 'Name', cell: { props: { disabled: true } } },
    contextColumns[1]!,
  ] }, { onContextMenuCell: cell, onContextMenuRow: row });
  const cells = view.host.querySelectorAll('tbody tr:first-child td');
  const blocked = contextRequest(cells[0]!);
  expect(blocked.defaultPrevented).toBe(true);
  expect(cell).not.toHaveBeenCalled();
  expect(row).not.toHaveBeenCalled();
  expect(view.api.value!.getSelection().rowIds).toEqual([]);
  contextRequest(cells[1]!);
  expect(cell).toHaveBeenCalledTimes(1);
  expect(cell.mock.calls[0]![0]).toMatchObject({ row: { id: 1 }, column: { id: 'score' }, value: 2 });
  expect(view.api.value!.getSelection().rowIds).toEqual([1]);
  expect(view.errors).toEqual([]);
});

it('retains native control ownership and prior prevention while keyboard context uses current sorted coordinates', async () => {
  const cell = vi.fn(), row = vi.fn();
  const view = await mountContextTable({ columns: [
    { field: 'name', label: 'Name', cell: { format: ({ value }) => h('input', { value: String(value) }) } },
    contextColumns[1]!,
  ] }, { onContextMenuCell: cell, onContextMenuRow: row });
  const native = contextRequest(view.host.querySelector('tbody input')!);
  expect(native.defaultPrevented).toBe(false);
  expect(cell).not.toHaveBeenCalled();
  expect(row).not.toHaveBeenCalled();
  view.api.value!.setSortState({ columnId: 'score', direction: 'asc' });
  await nextTick();
  const score = view.host.querySelector('tbody td[data-comins-column-id="score"]')!;
  contextRequest(score, true);
  expect(cell).not.toHaveBeenCalled();
  const keyboard = new KeyboardEvent('keydown', { key: 'ContextMenu', bubbles: true, cancelable: true });
  score.dispatchEvent(keyboard);
  expect(keyboard.defaultPrevented).toBe(true);
  expect(cell).toHaveBeenCalledTimes(1);
  expect(row).not.toHaveBeenCalled();
  expect(cell.mock.calls[0]![0]).toMatchObject({
    row: { id: '1', dataIndex: 1, index: 0 }, column: { id: 'score', index: 1 }, value: 1,
  });
  expect(cell.mock.calls[0]![0].event).toBeInstanceOf(MouseEvent);
  expect(view.errors).toEqual([]);
});
