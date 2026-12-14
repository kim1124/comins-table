// @vitest-environment jsdom
import { createApp, h, nextTick, type App } from 'vue';
import { afterEach, expect, it, vi } from 'vitest';
import CominsTable from '../src/vue/CominsTable.vue';
import type { CominsTableColumn } from '../src/vue/types';

type Row = { id: string; name: string };
const data: Row[] = [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }];
const columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name' }];
const cleanups: Array<() => void> = [];
function pointer(target: EventTarget, type: string, y: number) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: 30, clientY: y });
  Object.defineProperties(event, { pointerId: { value: 29 }, pointerType: { value: 'mouse' } }); target.dispatchEvent(event); return event;
}
afterEach(() => { cleanups.splice(0).forEach(close => close()); vi.restoreAllMocks(); });

it.each(['tree', 'row'] as const)('cancels a %s pointer gesture when Escape originates from the actual focused native handle', async mode => {
  const after = vi.fn(), changed = vi.fn(), host = document.createElement('div'); document.body.append(host);
  const app: App = createApp({ render: () => h(CominsTable<Row>, { data: mode === 'tree' ? [] : data, columns, getRowId: row => row.id,
    ...(mode === 'tree' ? { tree: { nodes: data.map(item => ({ item })), rowDrag: {} }, onChangeTreeData: changed } : { rowProps: { draggable: true }, onChangeData: changed }), onAfterDragRow: after }) });
  app.mount(host); cleanups.push(() => { app.unmount(); host.remove(); }); await nextTick();
  const handle = host.querySelector<HTMLButtonElement>('.comins-row-drag-handle')!, target = host.querySelector<HTMLElement>('tr[data-comins-row-data-index="1"]')!;
  expect(handle).not.toBeNull(); handle.focus(); expect(document.activeElement).toBe(handle);
  const previous = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
  Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => target });
  cleanups.push(() => { if (previous) Object.defineProperty(document, 'elementFromPoint', previous); else Reflect.deleteProperty(document, 'elementFromPoint'); });
  vi.spyOn(target, 'getBoundingClientRect').mockReturnValue({ top: 0, bottom: 40, left: 0, right: 300, x: 0, y: 0, width: 300, height: 40, toJSON: () => ({}) });
  pointer(handle, 'pointerdown', 10); pointer(window, 'pointermove', 38); await nextTick();
  expect(target.getAttribute('data-row-drop-target')).toBe('true');
  const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }); handle.dispatchEvent(escape); await nextTick();
  expect(escape.defaultPrevented).toBe(true); expect(after).toHaveBeenCalledTimes(1);
  expect(after).toHaveBeenLastCalledWith(expect.objectContaining({ result: 'cancelled', reason: 'escape' }));
  pointer(window, 'pointerup', 38); await nextTick();
  expect(changed).not.toHaveBeenCalled(); expect(after).toHaveBeenCalledTimes(1);
  expect(host.querySelector('[data-row-dragging="true"], [data-row-drop-target="true"]')).toBeNull();
  expect(document.activeElement).toBe(handle);
});

it.each(['empty-group', 'data-row'] as const)('moves a grouped leaf to %s using projected coordinates', async destination => {
  type GroupRow = Row & { groupId: string };
  const rows: GroupRow[] = [{ id: 'a', name: 'Alpha', groupId: 'first' }, { id: 'b', name: 'Beta', groupId: 'last' }];
  const changed = vi.fn(), after = vi.fn(), host = document.createElement('div'); document.body.append(host);
  const app = createApp({ render: () => h(CominsTable<GroupRow>, {
    data: rows, columns, getRowId: row => row.id, rowProps: { draggable: true },
    rowGrouping: { groups: [{ id: 'first' }, { id: 'empty' }, { id: 'last' }],
      getGroupId: group => (group as { id: string }).id, getRowGroupId: row => row.groupId,
      setRowGroupId: ({ row, toGroupId }) => ({ ...row, groupId: String(toGroupId) }) },
    onChangeData: changed, onAfterDragRow: after,
  }) });
  app.mount(host); cleanups.push(() => { app.unmount(); host.remove(); }); await nextTick();
  const handle = host.querySelector<HTMLButtonElement>('tr[data-comins-row-data-index="0"] .comins-row-drag-handle')!;
  const target = host.querySelector<HTMLElement>(destination === 'empty-group' ? 'tr[data-comins-group-index="1"]' : 'tr[data-comins-row-data-index="1"]')!;
  const previous = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
  Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => target });
  cleanups.push(() => { if (previous) Object.defineProperty(document, 'elementFromPoint', previous); else Reflect.deleteProperty(document, 'elementFromPoint'); });
  pointer(handle, 'pointerdown', 10); pointer(window, 'pointermove', 38); await nextTick();
  pointer(window, 'pointerup', 38); await nextTick();
  expect(changed).toHaveBeenCalledTimes(1);
  expect(changed.mock.calls[0]![0].find((row: GroupRow) => row.id === 'a').groupId).toBe(destination === 'empty-group' ? 'empty' : 'last');
  expect(rows[0]!.groupId).toBe('first');
  expect(after).toHaveBeenCalledWith(expect.objectContaining({ result: 'moved', reason: 'drop' }));
});
