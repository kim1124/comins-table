// @vitest-environment jsdom
import { createApp, createCommentVNode, h, nextTick, ref, shallowRef, type App, type VNodeChild } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CominsTable from '../src/vue/CominsTable.vue';
import type { CominsContentSlotPayload, CominsTableColumn, CominsTableProps, CominsTableRef } from '../src/vue/types';
import { validateVueTableInput } from '../src/vue/model';
import type { CominsTreeNode, CominsVisibleTreeRow } from '../src/tree';

type Row = { id: string; name: string; kind: string };
type TreeSlot = CominsVisibleTreeRow<Row> & CominsContentSlotPayload;
type Slots = Partial<Record<'tree-leading' | 'tree-content' | 'tree-trailing', (payload: TreeSlot) => VNodeChild>>;
const node = (id: string, children?: CominsTreeNode<Row>[], expand = true): CominsTreeNode<Row> => ({ item: { id, name: id, kind: children ? 'folder' : 'file' }, children, expand });
const initial = () => [node('root-a', [node('a-1'), node('a-2', [node('hidden')], false)]), node('root-b', [node('b-1')])];
const columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name', width: 260, sort: true }, { field: 'kind', label: 'Kind', width: 140 }];
const rowId = (item: Row) => item.id;
const cleanups: Array<() => void> = [];
function flatten(nodes: readonly CominsTreeNode<Row>[]): Row[] { return nodes.flatMap(item => [item.item, ...flatten(item.children ?? [])]); }
async function mount(options: { patch?: Partial<CominsTableProps<Row>>; slots?: Slots; writer?: boolean; callbacks?: Record<string, unknown> } = {}) {
  const input = shallowRef<CominsTableProps<Row>>({ data: [], columns, getRowId: rowId, tree: { nodes: initial(), rowDrag: { allowReparent: true } }, ...options.patch });
  const callbacks = shallowRef(options.callbacks ?? {}), writer = ref(options.writer !== false), api = ref<CominsTableRef<Row>>();
  const changed = vi.fn((nodes: CominsTreeNode<Row>[]) => { input.value = { ...input.value, tree: { ...input.value.tree!, nodes } }; });
  const errors: unknown[] = [], host = document.createElement('div'); document.body.append(host);
  const app: App = createApp({ render: () => h(CominsTable<Row>, { ...input.value, ...callbacks.value, ...(writer.value ? { onChangeTreeData: changed } : {}), ref: api }, options.slots) });
  app.config.errorHandler = error => errors.push(error); app.mount(host); await nextTick();
  let closed = false;
  const close = () => { if (!closed) { closed = true; app.unmount(); host.remove(); } };
  cleanups.push(close);
  const row = (id: string) => {
    const index = flatten(input.value.tree!.nodes).findIndex(item => item.id === id);
    return host.querySelector<HTMLElement>(`tr[data-comins-row-data-index="${index}"]`)!;
  };
  const handle = (id: string) => row(id)?.querySelector<HTMLButtonElement>('.comins-row-drag-handle');
  const order = () => Array.from(host.querySelectorAll<HTMLElement>('tr[data-comins-row-data-index]'), element => flatten(input.value.tree!.nodes)[Number(element.dataset.cominsRowDataIndex)]!.id);
  return { input, callbacks, writer, api, changed, errors, host, close, row, handle, order };
}
function key(target: EventTarget, value: string) {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: value }); target.dispatchEvent(event); return event;
}
function pointer(target: EventTarget, type: string, x = 30, y = 20) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: y });
  Object.defineProperties(event, { pointerId: { value: 19 }, pointerType: { value: 'mouse' } }); target.dispatchEvent(event); return event;
}
function hit(element: HTMLElement) {
  const previous = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
  Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => element });
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, left: 0, right: 400, top: 0, bottom: 40, width: 400, height: 40, toJSON: () => ({}) });
  cleanups.push(() => { if (previous) Object.defineProperty(document, 'elementFromPoint', previous); else Reflect.deleteProperty(document, 'elementFromPoint'); });
}
afterEach(() => { cleanups.splice(0).forEach(close => close()); vi.restoreAllMocks(); });

describe('Vue Tree named slots and keyboard drag public contract', () => {
  it('admits only the three named Tree slots and rejects duplicate callback props and incompatible modes', () => {
    const base: CominsTableProps<Row> = { data: [], columns, getRowId: rowId, tree: { nodes: initial() } };
    expect(() => validateVueTableInput(base, ['tree-leading', 'tree-content', 'tree-trailing'])).not.toThrow();
    expect(() => validateVueTableInput(base, ['tree-unknown'])).toThrow();
    expect(() => validateVueTableInput({ ...base, treeSlots: {} } as CominsTableProps<Row>)).toThrow();
    for (const patch of [{ pagination: {} }, { columnFiltering: { model: [] } }, { renderRowDetail: () => 'detail' }]) {
      expect(() => validateVueTableInput({ ...base, ...patch })).toThrow();
    }
  });

  it('provides renderer-neutral typed row metadata and current default helpers in all three areas while retaining disclosure and indentation', async () => {
    const seen: TreeSlot[] = [];
    const view = await mount({ slots: {
      'tree-leading': payload => { seen.push(payload); return h('img', { alt: payload.item.kind, 'data-tree-leading': payload.rowId }); },
      'tree-content': payload => h('span', { 'data-tree-content': payload.rowId }, [payload.defaultContent, ` depth:${payload.depth}`]),
      'tree-trailing': payload => h('button', { 'data-tree-trailing': payload.rowId }, [h(payload.DefaultContent)]),
    } });
    expect(view.errors).toEqual([]); expect([...new Set(seen.map(payload => payload.rowId))]).toEqual(['root-a', 'a-1', 'a-2', 'root-b', 'b-1']);
    expect(seen.find(payload => payload.rowId === 'a-1')).toMatchObject({ depth: 1, path: [0, 0], expanded: true, hasChildren: false, item: { id: 'a-1', kind: 'file' } });
    expect(view.host.querySelector('[data-tree-content="root-a"]')?.textContent).toBe('root-a depth:0');
    expect(view.row('root-a').querySelector('.comins-tree-expander')?.getAttribute('aria-expanded')).toBe('true');
    expect(view.row('a-1').querySelector<HTMLElement>('.comins-tree-cell-content')?.style.getPropertyValue('--comins-tree-depth')).toBe('1');
    view.row('root-a').querySelector<HTMLButtonElement>('.comins-tree-expander')!.click(); await nextTick();
    expect(view.order()).toEqual(['root-a', 'root-b', 'b-1']); expect(view.changed).toHaveBeenCalledTimes(1);
    expect(view.host.querySelector('[data-tree-content="root-b"]')?.textContent).toBe('root-b depth:0');
  });

  it('keeps slot native controls local while plain slot text still selects a row and keyboard events do not start drag', async () => {
    const action = vi.fn();
    const view = await mount({ slots: { 'tree-content': payload => h('span', { 'data-tree-text': payload.rowId }, payload.item.name),
      'tree-trailing': payload => h('button', { 'data-tree-action': payload.rowId, onClick: action }, 'Details') } });
    expect(view.errors).toEqual([]);
    const button = view.host.querySelector<HTMLButtonElement>('[data-tree-action="a-1"]')!;
    button.click(); key(button, ' '); await nextTick(); expect(action).toHaveBeenCalledTimes(1);
    expect(view.api.value!.getSelection().rowIds).toEqual([]); expect(view.host.querySelector('[data-row-dragging="true"]')).toBeNull();
    view.host.querySelector<HTMLElement>('[data-tree-text="a-1"]')!.click(); await nextTick();
    expect(view.api.value!.getSelection().rowIds).toEqual(['a-1']);
  });

  it.each([undefined, null, false, '', [], [createCommentVNode('conditional empty')]].map(empty => ({ empty })))('preserves intentional empty Tree content $empty without restoring fallback text', async ({ empty }) => {
    const view = await mount({ slots: { 'tree-content': () => empty } }); expect(view.errors).toEqual([]);
    expect(view.row('a-1').querySelector('.comins-tree-cell-value')?.textContent).toBe('');
    expect(view.row('root-a').querySelector('.comins-tree-expander')).not.toBeNull();
  });

  it('keeps zero visible and preserves stable DefaultContent identity/current formatted row values without recursive slot evaluation', async () => {
    const helpers = new Map<string, TreeSlot['DefaultContent']>(), calls = vi.fn(); const suffix = ref('first');
    const view = await mount({ patch: { columns: [{ field: 'name', label: 'Name', cell: { format: ({ value }) => `${value}:${suffix.value}` } }] }, slots: {
      'tree-content': payload => { calls(); const id = String(payload.rowId); if (!helpers.has(id)) helpers.set(id, payload.DefaultContent);
        expect(payload.DefaultContent).toBe(helpers.get(id)); return id === 'a-1' ? 0 : [h(payload.DefaultContent), payload.defaultContent]; },
    } });
    expect(view.errors).toEqual([]); expect(view.row('a-1').querySelector('.comins-tree-cell-value')?.textContent).toBe('0');
    expect(view.row('root-a').querySelector('.comins-tree-cell-value')?.textContent).toBe('root-a:firstroot-a:first');
    suffix.value = 'second'; await nextTick();
    expect(view.row('root-a').querySelector('.comins-tree-cell-value')?.textContent).toBe('root-a:secondroot-a:second');
    expect(calls.mock.calls.length).toBeLessThan(30); expect(view.errors).toEqual([]);
  });

  it('decorates already-resolved cell render/slot/default content without changing the inner render precedence or undefined fallback', async () => {
    const cellSlot = vi.fn(() => h('b', 'cell slot')), rendered = vi.fn(() => h('i', 'renderer'));
    const input = shallowRef<CominsTableProps<Row>>({ data: [], columns: [{ field: 'name', label: 'Name', cell: { render: rendered } }], getRowId: rowId, tree: { nodes: [node('root')] } });
    const host = document.createElement('div'); document.body.append(host); const errors: unknown[] = [];
    const app = createApp({ render: () => h(CominsTable<Row>, input.value, {
      cell: cellSlot, 'tree-leading': () => h('span', 'leading'), 'tree-trailing': () => h('span', 'trailing'),
      'tree-content': (payload: TreeSlot) => h('strong', { 'data-decoration': '' }, [h(payload.DefaultContent)]),
    }) });
    app.config.errorHandler = error => errors.push(error); app.mount(host); cleanups.push(() => { app.unmount(); host.remove(); }); await nextTick();
    expect(errors).toEqual([]); expect(host.querySelector('[data-decoration]')?.textContent).toBe('renderer'); expect(cellSlot).not.toHaveBeenCalled();
    input.value = { ...input.value, columns: [{ field: 'name', label: 'Name', cell: { render: () => undefined } }] }; await nextTick();
    expect(host.querySelector('[data-decoration]')?.textContent).toBe('root'); expect(cellSlot).not.toHaveBeenCalled();
    input.value = { ...input.value, columns: [{ field: 'name', label: 'Name' }] }; await nextTick();
    expect(host.querySelector('[data-decoration]')?.textContent).toBe('cell slot'); expect(cellSlot).toHaveBeenCalled();
    expect(host.querySelector('.comins-tree-cell-content')?.textContent).toBe('leadingcell slottrailing'); expect(errors).toEqual([]);
  });

  it('activates Tree move handles from rowDrag config alone and moves siblings with native keyboard lifecycle and restored focus', async () => {
    const before = vi.fn(), drag = vi.fn(), after = vi.fn();
    const view = await mount({ callbacks: { onBeforeRowDrag: before, onRowDrag: drag, onAfterDragRow: after } });
    expect(view.errors).toEqual([]); const handle = view.handle('a-1'); expect(handle).not.toBeNull();
    handle!.focus(); const start = key(handle!, ' '); await nextTick(); expect(start.defaultPrevented).toBe(true);
    expect(before).toHaveBeenCalledTimes(1); expect(before.mock.calls[0]![0].event).toBe(start);
    const move = key(window, 'ArrowDown'); await nextTick();
    expect(drag).toHaveBeenCalledWith(expect.objectContaining({ event: move, row: expect.objectContaining({ id: 'a-1' }), target: expect.objectContaining({ rowId: 'a-2', valid: true, tree: { parentId: 'root-a', beforeRowId: null, position: 'after' } }) }));
    const end = key(window, 'Enter'); await nextTick(); await nextTick();
    expect(view.input.value.tree!.nodes[0]!.children!.map(item => item.item.id)).toEqual(['a-2', 'a-1']);
    expect(view.changed).toHaveBeenCalledTimes(1); expect(after).toHaveBeenCalledWith(expect.objectContaining({ event: end, result: 'moved', reason: 'drop' }));
    expect(document.activeElement).toBe(view.handle('a-1')); expect(view.api.value!.getSelection().rowIds).toEqual([]);
  });

  it('supports ArrowUp before, ArrowRight inside and ArrowLeft outdent using Core destinations without moving a collapsed subtree child alone', async () => {
    const view = await mount(); expect(view.handle('a-2')).not.toBeNull();
    key(view.handle('a-2')!, ' '); key(window, 'ArrowUp'); key(window, 'Enter'); await nextTick();
    expect(view.input.value.tree!.nodes[0]!.children!.map(item => item.item.id)).toEqual(['a-2', 'a-1']);
    expect(view.input.value.tree!.nodes[0]!.children![0]!.children![0]!.item.id).toBe('hidden');
    key(view.handle('root-b')!, ' '); key(window, 'ArrowUp'); key(window, 'ArrowRight'); key(window, 'Enter'); await nextTick();
    expect(view.input.value.tree!.nodes).toHaveLength(1);
    expect(view.input.value.tree!.nodes[0]!.children![1]!.children!.map(item => item.item.id)).toEqual(['root-b']);
    key(view.handle('a-1')!, ' '); key(window, 'ArrowLeft'); key(window, 'Enter'); await nextTick();
    expect(view.input.value.tree!.nodes.map(item => item.item.id)).toEqual(['root-a', 'a-1']);
    expect(view.errors).toEqual([]);
  });

  it('blocks sorted, disabled, explicitly non-draggable and read-only tree gestures without lifecycle callbacks', async () => {
    for (const [patch, writer] of [[{ rowProps: { disabled: true } }, true], [{ rowProps: { draggable: false } }, true], [{}, false]] as const) {
      const before = vi.fn(), after = vi.fn(); const view = await mount({ patch, writer, callbacks: { onBeforeRowDrag: before, onAfterDragRow: after } });
      const handle = view.handle('a-1'); if (handle) { key(handle, ' '); pointer(handle, 'pointerdown'); key(window, 'ArrowDown'); key(window, 'Enter'); }
      expect(view.changed).not.toHaveBeenCalled(); expect(before).not.toHaveBeenCalled(); expect(after).not.toHaveBeenCalled();
    }
    const before = vi.fn(), view = await mount({ callbacks: { onBeforeRowDrag: before } });
    view.api.value!.setSortState({ columnId: 'name', direction: 'asc' }); await nextTick();
    const handle = view.handle('a-1'); if (handle) { key(handle, ' '); pointer(handle, 'pointerdown'); key(window, 'ArrowDown'); key(window, 'Enter'); }
    expect(before).not.toHaveBeenCalled(); expect(view.changed).not.toHaveBeenCalled();
  });

  it('rechecks canDrop at commit, marks invalid targets and cancels Escape without mutation', async () => {
    let allowed = true; const canDrop = vi.fn(() => allowed), drag = vi.fn(), after = vi.fn();
    const view = await mount({ patch: { tree: { nodes: initial(), rowDrag: { allowReparent: true, canDrop } } }, callbacks: { onRowDrag: drag, onAfterDragRow: after } });
    expect(view.handle('a-1')).not.toBeNull(); key(view.handle('a-1')!, ' '); key(window, 'ArrowDown'); await nextTick();
    allowed = false; key(window, 'Enter'); await nextTick();
    expect(view.changed).not.toHaveBeenCalled(); expect(after).toHaveBeenLastCalledWith(expect.objectContaining({ result: 'rejected', reason: 'invalid-target' }));
    key(view.handle('a-1')!, ' '); key(window, 'ArrowDown'); await nextTick();
    expect(drag).toHaveBeenLastCalledWith(expect.objectContaining({ target: expect.objectContaining({ valid: false }) }));
    const escape = key(window, 'Escape'); await nextTick();
    expect(after).toHaveBeenLastCalledWith(expect.objectContaining({ event: escape, result: 'cancelled', reason: 'escape' }));
    expect(view.changed).not.toHaveBeenCalled(); expect(view.host.querySelector('[data-row-drop-target="true"]')).toBeNull();
  });

  it.each(['nodes', 'config', 'writer', 'sorted'] as const)('rejects stale %s while dragging and removes global keyboard listeners', async stale => {
    const after = vi.fn(), view = await mount({ callbacks: { onAfterDragRow: after } });
    expect(view.handle('a-1')).not.toBeNull(); key(view.handle('a-1')!, ' '); key(window, 'ArrowDown');
    if (stale === 'nodes') view.input.value = { ...view.input.value, tree: { ...view.input.value.tree!, nodes: initial() } };
    else if (stale === 'config') view.input.value = { ...view.input.value, tree: { ...view.input.value.tree!, rowDrag: { allowReparent: false } } };
    else if (stale === 'writer') view.writer.value = false;
    else view.api.value!.setSortState({ columnId: 'name', direction: 'asc' });
    await nextTick(); key(window, 'Enter'); await nextTick();
    expect(view.changed).not.toHaveBeenCalled(); expect(after).toHaveBeenCalledTimes(1);
    expect(after).toHaveBeenLastCalledWith(expect.objectContaining({ result: 'cancelled', reason: 'stale-target' }));
  });

  it('reports native pointer tree destinations and restores viewport scroll/focus after controlled movement', async () => {
    const drag = vi.fn(), after = vi.fn(), view = await mount({ callbacks: { onRowDrag: drag, onAfterDragRow: after } });
    const viewport = view.host.querySelector<HTMLElement>('.comins-table__body-viewport')!; viewport.scrollTop = 77;
    expect(view.handle('a-1')).not.toBeNull(); view.handle('a-1')!.focus(); hit(view.row('a-2'));
    pointer(view.handle('a-1')!, 'pointerdown', 30, 10); const move = pointer(window, 'pointermove', 30, 38); await nextTick();
    expect(drag).toHaveBeenLastCalledWith(expect.objectContaining({ event: move, target: expect.objectContaining({ rowId: 'a-2', tree: { parentId: 'root-a', beforeRowId: null, position: 'after' }, valid: true }) }));
    const end = pointer(window, 'pointerup', 30, 38); await nextTick(); await nextTick();
    expect(after).toHaveBeenLastCalledWith(expect.objectContaining({ event: end, result: 'moved' }));
    expect(view.input.value.tree!.nodes[0]!.children!.map(item => item.item.id)).toEqual(['a-2', 'a-1']);
    expect(viewport.scrollTop).toBe(77); expect(document.activeElement).toBe(view.handle('a-1'));
  });

  it('cancels active keyboard gestures on blur and unmount exactly once without retaining a writer', async () => {
    const after = vi.fn(), view = await mount({ callbacks: { onAfterDragRow: after } });
    expect(view.handle('a-1')).not.toBeNull(); key(view.handle('a-1')!, ' '); window.dispatchEvent(new Event('blur')); await nextTick();
    expect(after).toHaveBeenLastCalledWith(expect.objectContaining({ event: null, result: 'cancelled', reason: 'blur' }));
    key(view.handle('a-1')!, ' '); view.close(); key(window, 'ArrowDown'); key(window, 'Enter');
    expect(after).toHaveBeenCalledTimes(2); expect(after).toHaveBeenLastCalledWith(expect.objectContaining({ result: 'cancelled', reason: 'pointer-cancel' }));
    expect(view.changed).not.toHaveBeenCalled();
  });

  it('reveals offscreen keyboard targets using the existing virtual height model and restores a moved source handle', async () => {
    const nodes = [node('root', Array.from({ length: 80 }, (_, index) => node(`child-${index}`)))];
    const view = await mount({ patch: { virtualized: true, body: { height: 72 }, bufferSize: 0, rowHeight: 36,
      tree: { nodes, rowDrag: { allowReparent: false } } } });
    const handle = view.handle('child-0'); expect(handle).not.toBeNull(); handle!.focus(); key(handle!, ' ');
    for (let index = 0; index < 20; index++) { key(window, 'ArrowDown'); await nextTick(); await nextTick(); }
    const viewport = view.host.querySelector<HTMLElement>('.comins-table__body-viewport')!;
    expect(viewport.scrollTop).toBeGreaterThan(0); expect(view.handle('child-20')).not.toBeNull();
    expect(document.activeElement).toBe(view.handle('child-20'));
    key(window, 'Enter'); await nextTick(); await nextTick();
    expect(view.input.value.tree!.nodes[0]!.children!.slice(0, 21).map(item => item.item.id))
      .toEqual([...Array.from({ length: 20 }, (_, index) => `child-${index + 1}`), 'child-0']);
    expect(view.handle('child-0')).not.toBeNull(); expect(document.activeElement).toBe(view.handle('child-0'));
    expect(view.errors).toEqual([]);
  });
});
