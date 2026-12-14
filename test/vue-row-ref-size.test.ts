// @vitest-environment jsdom
import { createApp, h, nextTick, ref, shallowRef, type App } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CominsTable from '../src/vue/CominsTable.vue';
import type { CominsTableColumn, CominsTableProps, CominsTableRef } from '../src/vue/types';

type Row = { id: string; name: string; age: number; role: string };
const rows: Row[] = [
  { id: 'a', name: 'Alpha', age: 30, role: 'Owner' },
  { id: 'b', name: 'Beta', age: 10, role: 'Viewer' },
  { id: 'c', name: 'Gamma', age: 20, role: 'Owner' },
];
const columns: CominsTableColumn<Row>[] = [
  { field: 'name', label: 'Name', width: 160, sort: true },
  { field: 'age', label: 'Age', width: 100, sort: true },
  { field: 'role', label: 'Role', width: 140, sort: true },
];
const base: CominsTableProps<Row> = { data: rows, columns, getRowId: row => row.id };
const cleanups: Array<() => void> = [];
async function mount(props: CominsTableProps<Row> = base, listeners: Record<string, unknown> = {}) {
  const input = shallowRef(props), callbacks = shallowRef(listeners), api = ref<CominsTableRef<Row>>();
  const errors: unknown[] = [], host = document.createElement('div');
  document.body.append(host);
  const app: App = createApp({ render: () => h(CominsTable<Row>, { ...input.value, ...callbacks.value, ref: api }) });
  app.config.errorHandler = error => errors.push(error);
  app.mount(host); await nextTick();
  const close = () => { app.unmount(); host.remove(); };
  cleanups.push(close);
  return { input, callbacks, api, errors, host, close };
}
function mouse(target: EventTarget, type: string, options: MouseEventInit = {}) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, ...options });
  target.dispatchEvent(event); return event;
}
function pointer(target: EventTarget, type: string, x = 0) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0,
    buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: 10 });
  Object.defineProperties(event, { pointerId: { value: 7 }, pointerType: { value: 'mouse' } });
  target.dispatchEvent(event); return event;
}
function row(host: HTMLElement, sourceIndex: number) {
  return host.querySelector<HTMLElement>(`tbody tr[data-comins-row-data-index="${sourceIndex}"]`)!;
}
function hitTarget(element: Element | null) {
  const previous = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
  Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => element });
  cleanups.push(() => {
    if (previous) Object.defineProperty(document, 'elementFromPoint', previous);
    else Reflect.deleteProperty(document, 'elementFromPoint');
  });
}
afterEach(() => { for (const close of cleanups.splice(0)) close(); vi.restoreAllMocks(); });

describe('Vue Row, Ref and Size public contracts before Playground wiring', () => {
  it('keeps draggable:false selectable while disabled rows exclude selection, events and keyboard focus', async () => {
    const clicked = vi.fn(), context = vi.fn();
    const view = await mount({ ...base, rowProps: { draggable: item => item.id !== 'b', disabled: item => item.id === 'c' } },
      { onClickRow: clicked, onContextMenuRow: context });
    const enabled = row(view.host, 1), disabled = row(view.host, 2);
    expect(enabled.querySelector('[aria-label="Move row"]')).toBeNull();
    mouse(enabled, 'click'); await nextTick();
    expect(view.api.value!.getSelection().rowIds).toEqual(['b']);
    expect(clicked).toHaveBeenCalledTimes(1);
    expect(enabled.tabIndex).toBe(0);
    expect(disabled.getAttribute('aria-disabled')).toBe('true');
    expect(disabled.tabIndex).toBe(-1);
    for (const cell of disabled.querySelectorAll<HTMLElement>('td')) expect(cell.tabIndex).toBe(-1);
    mouse(disabled, 'click'); mouse(disabled, 'contextmenu');
    disabled.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter' }));
    await nextTick();
    expect(clicked).toHaveBeenCalledTimes(1); expect(context).not.toHaveBeenCalled();
    expect(view.api.value!.getSelection().rowIds).toEqual(['b']);
    view.api.value!.setSelectedRows([0, 2]); expect(view.api.value!.getSelection().rowIds).toEqual(['a']);
    expect(view.errors).toEqual([]);
  });

  it('updates disabled guards when rowProps is replaced without replacing the source data', async () => {
    const view = await mount(base);
    view.input.value = { ...base, rowProps: { disabled: item => item.id === 'a' } }; await nextTick();
    view.api.value!.setSelectedRow(0);
    expect(view.api.value!.getSelection().rowIds).toEqual([]);
    view.input.value = { ...base, rowProps: { disabled: false } }; await nextTick();
    view.api.value!.setSelectedRow(0); expect(view.api.value!.getSelection().rowIds).toEqual(['a']);
    expect(view.errors).toEqual([]);
  });

  it('renders row classes/styles with sorted visible callback indexes and retains source coordinates in event payloads', async () => {
    const indexes = vi.fn((_item: Row, index: number) => `visible-${index}`), clicked = vi.fn();
    const view = await mount({ ...base, rowProps: { class: indexes, style: item => ({ background: item.role === 'Owner' ? '#2f0f5f' : 'white' }) } }, { onClickRow: clicked });
    view.api.value!.setSortState({ columnId: 'age', direction: 'asc' }); await nextTick();
    const first = row(view.host, 1);
    expect(first.classList.contains('visible-0')).toBe(true);
    expect(row(view.host, 0).style.background).toBe('rgb(47, 15, 95)');
    mouse(first, 'click');
    expect(clicked).toHaveBeenCalledWith(expect.objectContaining({ index: 0, row: expect.objectContaining({ id: 'b', index: 0, dataIndex: 1, data: rows[1] }) }));
    expect(view.errors).toEqual([]);
  });

  it('emits native double-click and keydown once with current row coordinates and honors key cancellation', async () => {
    const double = vi.fn(), keydown = vi.fn((payload: { event: KeyboardEvent }) => payload.event.preventDefault());
    const view = await mount(base, { onDoubleClickRow: double, onKeyDownRow: keydown });
    expect(view.errors).toEqual([]);
    const first = row(view.host, 0), event = mouse(first, 'dblclick');
    expect(double).toHaveBeenCalledTimes(1); expect(double.mock.calls[0]![0].event).toBe(event);
    const key = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    first.dispatchEvent(key); await nextTick();
    expect(keydown).toHaveBeenCalledTimes(1); expect(keydown.mock.calls[0]![0].event).toBe(key);
    expect(view.api.value!.getSelection().rowIds).toEqual([]);
    view.callbacks.value = { onDoubleClickRow: double, onKeyDownRow: vi.fn() }; await nextTick();
    first.querySelector('td')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    expect(view.callbacks.value.onKeyDownRow).toHaveBeenCalledTimes(1);
    expect(view.api.value!.getSelection().rowIds).toEqual(['a']);
  });

  it('keeps selection and multi-sort refs on latest visible state and restores a detached layout snapshot', async () => {
    const changed = vi.fn(), layoutChanged = vi.fn();
    const view = await mount({ ...base, multiSort: true }, { onChangeData: changed, onChangeColumnLayout: layoutChanged });
    const api = view.api.value!, saved = api.getColumnLayout();
    api.setSelectedRow(1); expect(api.getSelectedRows()).toEqual([rows[1]]);
    api.setSelectedRows([0, 2]); expect(api.getSelectedRows()).toEqual([rows[0], rows[2]]);
    api.setSortModel([{ columnId: 'role', direction: 'asc' }, { columnId: 'age', direction: 'desc' }]);
    expect(api.getSortModel()).toHaveLength(2);
    api.setSelectedRow(0); expect(api.getSelection().rowIds).toEqual(['a']);
    api.clearSort();
    api.setColumnLayout({ order: ['role', 'name', 'age'], columns: { name: { width: 180 }, age: { width: 110 }, role: { width: 150 } } });
    await nextTick();
    expect([...view.host.querySelectorAll('thead th[data-comins-column-id]')].map(node => node.getAttribute('data-comins-column-id'))).toEqual(['role', 'name', 'age']);
    expect(saved.order).toEqual(['name', 'age', 'role']);
    api.setColumnLayout(saved); await nextTick(); expect(api.getColumnLayout()).toEqual(saved);
    api.setMoveTargetRow(2, 0); await nextTick();
    expect(changed).toHaveBeenCalledTimes(1);
    expect(changed.mock.calls[0]![0].map((item: Row) => item.id)).toEqual(['b', 'c', 'a']);
    expect(rows.map(item => item.id)).toEqual(['a', 'b', 'c']);
    expect(layoutChanged).toHaveBeenCalledTimes(2); expect(view.errors).toEqual([]);
  });

  it('keeps cell double-click ownership and native key cancellation distinct from row notifications', async () => {
    const cellDouble = vi.fn(), rowDouble = vi.fn(), cellKey = vi.fn((payload: { event: KeyboardEvent }) => payload.event.preventDefault());
    const rowKey = vi.fn();
    const view = await mount(base, { onDoubleClickCell: cellDouble, onDoubleClickRow: rowDouble, onKeyDownCell: cellKey, onKeyDownRow: rowKey });
    expect(view.errors).toEqual([]);
    const cell = row(view.host, 0).querySelector('td')!;
    const event = mouse(cell, 'dblclick');
    expect(cellDouble).toHaveBeenCalledTimes(1); expect(rowDouble).not.toHaveBeenCalled();
    expect(cellDouble.mock.calls[0]![0]).toMatchObject({ event, value: 'Alpha', column: { id: 'name', index: 0 }, row: { id: 'a', index: 0, dataIndex: 0 } });
    const key = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    cell.dispatchEvent(key); await nextTick();
    expect(cellKey).toHaveBeenCalledTimes(1); expect(rowKey).toHaveBeenCalledTimes(1);
    expect(cellKey.mock.calls[0]![0].event).toBe(key);
    expect(view.api.value!.getSelection().rowIds).toEqual([]);
  });

  it('preserves explicit fixed and parent-fill root styles without forcing a body pixel height', async () => {
    const view = await mount({ ...base, style: { height: '300px' } });
    const root = view.host.querySelector<HTMLElement>('.comins-table')!, body = view.host.querySelector<HTMLElement>('.comins-table__body-viewport')!;
    expect(root.style.height).toBe('300px'); expect(body.style.height).toBe('');
    view.input.value = { ...base, style: { height: '100%' } }; await nextTick();
    expect(root.style.height).toBe('100%'); expect(body.style.height).toBe('');
    expect(view.errors).toEqual([]); // Actual 300/500px geometry belongs to the later browser fixture.
  });

  it('moves sorted visible rows in displayed order and clears sorting through the public Ref API', async () => {
    const changed = vi.fn();
    const view = await mount(base, { onChangeData: changed });
    view.api.value!.setSortState({ columnId: 'age', direction: 'asc' });
    view.api.value!.setMoveTargetRow(2, 0); await nextTick();
    expect(changed).toHaveBeenCalledTimes(1);
    expect(changed.mock.calls[0]![0].map((item: Row) => item.id)).toEqual(['c', 'a', 'b']);
    expect(view.api.value!.getSortModel()).toEqual([]); expect(view.api.value!.getSortState()).toBeNull();
    expect(rows.map(item => item.id)).toEqual(['a', 'b', 'c']); expect(view.errors).toEqual([]);
  });

  it.each([false, true])('uses page-local visible indexes for a paginated move (sorted=%s)', async sorted => {
    const pagedRows: Row[] = ['a', 'b', 'c', 'd', 'e', 'f'].map((id, index) => ({
      id, name: id.toUpperCase(), age: (6 - index) * 10, role: 'Owner',
    }));
    const changed = vi.fn();
    const view = await mount({ ...base, data: pagedRows, pagination: { pageIndex: 1, pageSize: 2 } }, { onChangeData: changed });
    if (sorted) view.api.value!.setSortState({ columnId: 'age', direction: 'asc' });
    await nextTick();
    const displayed = () => [...view.host.querySelectorAll('tbody tr[data-comins-row-data-index] td:first-child')].map(cell => cell.textContent);
    expect(displayed()).toEqual(sorted ? ['D', 'C'] : ['C', 'D']);
    view.api.value!.setMoveTargetRow(1, 0); await nextTick();
    expect(changed).toHaveBeenCalledTimes(1);
    expect(changed.mock.calls[0]![0].map((item: Row) => item.id))
      .toEqual(sorted ? ['f', 'e', 'c', 'd', 'b', 'a'] : ['a', 'b', 'd', 'c', 'e', 'f']);
    expect(displayed()).toEqual(sorted ? ['C', 'D'] : ['D', 'C']);
    expect(view.api.value!.getSortModel()).toEqual([]); expect(view.api.value!.getSortState()).toBeNull();
    expect(pagedRows.map(item => item.id)).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    expect(view.errors).toEqual([]);
  });

  it('reports real row drag targets and one completed move while keeping input data immutable', async () => {
    const before = vi.fn(), drag = vi.fn(), after = vi.fn(), changed = vi.fn();
    const view = await mount({ ...base, rowProps: { draggable: true }, onBeforeRowDrag: before }, { onRowDrag: drag, onAfterDragRow: after, onChangeData: changed });
    expect(view.errors).toEqual([]);
    hitTarget(row(view.host, 2).querySelector('td'));
    const down = pointer(row(view.host, 0).querySelector('[aria-label="Move row"]')!, 'pointerdown');
    pointer(window, 'pointermove', 40); pointer(window, 'pointerup', 40); await nextTick();
    expect(before).toHaveBeenCalledTimes(1); expect(before.mock.calls[0]![0].event).toBe(down);
    expect(drag).toHaveBeenCalledWith(expect.objectContaining({ row: expect.objectContaining({ id: 'a' }), target: expect.objectContaining({ rowId: 'c', dataIndex: 2, valid: true }) }));
    expect(after).toHaveBeenCalledTimes(1); expect(after).toHaveBeenCalledWith(expect.objectContaining({ result: 'moved', reason: 'drop' }));
    expect(changed.mock.calls[0]![0].map((item: Row) => item.id)).toEqual(['b', 'c', 'a']);
    pointer(window, 'pointerup', 40); expect(after).toHaveBeenCalledTimes(1);
    expect(rows.map(item => item.id)).toEqual(['a', 'b', 'c']);
  });

  it.each(['escape', 'blur', 'pointer-cancel'] as const)('cancels a real drag on %s and releases listeners', async reason => {
    const after = vi.fn(), changed = vi.fn();
    const view = await mount({ ...base, rowProps: { draggable: true } }, { onAfterDragRow: after, onChangeData: changed });
    expect(view.errors).toEqual([]);
    hitTarget(row(view.host, 2).querySelector('td'));
    pointer(row(view.host, 0).querySelector('[aria-label="Move row"]')!, 'pointerdown'); pointer(window, 'pointermove', 40);
    if (reason === 'escape') window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    else if (reason === 'blur') window.dispatchEvent(new Event('blur'));
    else pointer(window, 'pointercancel', 40);
    expect(after).toHaveBeenCalledTimes(1); expect(after).toHaveBeenCalledWith(expect.objectContaining({ result: 'cancelled', reason }));
    pointer(window, 'pointerup', 40); expect(after).toHaveBeenCalledTimes(1); expect(changed).not.toHaveBeenCalled();
  });

  it('rejects an invalid drop instead of fabricating a completed move', async () => {
    const after = vi.fn(), changed = vi.fn();
    const view = await mount({ ...base, rowProps: { draggable: true } }, { onAfterDragRow: after, onChangeData: changed });
    expect(view.errors).toEqual([]); hitTarget(document.body);
    pointer(row(view.host, 0).querySelector('[aria-label="Move row"]')!, 'pointerdown');
    pointer(window, 'pointermove', 40); pointer(window, 'pointerup', 40);
    expect(after).toHaveBeenCalledWith(expect.objectContaining({ result: 'rejected', reason: 'invalid-target' }));
    expect(changed).not.toHaveBeenCalled();
  });

  it('honors before-drag veto and native default prevention before beginning a gesture', async () => {
    const before = vi.fn(() => false), after = vi.fn(), changed = vi.fn();
    const view = await mount({ ...base, rowProps: { draggable: true }, onBeforeRowDrag: before },
      { onAfterDragRow: after, onChangeData: changed });
    expect(view.errors).toEqual([]);
    pointer(row(view.host, 0).querySelector('[aria-label="Move row"]')!, 'pointerdown');
    pointer(window, 'pointermove', 40); pointer(window, 'pointerup', 40);
    expect(before).toHaveBeenCalledTimes(1); expect(after).not.toHaveBeenCalled();
    view.callbacks.value = { onAfterDragRow: after, onChangeData: changed,
      onPointerdownCapture: (event: PointerEvent) => event.preventDefault() }; await nextTick();
    pointer(row(view.host, 0).querySelector('[aria-label="Move row"]')!, 'pointerdown');
    expect(before).toHaveBeenCalledTimes(1); expect(after).not.toHaveBeenCalled(); expect(changed).not.toHaveBeenCalled();
  });

  it.each(['veto', 'duplicate'] as const)('does not report a moved lifecycle for a cross-table %s rejection', async rejection => {
    const { createCominsTableTransferCoordinator } = await import('../src/vue/transfer-coordinator');
    const transferred = vi.fn(), after = vi.fn(), coordinator = createCominsTableTransferCoordinator<Row>({ onTransfer: transferred });
    const source = await mount({ ...base, rowProps: { draggable: true },
      tableTransfer: { coordinator, scope: 'row-lifecycle', tableId: 'source' } }, { onAfterDragRow: after });
    const targetRows = [{ ...rows[0]!, id: rejection === 'duplicate' ? 'a' : 'd' }];
    const destination = await mount({ ...base, data: targetRows,
      tableTransfer: { coordinator, scope: 'row-lifecycle', tableId: 'destination', canTransfer: () => rejection !== 'veto' } });
    expect(source.errors).toEqual([]); expect(destination.errors).toEqual([]);
    hitTarget(row(destination.host, 0).querySelector('td'));
    pointer(row(source.host, 0).querySelector('[aria-label="Move row"]')!, 'pointerdown');
    pointer(window, 'pointermove', 40); pointer(window, 'pointerup', 40);
    expect(transferred).not.toHaveBeenCalled(); expect(after).toHaveBeenCalledTimes(1);
    expect(after).toHaveBeenCalledWith(expect.objectContaining({ result: 'rejected',
      reason: rejection === 'duplicate' ? 'duplicate-id' : 'invalid-target',
      target: expect.objectContaining({ tableId: 'destination', valid: false }) }));
    expect(rows.map(item => item.id)).toEqual(['a', 'b', 'c']); expect(targetRows).toHaveLength(1);
  });
});
