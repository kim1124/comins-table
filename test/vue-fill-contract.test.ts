// @vitest-environment jsdom
import { createApp, h, nextTick, ref, shallowRef, type App } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CominsTable from '../src/vue/CominsTable.vue';
import FillHandle from '../src/vue/FillHandle.vue';
import type { CominsTableColumn, CominsTableProps, CominsTableRef } from '../src/vue/types';
import type { CominsCellRange } from '../src/model';

type Row = { id: string; x: number; y: number };
const rows: Row[] = [
  { id: 'a', x: 10, y: 1 }, { id: 'b', x: 20, y: 2 },
  { id: 'c', x: 30, y: 3 }, { id: 'd', x: 40, y: 4 },
];
const columns: CominsTableColumn<Row>[] = [
  { field: 'x', label: 'x', sort: true }, { field: 'y', label: 'y', sort: true },
];
const cleanups: Array<() => void> = [];
afterEach(() => { for (const close of cleanups.splice(0)) close(); vi.restoreAllMocks(); });

function mouse(target: EventTarget, type: string, init: MouseEventInit = {}) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}
function pointer(target: EventTarget, type: string, x = 20) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0,
    buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: 20 });
  Object.defineProperties(event, { pointerId: { value: 23 }, pointerType: { value: 'mouse' } });
  target.dispatchEvent(event);
}
function hit(element: Element) {
  const original = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
  Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => element });
  cleanups.push(() => {
    if (original) Object.defineProperty(document, 'elementFromPoint', original);
    else Reflect.deleteProperty(document, 'elementFromPoint');
  });
}
async function mountTable(options: Partial<CominsTableProps<Row>> = {}) {
  const input = shallowRef<CominsTableProps<Row>>({
    data: rows, columns, getRowId: row => row.id,
    fillHandle: true, clipboard: true, clipboardPaste: true, cellSelection: true, ...options,
  });
  const api = ref<CominsTableRef<Row>>();
  const changed = vi.fn(), errors: unknown[] = [];
  const host = document.createElement('div');
  document.body.append(host);
  const app: App = createApp({ render: () => h(CominsTable<Row>, { ...input.value, ref: api, onChangeData: changed }) });
  app.config.errorHandler = error => errors.push(error);
  app.mount(host);
  let closed = false;
  const close = () => { if (!closed) { closed = true; app.unmount(); host.remove(); } };
  cleanups.push(close);
  await nextTick();
  const cell = (index: number, column = 'x') => host.querySelectorAll('tr[data-comins-row-data-index]')[index]!
    .querySelector<HTMLElement>(`td[data-comins-column-id="${column}"]`)!;
  mouse(cell(0), 'click'); mouse(cell(1), 'click', { shiftKey: true });
  await nextTick();
  return { input, api, changed, errors, host, cell, close,
    handle: host.querySelector<HTMLButtonElement>('[data-testid="cell-fill-handle"]')! };
}

describe('Vue Fill pointer preview and commit contracts', () => {
  it('shows the complete four-cell preview without an early write and commits the two-row pattern exactly once', async () => {
    const view = await mountTable();
    expect(view.handle).not.toBeNull();
    hit(view.cell(3));
    pointer(view.handle, 'pointerdown'); pointer(window, 'pointermove', 100);
    await nextTick();
    expect(view.host.querySelectorAll('.comins-cell-fill-preview')).toHaveLength(4);
    expect(view.changed).not.toHaveBeenCalled();
    expect(rows.map(row => row.x)).toEqual([10, 20, 30, 40]);
    pointer(window, 'pointerup', 100);
    await nextTick();
    expect(view.changed).toHaveBeenCalledTimes(1);
    expect((view.changed.mock.calls[0]![0] as Row[]).map(row => row.x)).toEqual([10, 20, 10, 20]);
    expect(view.host.querySelectorAll('.comins-cell-fill-preview')).toHaveLength(0);
    expect(rows.map(row => row.x)).toEqual([10, 20, 30, 40]);
    expect(view.errors).toEqual([]);
  });

  it('already applies an extended pattern only on pointerup even when preview assertions are evaluated separately', async () => {
    const view = await mountTable();
    hit(view.cell(3));
    pointer(view.handle, 'pointerdown'); pointer(window, 'pointermove', 100);
    expect(view.changed).not.toHaveBeenCalled();
    pointer(window, 'pointerup', 100);
    await nextTick();
    expect(view.changed).toHaveBeenCalledTimes(1);
    expect((view.changed.mock.calls[0]![0] as Row[]).map(row => row.x)).toEqual([10, 20, 10, 20]);
    expect(view.errors).toEqual([]);
  });

  it.each(['column order', 'hidden column', 'disabled Fill'] as const)('rejects a stale gesture after %s changes', async change => {
    const view = await mountTable();
    hit(view.cell(3));
    pointer(view.handle, 'pointerdown'); pointer(window, 'pointermove', 100);
    if (change === 'column order') view.api.value!.setColumnLayout({ columns: {}, order: ['y', 'x'] });
    else if (change === 'hidden column') view.api.value!.setColumnLayout({ columns: { y: { hidden: true } }, order: ['x', 'y'] });
    else view.input.value = { ...view.input.value, fillHandle: false };
    await nextTick();
    pointer(window, 'pointerup', 100);
    await nextTick();
    expect(view.changed).not.toHaveBeenCalled();
    expect(view.host.querySelectorAll('.comins-cell-fill-preview')).toHaveLength(0);
    expect(rows.map(row => row.x)).toEqual([10, 20, 30, 40]);
    expect(view.errors).toEqual([]);
  });

  it.each(['Escape', 'pointercancel', 'blur', 'unmount', 'data replacement'] as const)('cleans up %s without committing an active gesture', async termination => {
    const view = await mountTable();
    hit(view.cell(3));
    pointer(view.handle, 'pointerdown'); pointer(window, 'pointermove', 100);
    if (termination === 'Escape') window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    else if (termination === 'pointercancel') pointer(window, 'pointercancel');
    else if (termination === 'blur') window.dispatchEvent(new Event('blur'));
    else if (termination === 'unmount') view.close();
    else view.input.value = { ...view.input.value, data: rows.map(row => ({ ...row })) };
    await nextTick();
    pointer(window, 'pointerup', 100);
    expect(view.changed).not.toHaveBeenCalled();
    expect(view.host.querySelectorAll('.comins-cell-fill-preview')).toHaveLength(0);
    expect(view.errors).toEqual([]);
  });

  it('cancels a pointer gesture when Escape originates from the focused Fill handle', async () => {
    const view = await mountTable();
    view.handle.focus();
    expect(document.activeElement).toBe(view.handle);
    hit(view.cell(3));
    pointer(view.handle, 'pointerdown'); pointer(window, 'pointermove', 100);
    await nextTick();
    expect(view.host.querySelectorAll('.comins-cell-fill-preview')).toHaveLength(4);
    view.handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await nextTick();
    const previewAfterEscape = view.host.querySelectorAll('.comins-cell-fill-preview').length;
    pointer(window, 'pointerup', 100);
    await nextTick();
    expect({
      commits: view.changed.mock.calls.length, previewAfterEscape,
      previewAfterRelease: view.host.querySelectorAll('.comins-cell-fill-preview').length,
    }).toEqual({ commits: 0, previewAfterEscape: 0, previewAfterRelease: 0 });
    expect(view.errors).toEqual([]);
  });
});

async function mountMenu(source: CominsCellRange) {
  const host = document.createElement('div');
  document.body.append(host);
  const direction = vi.fn(() => true);
  const app = createApp({ render: () => h(FillHandle, {
    source, rowIds: ['a', 'b'], columnIds: ['x', 'y'], consumeClick: () => false,
    onBegin: vi.fn(), onFill: vi.fn(() => true), onDirection: direction,
  }) });
  app.mount(host);
  cleanups.push(() => { app.unmount(); host.remove(); });
  await nextTick();
  const trigger = host.querySelector<HTMLButtonElement>('[data-testid="cell-fill-handle"]')!;
  trigger.focus(); mouse(trigger, 'click');
  await nextTick();
  const item = (label: string) => [...host.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')].find(node => node.textContent === label)!;
  return { host, trigger, item, direction };
}
const vertical: CominsCellRange = { anchor: { rowId: 'a', columnId: 'x' }, focus: { rowId: 'b', columnId: 'x' } };
const horizontal: CominsCellRange = { anchor: { rowId: 'a', columnId: 'x' }, focus: { rowId: 'a', columnId: 'y' } };

describe('Vue Fill direction menu accessibility and cleanup', () => {
  it('mounts the real Table menu inside its theme owner but outside the contained virtual viewport', async () => {
    const view = await mountTable({ virtualized: true });
    mouse(view.handle, 'click');
    await nextTick(); await nextTick();
    const menu = view.host.querySelector<HTMLElement>('[role="menu"]')!;
    expect(menu).not.toBeNull();
    expect(view.host.querySelector('.comins-table__body-viewport[data-virtualized="true"]')).not.toBeNull();
    expect(menu.parentElement).toBe(view.host.querySelector('.comins-table'));
    expect(menu.closest('.comins-table__body-viewport')).toBeNull();
    expect(document.activeElement?.textContent).toBe('Fill down');
    // A captured document outside listener must still recognize teleported
    // menu content as owned before its native action handler executes.
    mouse(menu.querySelector('button')!, 'pointerdown');
    expect(view.host.querySelector('[role="menu"]')).toBe(menu);
    mouse(menu.querySelector('button')!, 'click');
    await nextTick();
    expect(view.changed).toHaveBeenCalledTimes(1);
    expect(view.host.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(view.handle);
    view.close();
    expect(document.querySelector('[role="menu"]')).toBeNull();
  });

  it('focuses the first enabled direction and disables right for a single-column range', async () => {
    const view = await mountMenu(vertical);
    expect(view.item('Fill down').disabled).toBe(false);
    expect(view.item('Fill right').disabled).toBe(true);
    expect(document.activeElement).toBe(view.item('Fill down'));
  });

  it('skips disabled down and focuses right for a single-row range', async () => {
    const view = await mountMenu(horizontal);
    expect(view.item('Fill down').disabled).toBe(true);
    expect(view.item('Fill right').disabled).toBe(false);
    expect(document.activeElement).toBe(view.item('Fill right'));
  });

  it.each(['Escape', 'selection'] as const)('restores trigger focus after %s closes the menu', async reason => {
    const view = await mountMenu(vertical);
    view.item('Fill down').focus();
    if (reason === 'Escape') view.item('Fill down').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    else mouse(view.item('Fill down'), 'click');
    await nextTick();
    expect(view.host.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(view.trigger);
    expect(view.direction).toHaveBeenCalledTimes(reason === 'selection' ? 1 : 0);
    if (reason === 'selection') expect(view.direction).toHaveBeenCalledWith('down');
  });

  it.each(['scroll', 'blur'] as const)('dismisses on %s without moving focus back or applying a direction', async reason => {
    const view = await mountMenu(vertical);
    const outside = document.createElement('button');
    document.body.append(outside);
    cleanups.push(() => outside.remove());
    outside.focus();
    window.dispatchEvent(new Event(reason));
    await nextTick();
    expect(view.host.querySelector('[role="menu"]')).toBeNull();
    expect(view.direction).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(outside);
  });
});
