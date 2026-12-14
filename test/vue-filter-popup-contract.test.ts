// @vitest-environment jsdom
import { createApp, h, nextTick, ref, shallowRef } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CominsTable, type CominsTableColumn, type CominsTableProps, type CominsTableRef } from '../src/vue';
import FilterControl from '../src/vue/FilterControl.vue';
import { validateVueTableInput } from '../src/vue/model';

type Row = { id: string; name: string; amount: number };
const data: Row[] = [{ id: 'a', name: 'Alpha', amount: 30 }, { id: 'b', name: 'Beta', amount: 10 }];
const columns: CominsTableColumn<Row>[] = [
  { field: 'name', label: 'Name', sort: true, filter: { kind: 'text' }, pinned: 'left', width: 140 },
  { field: 'amount', label: 'Amount', sort: true, filter: { kind: 'number' }, width: 140 },
];
const getRowId = (row: Row) => row.id;
const cleanups: Array<() => void> = [];
afterEach(() => { cleanups.splice(0).reverse().forEach(close => close()); vi.restoreAllMocks(); });
const click = (node: Element) => node.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
const dialog = (id = 'name') => document.querySelector<HTMLElement>(`[role="dialog"][aria-label="Filter ${id}"]`);
function button(root: ParentNode, label: string) { return [...root.querySelectorAll('button')].find(node => node.textContent === label)!; }
function trigger(root: ParentNode, id = 'name') { return root.querySelector<HTMLButtonElement>(`button[aria-label="Filter ${id}"]`)!; }
// JS consumers must reach the runtime guard independently of the public type RED.
function input(filtering: unknown): CominsTableProps<Row> {
  return { data, columns, getRowId, columnFiltering: filtering } as unknown as CominsTableProps<Row>;
}
async function mount(filtering: unknown) {
  const props = shallowRef(input(filtering)), api = ref<CominsTableRef<Row>>(), errors: unknown[] = [];
  const host = document.createElement('div'); document.body.append(host);
  const sort = vi.fn(), app = createApp({ render: () => h(CominsTable<Row>, { ...props.value, ref: api, onChangeSort: sort }) });
  app.config.errorHandler = error => errors.push(error); app.mount(host); await nextTick(); await nextTick();
  let mounted = true;
  const close = () => { if (mounted) { mounted = false; app.unmount(); host.remove(); } };
  cleanups.push(close);
  return { host, props, api, errors, sort, close,
    update: async (filtering: unknown) => { props.value = { ...props.value, columnFiltering: input(filtering).columnFiltering } as CominsTableProps<Row>; await nextTick(); await nextTick(); },
  };
}

describe('Vue controlled Filter popup state and lifecycle (G07)', () => {
  it('treats null as controlled closed, requests opening once, and waits for the parent echo', async () => {
    const changed = vi.fn(), model = vi.fn();
    const view = await mount({ model: [], onChangeModel: model, openColumnId: null, onChangeOpenColumnId: changed });
    expect(view.errors).toEqual([]); expect(dialog()).toBeNull();
    click(trigger(view.host)); await nextTick();
    expect(changed.mock.calls).toEqual([['name']]); expect(dialog()).toBeNull(); expect(trigger(view.host).getAttribute('aria-expanded')).toBe('false');
    await view.update({ model: [], onChangeModel: model, openColumnId: 'name', onChangeOpenColumnId: changed });
    expect(dialog()).not.toBeNull(); expect(changed).toHaveBeenCalledTimes(1); expect(view.sort).not.toHaveBeenCalled();
    click(button(dialog()!, 'Cancel')); await nextTick();
    expect(changed.mock.calls).toEqual([['name'], [null]]); expect(dialog()).not.toBeNull();
    await view.update({ model: [], onChangeModel: model, openColumnId: null, onChangeOpenColumnId: changed });
    expect(dialog()).toBeNull(); expect(changed).toHaveBeenCalledTimes(2); expect(model).not.toHaveBeenCalled();
  });

  it('accepts parent-driven open/switch/close without notifying state changes back', async () => {
    const changed = vi.fn(), model = vi.fn();
    const view = await mount({ model: [], onChangeModel: model, openColumnId: 'name', onChangeOpenColumnId: changed });
    expect(view.errors).toEqual([]); expect(dialog()).not.toBeNull();
    await view.update({ model: [], onChangeModel: model, openColumnId: 'amount', onChangeOpenColumnId: changed });
    expect(dialog()).toBeNull(); expect(dialog('amount')).not.toBeNull();
    await view.update({ model: [], onChangeModel: model, openColumnId: null, onChangeOpenColumnId: changed });
    expect(dialog('amount')).toBeNull(); expect(changed).not.toHaveBeenCalled();
  });

  it('preserves uncontrolled opening and uses only the latest optional notification callback', async () => {
    const first = vi.fn(), latest = vi.fn(), model = vi.fn();
    const view = await mount({ model: [], onChangeModel: model, onChangeOpenColumnId: first });
    expect(view.errors).toEqual([]); click(trigger(view.host)); await nextTick();
    expect(dialog()).not.toBeNull(); expect(first.mock.calls).toEqual([['name']]);
    await view.update({ model: [], onChangeModel: model, onChangeOpenColumnId: latest });
    click(button(dialog()!, 'Cancel')); await nextTick();
    expect(dialog()).toBeNull(); expect(first).toHaveBeenCalledTimes(1); expect(latest.mock.calls).toEqual([[null]]);
    await view.update({ model: [], onChangeModel: model }); click(trigger(view.host)); await nextTick();
    expect(dialog()).not.toBeNull(); expect(view.sort).not.toHaveBeenCalled();
  });

  it('emits one Escape request from popup or window, restores the trigger and preserves unacknowledged open', async () => {
    const changed = vi.fn();
    const view = await mount({ model: [], onChangeModel: vi.fn(), openColumnId: 'name', onChangeOpenColumnId: changed });
    expect(view.errors).toEqual([]);
    const field = dialog()!.querySelector<HTMLInputElement>('input')!; field.focus();
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await nextTick();
    expect(changed.mock.calls).toEqual([[null]]); expect(document.activeElement).toBe(trigger(view.host)); expect(dialog()).not.toBeNull();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await nextTick();
    expect(changed.mock.calls).toEqual([[null], [null]]);
  });

  it('keeps popup pointer input inside the owner boundary, and outside requests use the latest callback', async () => {
    const first = vi.fn(), latest = vi.fn();
    const view = await mount({ model: [], onChangeModel: vi.fn(), openColumnId: 'name', onChangeOpenColumnId: first });
    expect(view.errors).toEqual([]);
    dialog()!.dispatchEvent(new Event('pointerdown', { bubbles: true })); trigger(view.host).dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(first).not.toHaveBeenCalled();
    await view.update({ model: [], onChangeModel: vi.fn(), openColumnId: 'name', onChangeOpenColumnId: latest });
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })); await nextTick();
    expect(first).not.toHaveBeenCalled(); expect(latest.mock.calls).toEqual([[null]]); expect(dialog()).not.toBeNull();
  });

  it('commits Apply through the latest application callback without closing controlled state locally', async () => {
    const first = vi.fn(), latest = vi.fn(), changed = vi.fn();
    const view = await mount({ model: [], onChangeModel: first, openColumnId: 'amount', onChangeOpenColumnId: changed });
    expect(view.errors).toEqual([]);
    await view.update({ model: [], onChangeModel: latest, openColumnId: 'amount', onChangeOpenColumnId: changed });
    const value = dialog('amount')!.querySelector<HTMLInputElement>('input')!;
    value.value = '20'; value.dispatchEvent(new Event('input', { bubbles: true })); await nextTick();
    click(button(dialog('amount')!, 'Apply')); await nextTick();
    expect(first).not.toHaveBeenCalled(); expect(latest.mock.calls).toEqual([[[{ columnId: 'amount', operator: 'equals', value: 20 }]]]);
    expect(changed.mock.calls).toEqual([[null]]); expect(dialog('amount')).not.toBeNull();
    expect(view.host.querySelectorAll('tbody tr[data-comins-row-data-index]')).toHaveLength(2);
    expect(data.map(row => row.amount)).toEqual([30, 10]);
  });

  it('resynchronizes an open draft on external rule or filter-kind replacement without open notifications', async () => {
    const changed = vi.fn(), model = vi.fn();
    const view = await mount({ model: [], onChangeModel: model, openColumnId: 'name', onChangeOpenColumnId: changed });
    expect(view.errors).toEqual([]);
    await view.update({ model: [{ columnId: 'name', operator: 'equals', value: 'Beta' }], onChangeModel: model, openColumnId: 'name', onChangeOpenColumnId: changed });
    expect(dialog()!.querySelector<HTMLSelectElement>('select')!.value).toBe('equals');
    expect(dialog()!.querySelector<HTMLInputElement>('input')!.value).toBe('Beta');
    view.props.value = { ...view.props.value, columns: columns.map(column => column.field === 'name' ? { ...column, filter: { kind: 'boolean' } } : column) };
    await nextTick(); await nextTick();
    expect(dialog()).not.toBeNull(); expect(dialog()!.querySelector<HTMLInputElement>('input')).toBeNull();
    expect(dialog()!.querySelector<HTMLSelectElement>('[aria-label="Filter value"]')!.value).toBe('true');
    expect(changed).not.toHaveBeenCalled();
  });

  it.each(['hide', 'delete'] as const)('unmounts a controlled popup on column %s without rewriting the parent ID', async mode => {
    const changed = vi.fn(), view = await mount({ model: [], onChangeModel: vi.fn(), openColumnId: 'name', onChangeOpenColumnId: changed });
    expect(view.errors).toEqual([]); expect(dialog()).not.toBeNull();
    if (mode === 'hide') view.api.value!.setColumnLayout({ columns: { name: { hidden: true } } });
    else view.props.value = { ...view.props.value, columns: columns.filter(column => column.field !== 'name') };
    await nextTick(); await nextTick(); expect(dialog()).toBeNull(); expect(changed).not.toHaveBeenCalled();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(changed).not.toHaveBeenCalled();
  });

  it('cleans up listeners after owner unmount without a synthetic close callback', async () => {
    const changed = vi.fn(), view = await mount({ model: [], onChangeModel: vi.fn(), openColumnId: 'name', onChangeOpenColumnId: changed });
    expect(view.errors).toEqual([]); expect(dialog()).not.toBeNull(); view.close(); await nextTick();
    expect(dialog()).toBeNull();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    expect(changed).not.toHaveBeenCalled();
  });

  it('releases controlled state into the last effective open ID without reviving stale local state', async () => {
    const changed = vi.fn(), model = vi.fn();
    const view = await mount({ model: [], onChangeModel: model, onChangeOpenColumnId: changed });
    click(trigger(view.host)); await nextTick(); expect(dialog()).not.toBeNull(); changed.mockClear();
    await view.update({ model: [], onChangeModel: model, openColumnId: null, onChangeOpenColumnId: changed });
    await view.update({ model: [], onChangeModel: model, onChangeOpenColumnId: changed });
    expect(dialog()).toBeNull(); expect(changed).not.toHaveBeenCalled();
    await view.update({ model: [], onChangeModel: model, openColumnId: 'amount', onChangeOpenColumnId: changed });
    await view.update({ model: [], onChangeModel: model, openColumnId: undefined, onChangeOpenColumnId: changed });
    expect(dialog('amount')).not.toBeNull(); expect(changed).not.toHaveBeenCalled();
    click(button(dialog('amount')!, 'Cancel')); await nextTick(); expect(dialog('amount')).toBeNull();
    expect(changed.mock.calls).toEqual([[null]]);
  });

  it('routes a window Escape only to the focused owner when two tables use the same column ID', async () => {
    const first = vi.fn(), second = vi.fn();
    const a = await mount({ model: [], onChangeModel: vi.fn(), openColumnId: 'name', onChangeOpenColumnId: first });
    const b = await mount({ model: [], onChangeModel: vi.fn(), openColumnId: 'name', onChangeOpenColumnId: second });
    expect(a.errors).toEqual([]); expect(b.errors).toEqual([]);
    const firstId = trigger(a.host).getAttribute('aria-controls')!, secondId = trigger(b.host).getAttribute('aria-controls')!;
    expect(firstId).not.toBe(secondId);
    document.getElementById(secondId)!.querySelector<HTMLInputElement>('input')!.focus();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await nextTick();
    expect(first).not.toHaveBeenCalled(); expect(second.mock.calls).toEqual([[null]]);
    expect(document.activeElement).toBe(trigger(b.host));
    expect(document.getElementById(firstId)).not.toBeNull(); expect(document.getElementById(secondId)).not.toBeNull();
  });

  it.each([{ openColumnId: 3 }, { onChangeOpenColumnId: 'execute' }])('rejects invalid JavaScript popup configuration (%j)', patch => {
    expect(() => validateVueTableInput(input({ model: [], ...patch }))).toThrow();
  });
});

describe('Vue Filter anchor tracking (G07)', () => {
  it('tracks horizontal/vertical scroll, resize clamping and frame-only anchor shifts then releases the frame', async () => {
    let left = 100, top = 100, frameId = 0;
    const frames = new Map<number, FrameRequestCallback>();
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { frames.set(++frameId, callback); return frameId; });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(id => { frames.delete(id); });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const popup = this.getAttribute('role') === 'dialog', width = popup ? 240 : 20, height = popup ? 200 : 20;
      return { x: left, y: top, left, top, width, height, right: left + width, bottom: top + height, toJSON: () => ({}) };
    });
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(240);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(200);
    vi.stubGlobal('innerWidth', 1024); vi.stubGlobal('innerHeight', 768);
    cleanups.push(() => vi.unstubAllGlobals());
    const host = document.createElement('div'); document.body.append(host);
    const app = createApp({ render: () => h(FilterControl, { columnId: 'geometry', kind: 'text', model: [], onChange: vi.fn() }) });
    app.mount(host); let mounted = true;
    cleanups.push(() => { if (mounted) app.unmount(); host.remove(); });
    click(trigger(host, 'geometry')); await nextTick(); await nextTick();
    // Opening schedules placement after mount, then Vue patches the reactive style.
    await vi.waitFor(() => { expect(dialog('geometry')!.style.left).toBe('100px'); expect(dialog('geometry')!.style.top).toBe('126px'); });
    left = 360; top = 210; host.dispatchEvent(new Event('scroll', { bubbles: false })); await nextTick();
    expect(dialog('geometry')!.style.left).toBe('360px'); expect(dialog('geometry')!.style.top).toBe('236px');
    vi.stubGlobal('innerWidth', 600); vi.stubGlobal('innerHeight', 360); window.dispatchEvent(new Event('resize')); await nextTick();
    expect(dialog('geometry')!.style.left).toBe('352px'); expect(dialog('geometry')!.style.top).toBe('8px');
    left = 80; top = 40;
    expect(frames.size).toBeGreaterThan(0);
    const pending = [...frames.values()]; frames.clear(); pending.forEach(callback => callback(16)); await nextTick();
    expect(dialog('geometry')!.style.left).toBe('80px'); expect(dialog('geometry')!.style.top).toBe('66px');
    app.unmount(); mounted = false; await nextTick(); expect(frames.size).toBe(0); expect(dialog('geometry')).toBeNull();
  });
});
