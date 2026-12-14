// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { computed, createApp, h, nextTick, ref, type App, type Ref } from 'vue';
import { useVueColumnInteractions } from '../src/vue/column-interactions';
import { createVueStateBridge } from '../src/vue/state';
import type { CominsTableColumn, CominsTableProps } from '../src/vue/types';

type Row = { a: string; b: string; c: string; d: string };
type VisualContract = {
  ghost: Ref<{ x: number; y: number; label: string } | undefined>;
  moveTarget: Ref<{ id: string; group: boolean; status: 'neutral' | 'valid' | 'invalid' } | undefined>;
  headerAttrs: (id: string, group?: boolean) => Record<string, string | undefined>;
  isPlaceholder: (id: string, group?: boolean) => boolean;
  placeholderText: (id: string, group?: boolean) => string;
};
const mounted: Array<{ app: App; host: HTMLElement }> = [];
afterEach(() => {
  mounted.splice(0).forEach(({ app, host }) => { app.unmount(); host.remove(); });
  vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals();
});
const columns: CominsTableColumn<Row>[] = ['a', 'b', 'c', 'd'].map(field => ({ field: field as keyof Row, label: field.toUpperCase(), width: 100 }));
function rectangle(left: number, top = 40, width = 100): DOMRect {
  return { left, right: left + width, top, bottom: top + 30, x: left, y: top, width, height: 30, toJSON: () => ({}) };
}
function pointer(type: string, x: number, y = 55, pointerType = 'mouse', pointerId = 1) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperties(event, { button: { value: 0 }, clientX: { value: x }, clientY: { value: y }, pointerType: { value: pointerType }, pointerId: { value: pointerId } });
  return event as PointerEvent;
}
async function mount(input: Partial<CominsTableProps<Row>> = {}, reducedMotion = false) {
  const changed = vi.fn();
  const header = ref<HTMLElement>();
  let bridge!: ReturnType<typeof createVueStateBridge<Row>>;
  let gestures!: ReturnType<typeof useVueColumnInteractions<Row>> & Partial<VisualContract>;
  vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: reducedMotion })));
  const host = document.createElement('div'); document.body.append(host);
  const props: CominsTableProps<Row> = { data: [{ a: 'a', b: 'b', c: 'c', d: 'd' }], columns, getRowId: row => row.a, ...input };
  const app = createApp({ setup() {
    bridge = createVueStateBridge(props, { onChangeColumnLayout: changed });
    const visible = computed(() => bridge.state.value.columnOrder.flatMap(id => bridge.columns.value.filter(column => column.id === id)));
    gestures = useVueColumnInteractions({ bridge, header, columns: visible, locked: (id, group) => group
      ? bridge.state.value.columnGroups.find(item => item.id === id)?.lockPosition === true || bridge.state.value.columnGroupState[id]?.pinned !== undefined
      : bridge.columns.value.find(column => column.id === id)?.lockPosition === true || (!bridge.state.value.columnGroups.some(item => item.children.includes(id)) && bridge.state.value.columnState[id]?.pinned !== undefined) });
    return () => h('div', { class: 'comins-table' }, [
      h('div', { ref: header }, [h('table', [h('thead', [
        h('tr', bridge.state.value.columnGroups.map(group => h('th', { key: group.id, 'data-comins-group-id': group.id,
          ...gestures.headerAttrs?.(group.id, true), onPointerdown: (event: PointerEvent) => gestures.beginMove(event, group, false, true) }, group.id))),
        h('tr', visible.value.map(column => {
          const groupId = bridge.state.value.columnGroups.find(group => group.children.includes(column.id))?.id;
          return h('th', { key: column.id, 'data-comins-column-id': column.id, 'data-comins-column-parent-group-id': groupId,
            ...gestures.headerAttrs?.(column.id), onPointerdown: (event: PointerEvent) => gestures.beginMove(event, column) }, [
            h('span', { class: 'comins-table__header-content' }, column.label),
            h('span', { class: 'comins-column-drop-marker' }),
          ]);
        })),
      ])])]),
      h('div', visible.value.map(column => h('span', { key: column.id, 'data-comins-cell-column-id': column.id }, column.id))),
      gestures.ghost?.value ? h('div', { 'data-testid': 'column-move-ghost', style: { left: `${gestures.ghost.value.x + 12}px`, top: `${gestures.ghost.value.y + 12}px` } }, gestures.ghost.value.label) : null,
    ]);
  } });
  app.mount(host); mounted.push({ app, host }); await nextTick();
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const id = this.dataset.cominsColumnId ?? this.dataset.cominsCellColumnId;
    if (id) return rectangle(bridge.state.value.columnOrder.indexOf(id) * 100);
    const group = bridge.state.value.columnGroups.find(group => group.id === this.dataset.cominsGroupId);
    return group ? rectangle(bridge.state.value.columnOrder.indexOf(group.children[0]!) * 100, 0, group.children.length * 100) : rectangle(0, 0, 400);
  });
  const cell = (id: string) => host.querySelector<HTMLElement>(`th[data-comins-column-id="${id}"]`)!;
  const group = (id: string) => host.querySelector<HTMLElement>(`th[data-comins-group-id="${id}"]`)!;
  const move = async (x: number, y = 55, type = 'mouse', id = 1) => { window.dispatchEvent(pointer('pointermove', x, y, type, id)); await nextTick(); };
  const up = async (x: number, y = 55, type = 'mouse', id = 1) => { window.dispatchEvent(pointer('pointerup', x, y, type, id)); await nextTick(); };
  return { app, host, bridge, gestures, changed, cell, group, move, up, props };
}

describe('Vue column move gesture and visual contract', () => {
  it('activates at 6 horizontal pixels with source placeholder, neutral target and pointer ghost before commit', async () => {
    const view = await mount();
    view.cell('a').dispatchEvent(pointer('pointerdown', 50));
    await view.move(55);
    expect(view.gestures.moving.value).toBeUndefined();
    expect(view.host.querySelector('[data-testid="column-move-ghost"]')).toBeNull();
    await view.move(56);
    expect(view.gestures.moving.value).toBe('a');
    expect(view.cell('a').dataset.columnPlaceholder).toBe('true');
    expect(view.cell('a').dataset.columnDropTarget).toBe('true');
    expect(view.cell('a').dataset.columnDropValid).toBeUndefined();
    expect(view.gestures.moveTarget?.value).toEqual({ id: 'a', group: false, status: 'neutral' });
    expect(view.host.querySelector('[data-testid="column-move-ghost"]')?.textContent).toBe('A');
    expect(view.gestures.ghost?.value).toMatchObject({ x: 56, y: 55 });
    expect(view.changed).not.toHaveBeenCalled();
  });

  it('updates valid target feedback during movement, commits once only at pointerup and suppresses only its derived click', async () => {
    const view = await mount();
    view.cell('a').dispatchEvent(pointer('pointerdown', 50)); await view.move(250);
    expect(view.cell('c').dataset.columnDropTarget).toBe('true');
    expect(view.cell('c').dataset.columnDropValid).toBe('true');
    expect(view.bridge.state.value.columnOrder).toEqual(['a', 'b', 'c', 'd']);
    expect(view.changed).not.toHaveBeenCalled();
    await view.up(250);
    expect(view.bridge.state.value.columnOrder).toEqual(['b', 'c', 'a', 'd']);
    expect(view.changed).toHaveBeenCalledTimes(1);
    expect(view.host.querySelector('[data-column-placeholder]')).toBeNull();
    expect(view.host.querySelector('[data-testid="column-move-ghost"]')).toBeNull();
    expect(view.gestures.consumeSortClick('b')).toBe(false);
    expect(view.gestures.consumeSortClick('a')).toBe(true);
    expect(view.gestures.consumeSortClick('a')).toBe(false);
  });

  it('shows invalid target feedback for locked crossings and pinned targets without a layout commit', async () => {
    for (const pinned of [false, true]) {
      const view = await mount({ columns: columns.map(column => column.field === 'b' ? { ...column, lockPosition: !pinned } : column) });
      if (pinned) view.bridge.ref.setColumnLayout({ ...view.bridge.ref.getColumnLayout(), columns: { b: { pinned: 'left' } } });
      view.changed.mockClear();
      view.cell('a').dispatchEvent(pointer('pointerdown', 50)); await view.move(pinned ? 150 : 250);
      expect(view.gestures.moveTarget?.value?.status).toBe('invalid');
      await view.up(pinned ? 150 : 250);
      expect(view.changed).not.toHaveBeenCalled();
    }
  });

  it('keeps grouped moves atomic, marks group children and rejects different-depth child targets', async () => {
    const view = await mount({ columnGroups: [{ id: 'pair', label: 'Pair', children: ['a', 'b'] }] });
    view.group('pair').dispatchEvent(pointer('pointerdown', 50, 15)); await view.move(250, 15);
    expect(view.gestures.isPlaceholder?.('pair', true)).toBe(true);
    expect(view.gestures.isPlaceholder?.('a')).toBe(true);
    expect(view.gestures.isPlaceholder?.('b')).toBe(true);
    await view.move(250, 55);
    expect(view.gestures.moveTarget?.value?.status).toBe('valid');
    await view.up(250, 55);
    expect(view.bridge.state.value.columnOrder).toEqual(['c', 'd', 'a', 'b']);
    expect(view.changed).toHaveBeenCalledTimes(1);
    view.cell('a').dispatchEvent(pointer('pointerdown', 150)); await view.move(50);
    expect(view.gestures.moveTarget?.value?.status).toBe('invalid');
    await view.up(50);
    expect(view.changed).toHaveBeenCalledTimes(1);
  });

  it.each([undefined, 'left'] as const)('uses effective parent-group pinning, not a child pin override, when the parent pin is %s', async parentPin => {
    const view = await mount({ columnGroups: [{ id: 'pair', label: 'Pair', children: ['a', 'b'] }] });
    const layout = view.bridge.ref.getColumnLayout();
    view.bridge.ref.setColumnLayout({ ...layout, groups: { ...layout.groups, pair: { pinned: parentPin } },
      columns: { ...layout.columns, b: { ...layout.columns.b, pinned: 'right' } } });
    expect(view.bridge.state.value.columnState.b?.pinned).toBe('right');
    view.changed.mockClear();
    view.cell('a').dispatchEvent(pointer('pointerdown', 50)); await view.move(150);
    expect(view.gestures.moveTarget?.value?.status).toBe('valid');
    await view.up(150);
    expect(view.bridge.state.value.columnOrder).toEqual(['b', 'a', 'c', 'd']);
    expect(view.changed).toHaveBeenCalledTimes(1);
  });

  it('uses one-second touch hold and cancels pending activation after movement over 4 pixels', async () => {
    vi.useFakeTimers();
    const view = await mount();
    view.cell('a').dispatchEvent(pointer('pointerdown', 50, 55, 'touch'));
    vi.advanceTimersByTime(999); await nextTick(); expect(view.gestures.moving.value).toBeUndefined();
    vi.advanceTimersByTime(1); await nextTick(); expect(view.cell('a').dataset.columnPlaceholder).toBe('true');
    window.dispatchEvent(pointer('pointercancel', 50, 55, 'touch')); await nextTick();
    view.cell('a').dispatchEvent(pointer('pointerdown', 50, 55, 'touch'));
    await view.move(55, 55, 'touch'); vi.advanceTimersByTime(1100); await nextTick();
    expect(view.gestures.moving.value).toBeUndefined(); expect(view.gestures.ghost?.value).toBeUndefined();
    await view.up(250, 55, 'touch'); expect(view.changed).not.toHaveBeenCalled();
  });

  it.each(['Escape', 'blur', 'pointercancel'])('cleans active visuals and does not commit after %s', async termination => {
    const view = await mount(); view.cell('a').dispatchEvent(pointer('pointerdown', 50)); await view.move(250);
    expect(view.cell('a').dataset.columnPlaceholder).toBe('true');
    window.dispatchEvent(termination === 'Escape' ? new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }) : termination === 'blur' ? new Event('blur') : pointer('pointercancel', 250));
    await nextTick(); expect(view.gestures.moving.value).toBeUndefined(); expect(view.gestures.ghost?.value).toBeUndefined();
    expect(view.host.querySelector('[data-column-drop-target]')).toBeNull();
    await view.up(250); expect(view.changed).not.toHaveBeenCalled();
    if (termination === 'Escape') { expect(view.gestures.consumeSortClick('a')).toBe(true); expect(view.gestures.consumeSortClick('a')).toBe(false); }
    else expect(view.gestures.consumeSortClick('a')).toBe(false);
  });

  it('cancels vertical mouse intent, wrong pointers, replacement declarations and unmount without stale feedback', async () => {
    const view = await mount(); view.cell('a').dispatchEvent(pointer('pointerdown', 50)); await view.move(50, 61);
    await view.move(250); expect(view.gestures.moving.value).toBeUndefined(); await view.up(250);
    expect(view.changed).not.toHaveBeenCalled();
    view.cell('a').dispatchEvent(pointer('pointerdown', 50)); await view.move(250, 55, 'mouse', 2);
    expect(view.gestures.moving.value).toBeUndefined();
    await view.move(250); view.bridge.syncInput({ ...view.props, columns: [...columns] }); await nextTick();
    expect(view.gestures.ghost?.value).toBeUndefined(); await view.up(250); expect(view.changed).not.toHaveBeenCalled();
    view.cell('a').dispatchEvent(pointer('pointerdown', 50)); await view.move(250); view.app.unmount();
    await view.up(250); expect(view.changed).not.toHaveBeenCalled(); expect(view.gestures.moving.value).toBeUndefined();
  });

  it('does not start locked/pinned sources and resize does not activate move feedback', async () => {
    const view = await mount({ columns: columns.map(column => column.field === 'a' ? { ...column, lockPosition: true } : column) });
    view.cell('a').dispatchEvent(pointer('pointerdown', 50)); await view.move(250); expect(view.gestures.moving.value).toBeUndefined(); await view.up(250);
    view.bridge.ref.setColumnLayout({ ...view.bridge.ref.getColumnLayout(), columns: { b: { pinned: 'left' } } });
    view.cell('b').dispatchEvent(pointer('pointerdown', 150)); await view.move(250); expect(view.gestures.moving.value).toBeUndefined(); await view.up(250);
    view.cell('c').addEventListener('pointerdown', event => { event.stopImmediatePropagation(); view.gestures.beginResize(event as PointerEvent, { id: 'c', width: 100 }); }, { capture: true, once: true });
    view.cell('c').dispatchEvent(pointer('pointerdown', 250)); await view.move(260);
    expect(view.gestures.resizing.value).toBe('c'); expect(view.gestures.ghost?.value).toBeUndefined(); await view.up(260);
  });

  it.each([false, true])('animates committed header/body moves with cleanup unless reduced motion is %s', async reduced => {
    vi.useFakeTimers();
    const view = await mount({}, reduced); const source = view.cell('a');
    view.cell('a').dispatchEvent(pointer('pointerdown', 50)); await view.move(250); await view.up(250); await nextTick();
    if (reduced) expect(view.host.querySelector('[data-column-move-animating]')).toBeNull();
    else {
      expect(source.dataset.columnMoveAnimating).toBe('prepare');
      expect(source.style.getPropertyValue('--comins-column-move-offset')).toBe('-200px');
      vi.advanceTimersByTime(20); await nextTick(); expect(source.dataset.columnMoveAnimating).toBe('true');
      vi.advanceTimersByTime(220); await nextTick(); expect(view.host.querySelector('[data-column-move-animating]')).toBeNull();
    }
  });
});
