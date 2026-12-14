// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, ref, shallowRef, type App, type VNodeChild } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CominsTable from '../src/vue/CominsTable.vue';
import type { CominsCellSlotPayload, CominsTableColumn, CominsTableProps, CominsTableRef } from '../src/vue/types';

type Row = { id: string | number; score: number; name: string };
const data: Row[] = [{ id: 'a', score: 3, name: 'Alpha' }, { id: 'b', score: 1, name: 'Beta' }, { id: 'c', score: 2, name: 'Gamma' }];
const columns: CominsTableColumn<Row>[] = [{ field: 'score', label: 'Score', sort: true }, { field: 'name', label: 'Name', sort: true }];
const base: CominsTableProps<Row> = { data, columns, getRowId: row => row.id };
let app: App | undefined;
let host: HTMLDivElement | undefined;
const errors: unknown[] = [];

async function mountTable(props: CominsTableProps<Row> = base, listeners: Record<string, unknown> = {},
  initialSlots: Record<string, (payload: CominsCellSlotPayload<Row>) => VNodeChild> = {}) {
  const input = shallowRef(props);
  const attrs = shallowRef(listeners);
  const slots = shallowRef(initialSlots);
  const table = ref<CominsTableRef<Row>>();
  host = document.createElement('div');
  document.body.append(host);
  app = createApp({ setup: () => () => h(CominsTable<Row>, { ...input.value, ...attrs.value, ref: table }, slots.value) });
  app.config.errorHandler = error => errors.push(error);
  app.mount(host);
  await nextTick();
  return { input, attrs, slots, table, host };
}
function click(element: Element, init: MouseEventInit = {}) {
  element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...init }));
}

afterEach(() => { app?.unmount(); host?.remove(); app = undefined; host = undefined; errors.length = 0; });

describe('actual minimum Vue Table', () => {
  it('renders flat CSS structure, theme sizes, sort buttons and Core results without mutating data', async () => {
    const original = JSON.stringify(data);
    const sort = vi.fn();
    const view = await mountTable({ ...base, class: 'owned-class', theme: { density: 'compact', className: 'theme-class' } }, { onChangeSort: sort });
    const wrapper = view.host.querySelector<HTMLElement>('.comins-table')!;
    expect(wrapper.classList.contains('owned-class')).toBe(true);
    expect(wrapper.classList.contains('theme-class')).toBe(true);
    expect(wrapper.style.fontSize).toBe('11px');
    expect(view.host.querySelector('.comins-table__body-viewport .comins-table__body-table .comins-table__tbody')).not.toBeNull();
    expect(view.host.querySelectorAll('tbody tr')).toHaveLength(3);
    const button = view.host.querySelector<HTMLButtonElement>('th[data-comins-column-id="score"] button')!;
    expect(button.style.display).toBe('inline-flex');
    expect(button.style.opacity).toBe('1');
    expect(button.tabIndex).toBe(0);
    click(button); await nextTick();
    expect(view.host.querySelector('tbody td')?.textContent).toBe('1');
    expect(button.getAttribute('data-sort-state')).toBe('asc');
    expect(button.classList.contains('comins-sort-indicator')).toBe(true);
    expect(button.querySelector('svg')?.getAttribute('data-comins-icon')).toBe('sortAscending');
    expect(button.closest('th')?.getAttribute('aria-sort')).toBe('ascending');
    expect(sort).toHaveBeenCalledTimes(1);
    click(button); await nextTick();
    expect(view.host.querySelector('tbody td')?.textContent).toBe('3');
    expect(button.getAttribute('data-sort-state')).toBe('desc');
    view.input.value = { ...base, theme: { density: 'spacious' } }; await nextTick();
    expect(wrapper.style.fontSize).toBe('13px');
    expect(JSON.stringify(data)).toBe(original);
    expect(errors).toEqual([]);
  });

  it('exposes completed methods and uses sorted visible indexes with typed IDs', async () => {
    const typedData: Row[] = [{ id: 1, score: 2, name: 'Number' }, { id: '1', score: 1, name: 'String' }];
    const view = await mountTable({ ...base, data: typedData, multiSort: true });
    const api = view.table.value!;
    expect(Object.keys(api).sort()).toEqual(['clearSort', 'copySelection', 'expand', 'expandGroups', 'fillSelection', 'fold', 'foldGroups', 'getColumnLayout', 'getSelectedCells', 'getSelectedRows', 'getSelection', 'getSortModel',
      'getSortState', 'setColumnLayout', 'setMoveTargetRow', 'setSelectedRow', 'setSelectedRows', 'setSortModel', 'setSortState']);
    api.setSortState({ columnId: 'score', direction: 'asc' });
    api.setSelectedRow(0); await nextTick();
    expect(api.getSelection().rowIds).toEqual(['1']);
    expect(view.host.querySelector('tbody tr')?.getAttribute('aria-selected')).toBe('true');
    expect(view.host.querySelector('tbody tr')?.getAttribute('data-comins-row-data-index')).toBe('1');
    api.setSelectedRows([0, 1]);
    expect(api.getSelectedRows()).toEqual(typedData);
    api.setSortModel([{ columnId: 'score', direction: 'asc' }, { columnId: 'name', direction: 'desc' }]);
    await nextTick();
    expect(view.host.querySelectorAll('.comins-sort-priority')).toHaveLength(2);
    api.clearSort(); expect(api.getSortModel()).toEqual([]);
    expect(errors).toEqual([]);
  });

  it('emits native cell coordinates once and respects the cell callback ownership of row clicks', async () => {
    const cell = vi.fn(), row = vi.fn(), selection = vi.fn();
    const view = await mountTable(base, { onClickCell: cell, onClickRow: row, onChangeSelection: selection });
    view.table.value!.setSortState({ columnId: 'score', direction: 'asc' }); await nextTick();
    click(view.host.querySelector('tbody td')!); await nextTick();
    expect(cell).toHaveBeenCalledTimes(1);
    expect(row).not.toHaveBeenCalled();
    expect(selection).toHaveBeenCalledTimes(1);
    expect(cell.mock.calls[0][0]).toMatchObject({ index: 0, row: { id: 'b', dataIndex: 1, index: 0 }, value: 1 });
    expect(cell.mock.calls[0][0].event).toBeInstanceOf(MouseEvent);
    expect(cell.mock.calls[0][0].row.data).toBe(data[1]);
    expect(cell.mock.calls[0][0].column).toMatchObject({ id: 'score', index: 0 });
    view.attrs.value = { onClickRow: row, onChangeSelection: selection }; await nextTick();
    click(view.host.querySelector('tbody tr')!); await nextTick();
    expect(row).toHaveBeenCalledTimes(1);
    expect(errors).toEqual([]);
  });

  it('isolates native input/button/label interactions from selection and header sorting', async () => {
    const cell = vi.fn(), row = vi.fn(), native = vi.fn();
    const customColumns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name', sort: true,
      header: { render: () => h('button', { type: 'button', 'data-user-control': 'header' }, 'User') },
      cell: { format: ({ value, row }) => h('label', { for: `input-${row.id}` }, [
        h('input', { id: `input-${row.id}`, defaultValue: value }), 'Edit',
      ]) } }];
    const view = await mountTable({ ...base, columns: customColumns }, { id: 'native-table', accesskey: 't',
      contenteditable: false, spellcheck: false, onClick: native, onClickCell: cell, onClickRow: row });
    const wrapper = view.host.querySelector('.comins-table')!;
    expect(wrapper.getAttribute('accesskey')).toBe('t');
    click(view.host.querySelector('input')!); await nextTick();
    expect(native).toHaveBeenCalledTimes(1);
    click(view.host.querySelector('label')!); await nextTick();
    click(view.host.querySelector('[data-user-control="header"]')!); await nextTick();
    expect(view.table.value!.getSelection().rowIds).toEqual([]);
    expect(view.table.value!.getSortModel()).toEqual([]);
    expect(cell).not.toHaveBeenCalled(); expect(row).not.toHaveBeenCalled();
    expect(errors).toEqual([]);
  });

  it('forwards declared native wrapper props and listeners once without duplicating custom emits or styles', async () => {
    const nativeClick = vi.fn(), nativeFocus = vi.fn(), rowClick = vi.fn();
    const view = await mountTable({ ...base, id: 'native-wrapper', title: 'Native results', hidden: false,
      role: 'region', tabindex: 0, onClick: nativeClick, onFocus: nativeFocus,
      class: 'native-class', style: { color: 'red' }, theme: { className: 'theme-class' } }, { onClickRow: rowClick });
    const wrapper = view.host.querySelector<HTMLElement>('.comins-table')!;
    expect(wrapper.id).toBe('native-wrapper');
    expect(wrapper.title).toBe('Native results');
    expect(wrapper.hidden).toBe(false);
    expect(wrapper.getAttribute('role')).toBe('region');
    expect(wrapper.tabIndex).toBe(0);
    expect(wrapper.className.match(/native-class/g)).toHaveLength(1);
    expect(wrapper.style.color).toBe('red');
    wrapper.focus();
    expect(nativeFocus).toHaveBeenCalledTimes(1);
    expect(nativeFocus.mock.calls[0][0]).toBeInstanceOf(FocusEvent);
    wrapper.click();
    expect(nativeClick).toHaveBeenCalledTimes(1);
    expect(rowClick).not.toHaveBeenCalled();
    click(view.host.querySelector('tbody tr')!); await nextTick();
    expect(rowClick).toHaveBeenCalledTimes(1);
    expect(nativeClick).toHaveBeenCalledTimes(2);
    expect(view.table.value!.getSelection().rowIds).toEqual([data[0]!.id]);
    click(view.host.querySelector('tbody td')!); await nextTick();
    expect(rowClick).toHaveBeenCalledTimes(2);
    expect(nativeClick).toHaveBeenCalledTimes(3);
    expect(errors).toEqual([]);
  });

  it('keeps a DefaultContent input draft, focus and current payload across callback/data/column replacement and sort', async () => {
    const seen: string[] = [];
    const Draft = defineComponent({ props: { initial: String }, setup: props => {
      const draft = ref(props.initial);
      return () => h('input', { value: draft.value, onInput: (event: Event) => { draft.value = (event.target as HTMLInputElement).value; } });
    } });
    const first: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name', sort: true,
      cell: { format: ({ value }) => h(Draft, { initial: value }) } }, columns[0]!];
    const view = await mountTable({ ...base, columns: first }, {}, { cell: ({ DefaultContent }) => h(DefaultContent) });
    const input = view.host.querySelector<HTMLInputElement>('input')!;
    input.focus(); input.value = 'draft'; input.dispatchEvent(new Event('input', { bubbles: true })); await nextTick();
    input.setSelectionRange(1, 3);
    const replacement = data.map(row => ({ ...row, name: `New ${row.name}` }));
    view.input.value = { ...base, data: replacement, columns: [columns[0]!, { field: 'name', label: 'Updated name', sort: true,
      cell: { format: ({ row, value }) => { seen.push(row.data.name); return h(Draft, { initial: value }); } } }] };
    await nextTick();
    expect(view.host.querySelector('input')).toBe(input);
    expect(input.value).toBe('draft'); expect(document.activeElement).toBe(input);
    expect(seen).toContain('New Alpha');
    view.table.value!.setSortState({ columnId: 'score', direction: 'asc' }); await nextTick();
    expect(view.host.querySelector('tbody tr:last-child input')).toBe(input);
    expect(input.value).toBe('draft'); expect(document.activeElement).toBe(input);
    expect(input.selectionStart).toBe(1); expect(input.selectionEnd).toBe(3);
    expect(errors).toEqual([]);
  });

  it('connects four render paths with undefined default fallback and no lower slot reentry', async () => {
    const cell = vi.fn(() => 'slot cell'), header = vi.fn(() => 'slot header');
    const loading = vi.fn(() => 'slot loading'), empty = vi.fn(() => 'slot empty');
    const renderedColumns: CominsTableColumn<Row>[] = [{ field: 'score', label: 'Score',
      cell: { render: () => undefined }, header: { render: () => undefined } }];
    const view = await mountTable({ ...base, columns: renderedColumns, loading: true,
      loadingContent: { render: () => undefined } }, {}, { cell, header, loading, empty });
    expect(view.host.querySelector('tbody td')?.textContent).toBe('3');
    expect(view.host.querySelector('th')?.textContent).toBe('Score');
    expect(view.host.querySelector('[data-testid="data-table-loading-spinner"]')).not.toBeNull();
    expect(cell).not.toHaveBeenCalled(); expect(header).not.toHaveBeenCalled(); expect(loading).not.toHaveBeenCalled();
    view.input.value = { ...base, data: [], columns: renderedColumns, emptyContent: { render: () => undefined } }; await nextTick();
    expect(view.host.querySelector('[data-testid="data-table-empty-state"]')?.textContent).toBe('No rows');
    expect(empty).not.toHaveBeenCalled();
    expect(errors).toEqual([]);
  });

  it('evaluates format with current component payload only when the selected path consumes the default', async () => {
    const seen: Array<{ name: string; value: number; selected: number }> = [];
    const format = vi.fn(({ row, column, selection, value }) => {
      expect(column.id).toBe('score');
      expect(column.definition.field).toBe('score');
      seen.push({ name: row.data.name, value, selected: selection.selectedRowCount });
      return h('span', `Formatted ${value}`);
    });
    const slot = vi.fn(({ DefaultContent }) => h(DefaultContent));
    const view = await mountTable({ ...base, columns: [{ field: 'score', label: 'Score',
      cell: { format, render: () => 'Custom' } }] }, {}, { cell: slot });
    expect(format).not.toHaveBeenCalled(); expect(slot).not.toHaveBeenCalled();
    view.input.value = { ...base, columns: [{ field: 'score', label: 'Score', cell: { format, render: () => undefined } }] };
    await nextTick();
    expect(format).toHaveBeenCalledTimes(3); expect(slot).not.toHaveBeenCalled();
    expect(seen).toEqual(data.map(row => ({ name: row.name, value: row.score, selected: 0 })));
    view.input.value = { ...base, columns: [{ field: 'score', label: 'Score', cell: { format } }] };
    await nextTick();
    expect(slot).toHaveBeenCalledTimes(3); expect(format).toHaveBeenCalledTimes(6);
    expect(errors).toEqual([]);
  });

  it('reacts to slot changes, reports unsupported attrs/slots on updates, and supports basic keyboard selection', async () => {
    const view = await mountTable();
    const td = view.host.querySelector('tbody td')!;
    td.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await nextTick();
    expect(view.table.value!.getSelection().rowIds).toEqual(['a']);
    view.slots.value = { cell: () => 'Changed slot' }; await nextTick();
    expect(view.host.querySelector('tbody td')?.textContent).toBe('Changed slot');
    view.attrs.value = { unsupportedMode: true }; await nextTick();
    expect(errors.some(error => String(error).includes('Unsupported Vue Table option'))).toBe(true);
    view.attrs.value = {}; view.slots.value = { 'row-detail': () => 'Unsupported' }; await nextTick();
    expect(errors.some(error => String(error).includes('Unsupported Vue Table slot'))).toBe(true);
  });

  it('isolates two tables and clears retained bridge data on unmount', async () => {
    const first = ref<CominsTableRef<Row>>(), second = ref<CominsTableRef<Row>>();
    host = document.createElement('div'); document.body.append(host);
    app = createApp({ setup: () => () => h('div', [h(CominsTable<Row>, { ...base, ref: first }), h(CominsTable<Row>, { ...base, ref: second })]) });
    app.mount(host); await nextTick();
    const retained = first.value!;
    retained.setSortState({ columnId: 'score', direction: 'asc' }); retained.setSelectedRow(0); await nextTick();
    expect(retained.getSelectedRows()).toEqual([data[1]]);
    expect(second.value!.getSelection().rowIds).toEqual([]); expect(second.value!.getSortModel()).toEqual([]);
    app.unmount(); app = undefined;
    expect(retained.getSelectedRows()).toEqual([]);
    expect(() => retained.setSelectedRow(0)).toThrow('disposed');
  });
  it('renders Core layout order/visibility and synchronizes both table widths without echoing data', async () => {
    const layout = vi.fn(), changeData = vi.fn();
    const view = await mountTable(base, { onChangeColumnLayout: layout, onChangeData: changeData });
    view.table.value!.setColumnLayout({ order: ['name', 'score'], columns: { name: { width: 220 }, score: { width: 140, hidden: true } } });
    await nextTick();
    expect([...view.host.querySelectorAll('th')].map(cell => cell.dataset.cominsColumnId)).toEqual(['name']);
    expect([...view.host.querySelectorAll('tbody tr:first-child td')].map(cell => cell.textContent)).toEqual(['Alpha']);
    expect([...view.host.querySelectorAll('table')].map(table => table.style.width)).toEqual(['220px', '220px']);
    expect(layout).toHaveBeenCalledTimes(1);
    expect(changeData).not.toHaveBeenCalled();
    view.table.value!.setColumnLayout({ order: ['name', 'score'], columns: { name: { width: 220 }, score: { width: 140 } } });
    await nextTick();
    expect([...view.host.querySelectorAll('th')].map(cell => cell.dataset.cominsColumnId)).toEqual(['name', 'score']);
    expect([...view.host.querySelectorAll('table')].map(table => table.style.width)).toEqual(['360px', '360px']);
    expect(errors).toEqual([]);
  });

  it('resizes through shared constraints and stops pointer listeners on cancellation and unmount', async () => {
    const view = await mountTable({ ...base, columns: [{ field: 'score', label: 'Score', width: 120, minWidth: 100, maxWidth: 180 }, columns[1]!] });
    const pointer = (type: string, x: number, id = 7) => {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, button: 0 });
      Object.defineProperties(event, { pointerId: { value: id }, pointerType: { value: 'mouse' } });
      return event;
    };
    view.host.querySelector('[data-testid="resize-score"]')!.dispatchEvent(pointer('pointerdown', 100));
    window.dispatchEvent(pointer('pointermove', 400, 8));
    expect(view.table.value!.getColumnLayout().columns.score!.width).toBe(120);
    window.dispatchEvent(pointer('pointermove', 400));
    expect(view.table.value!.getColumnLayout().columns.score!.width).toBe(180);
    window.dispatchEvent(pointer('pointermove', -100));
    expect(view.table.value!.getColumnLayout().columns.score!.width).toBe(100);
    window.dispatchEvent(pointer('pointercancel', 100));
    window.dispatchEvent(pointer('pointermove', 400));
    expect(view.table.value!.getColumnLayout().columns.score!.width).toBe(100);
    view.host.querySelector('[data-testid="resize-score"]')!.dispatchEvent(pointer('pointerdown', 100));
    app!.unmount(); app = undefined;
    window.dispatchEvent(pointer('pointermove', 400));
    expect(errors).toEqual([]);
  });

  it('moves columns using pointer intent, suppresses sorting, and respects Core locked positions', async () => {
    const view = await mountTable(base);
    const cells = [...view.host.querySelectorAll<HTMLElement>('th')];
    cells.forEach((cell, index) => vi.spyOn(cell, 'getBoundingClientRect').mockReturnValue({ left: index * 160, right: (index + 1) * 160, top: 0, bottom: 40 } as DOMRect));
    const pointer = (type: string, x: number) => {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: 20, button: 0 });
      Object.defineProperties(event, { pointerId: { value: 1 }, pointerType: { value: 'mouse' } });
      return event;
    };
    cells[0]!.dispatchEvent(pointer('pointerdown', 50));
    window.dispatchEvent(pointer('pointermove', 200));
    window.dispatchEvent(pointer('pointerup', 200));
    click(cells[0]!);
    expect(view.table.value!.getColumnLayout().order).toEqual(['name', 'score']);
    expect(view.table.value!.getSortModel()).toEqual([]);
    await nextTick();
    view.input.value = { ...base, columns: [{ ...columns[0]!, lockPosition: true }, columns[1]!] };
    await nextTick();
    const locked = view.host.querySelector<HTMLElement>('th[data-comins-column-id="score"]')!;
    expect(locked.querySelector('.comins-column-move-handle')).toBeNull();
    const lockedOrder = view.table.value!.getColumnLayout().order;
    locked.dispatchEvent(pointer('pointerdown', 200));
    window.dispatchEvent(pointer('pointermove', 50)); window.dispatchEvent(pointer('pointerup', 50));
    expect(view.table.value!.getColumnLayout().order).toEqual(lockedOrder);
    expect(errors).toEqual([]);
  });

  it('cancels touch intent on motion and activates a held header without leaking timers', async () => {
    vi.useFakeTimers();
    try {
      const view = await mountTable(base);
      const cells = [...view.host.querySelectorAll<HTMLElement>('th')];
      cells.forEach((cell, index) => vi.spyOn(cell, 'getBoundingClientRect').mockReturnValue({ left: index * 160, right: (index + 1) * 160, top: 0, bottom: 40 } as DOMRect));
      const pointer = (type: string, x: number) => {
        const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: 20, button: 0 });
        Object.defineProperties(event, { pointerId: { value: 3 }, pointerType: { value: 'touch' } });
        return event;
      };
      cells[0]!.dispatchEvent(pointer('pointerdown', 50));
      window.dispatchEvent(pointer('pointermove', 65));
      vi.advanceTimersByTime(1100);
      window.dispatchEvent(pointer('pointerup', 200));
      expect(view.table.value!.getColumnLayout().order).toEqual(['score', 'name']);
      cells[0]!.dispatchEvent(pointer('pointerdown', 50));
      vi.advanceTimersByTime(1000);
      window.dispatchEvent(pointer('pointermove', 200)); window.dispatchEvent(pointer('pointerup', 200));
      expect(view.table.value!.getColumnLayout().order).toEqual(['name', 'score']);
      cells[0]!.dispatchEvent(pointer('pointerdown', 50));
      app!.unmount(); app = undefined;
      vi.advanceTimersByTime(1100);
      expect(errors).toEqual([]);
      expect(vi.getTimerCount()).toBe(0);
    } finally { vi.useRealTimers(); }
  });

  it('keeps sort suppressed until pointer release after Escape cancels a header drag', async () => {
    vi.useFakeTimers();
    try {
      const view = await mountTable(base);
      const cell = view.host.querySelector<HTMLElement>('th')!;
      const pointer = (type: string, x: number) => {
        const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: 20, button: 0 });
        Object.defineProperties(event, { pointerId: { value: 9 }, pointerType: { value: 'mouse' } });
        return event;
      };
      cell.dispatchEvent(pointer('pointerdown', 50));
      window.dispatchEvent(pointer('pointermove', 100));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
      vi.advanceTimersByTime(100);
      window.dispatchEvent(pointer('pointerup', 50));
      click(cell);
      expect(view.table.value!.getSortModel()).toEqual([]);
      vi.runOnlyPendingTimers();
      click(cell);
      expect(view.table.value!.getSortState()?.direction).toBe('asc');
    } finally { vi.useRealTimers(); }
  });

  it('renders grouped/standalone spans, keeps rich labels in Vue and restores hidden groups', async () => {
    const action = vi.fn();
    const view = await mountTable({ ...base, columns: [...columns, { field: 'id', label: 'ID' }],
      columnGroups: [{ id: 'pair', children: ['score', 'name'], label: h('button', { onClick: action }, 'Rich pair') }] });
    const group = view.host.querySelector<HTMLTableCellElement>('th[data-comins-group-id="pair"]')!;
    expect(group.colSpan).toBe(2);
    expect(view.host.querySelector<HTMLTableCellElement>('th[data-comins-column-id="id"]')!.rowSpan).toBe(2);
    expect(view.host.querySelectorAll('thead tr')).toHaveLength(2);
    click(group.querySelector('button')!); expect(action).toHaveBeenCalledTimes(1);
    expect(view.table.value!.getSortModel()).toEqual([]);
    click(view.host.querySelector('th[data-comins-column-id="score"] button')!); await nextTick();
    expect(view.host.querySelector('tbody td')!.textContent).toBe('1');
    const layout = view.table.value!.getColumnLayout();
    view.table.value!.setColumnLayout({ ...layout, groups: { pair: { hidden: true } } }); await nextTick();
    expect(view.host.querySelectorAll('th')).toHaveLength(1);
    expect(view.host.querySelectorAll('tbody tr:first-child td')).toHaveLength(1);
    view.table.value!.setColumnLayout(layout); await nextTick();
    expect(view.host.querySelectorAll('th')).toHaveLength(4);
    expect(view.host.querySelectorAll('tbody tr:first-child td')).toHaveLength(3);
    expect(errors).toEqual([]);
  });

  it('resizes grouped children at fixed total width and moves a complete group as one block', async () => {
    const view = await mountTable({ ...base, columns: [{ ...columns[0]!, width: 120, minWidth: 100, maxWidth: 180 },
      { ...columns[1]!, width: 180 }, { field: 'id', label: 'ID', width: 100 }],
      columnGroups: [{ id: 'pair', label: 'Pair', children: ['score', 'name'] }] });
    const pointer = (type: string, x: number, y = 60) => {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 });
      Object.defineProperties(event, { pointerId: { value: 1 }, pointerType: { value: 'mouse' } }); return event;
    };
    const cells = [...view.host.querySelectorAll<HTMLElement>('th[data-comins-column-id]')];
    for (const cell of cells) {
      const id = cell.dataset.cominsColumnId;
      const left = id === 'score' ? 0 : id === 'name' ? 120 : 300;
      const width = id === 'score' ? 120 : id === 'name' ? 180 : 100;
      vi.spyOn(cell, 'getBoundingClientRect').mockReturnValue({ left, right: left + width, width, top: 0, bottom: 80 } as DOMRect);
    }
    view.host.querySelector('[data-testid="resize-score"]')!.dispatchEvent(pointer('pointerdown', 120));
    window.dispatchEvent(pointer('pointermove', 150)); window.dispatchEvent(pointer('pointerup', 150));
    const resized = view.table.value!.getColumnLayout();
    expect(resized.columns.score!.width).toBe(150);
    expect(resized.columns.name!.width).toBe(150);
    const group = view.host.querySelector<HTMLElement>('th[data-comins-group-id="pair"]')!;
    vi.spyOn(group, 'getBoundingClientRect').mockReturnValue({ left: 0, right: 300, width: 300, top: 0, bottom: 40 } as DOMRect);
    view.host.querySelector('[data-testid="resize-group-pair"]')!.dispatchEvent(pointer('pointerdown', 300, 20));
    window.dispatchEvent(pointer('pointermove', 350, 20)); await nextTick();
    window.dispatchEvent(pointer('pointermove', 400, 20)); window.dispatchEvent(pointer('pointerup', 400, 20));
    const grown = view.table.value!.getColumnLayout();
    expect(grown.columns.score!.width! + grown.columns.name!.width!).toBeCloseTo(400);
    expect(grown.columns.score!.width!).toBeLessThanOrEqual(180);
    view.host.querySelector('[data-testid="group-move-handle-pair"]')!.dispatchEvent(pointer('pointerdown', 10, 20));
    window.dispatchEvent(pointer('pointermove', 350, 20)); window.dispatchEvent(pointer('pointerup', 350, 20));
    expect(view.table.value!.getColumnLayout().order).toEqual(['id', 'score', 'name']);
    expect(errors).toEqual([]);
  });

  it('projects pinned offsets and boundaries on both header and body and locks declared pin movement', async () => {
    const size = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(600);
    try {
      const view = await mountTable({ ...base, columns: [
        { field: 'score', label: 'Score', width: 100, pinned: 'left' },
        { field: 'name', label: 'Name', width: 120, pinned: 'left' },
        { field: 'id', id: 'middle', label: 'Middle', width: 400 },
        { field: 'id', label: 'ID', width: 100, pinned: 'right' },
      ] });
      for (const tag of ['th', 'td']) {
        const left = view.host.querySelector<HTMLElement>(`${tag}[data-comins-column-id="name"]`)!;
        expect(left.style.position).toBe('sticky'); expect(left.style.left).toBe('100px');
        expect(left.dataset.cominsPinBoundary).toBe('true');
        expect(view.host.querySelector<HTMLElement>(`${tag}[data-comins-column-id="id"]`)!.style.right).toBe('0px');
      }
      expect(view.host.querySelector('[data-testid="column-move-handle-score"]')).toBeNull();
      const layout = view.table.value!.getColumnLayout();
      layout.columns.name!.pinned = undefined;
      view.table.value!.setColumnLayout(layout); await nextTick();
      expect(view.host.querySelector('th[data-comins-column-id="name"]')!.getAttribute('data-comins-pinned')).toBeNull();
      expect(view.host.querySelector('[data-testid="column-move-handle-name"]')).not.toBeNull();
      expect(errors).toEqual([]);
    } finally { size.mockRestore(); }
  });

  it('demotes pins in a narrow viewport without changing saved intent', async () => {
    const size = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(100);
    try {
      const view = await mountTable({ ...base, columns: [
        { field: 'score', label: 'Score', width: 100, pinned: 'left' },
        { field: 'name', label: 'Name', width: 160 },
        { field: 'id', label: 'ID', width: 100, pinned: 'right' },
      ] });
      expect(view.host.querySelectorAll('[data-comins-pinned]')).toHaveLength(0);
      expect(view.table.value!.getColumnLayout().columns.score!.pinned).toBe('left');
      expect(view.table.value!.getColumnLayout().columns.id!.pinned).toBe('right');
      expect(view.host.querySelector('[data-testid="column-move-handle-score"]')).toBeNull();
      expect(errors).toEqual([]);
    } finally { size.mockRestore(); }
  });

  it('pins groups atomically, ignores child pin intent inside a group and caps resize at center budget', async () => {
    const size = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(600);
    try {
      const view = await mountTable({ ...base, columns: [
        { field: 'score', label: 'Score', width: 100, pinned: 'right' },
        { field: 'name', label: 'Name', width: 120 },
        { field: 'id', id: 'middle', label: 'Middle', width: 400 },
        { field: 'id', label: 'ID', width: 100, pinned: 'right' },
      ], columnGroups: [{ id: 'pair', label: 'Pair', children: ['score', 'name'], pinned: 'left' }] });
      const group = view.host.querySelector<HTMLElement>('th[data-comins-group-id="pair"]')!;
      expect(group.dataset.cominsPinned).toBe('left'); expect(group.style.left).toBe('0px');
      expect(view.host.querySelector('th[data-comins-column-id="score"]')!.getAttribute('data-comins-pinned')).toBe('left');
      expect(view.host.querySelector('[data-testid="group-move-handle-pair"]')).toBeNull();
      expect(view.host.querySelector('[data-testid="column-move-handle-score"]')).not.toBeNull();
      const pointer = (type: string, x: number) => {
        const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: 20, button: 0 });
        Object.defineProperties(event, { pointerId: { value: 1 }, pointerType: { value: 'mouse' } }); return event;
      };
      view.host.querySelector('[data-testid="resize-group-pair"]')!.dispatchEvent(pointer('pointerdown', 220));
      window.dispatchEvent(pointer('pointermove', 1400)); window.dispatchEvent(pointer('pointerup', 1400));
      const layout = view.table.value!.getColumnLayout();
      expect(layout.columns.score!.width! + layout.columns.name!.width!).toBeCloseTo(452);
      expect(layout.groups!.pair!.pinned).toBe('left');
      layout.groups!.pair!.pinned = 'right'; layout.columns.id!.pinned = 'left';
      view.table.value!.setColumnLayout(layout); await nextTick();
      expect(group.style.right).toBe('0px');
      expect(group.dataset.cominsPinned).toBe('right');
      const score = view.host.querySelector<HTMLElement>('th[data-comins-column-id="score"]')!;
      expect(Number.parseFloat(score.style.right)).toBeCloseTo(layout.columns.name!.width!);
      expect(errors).toEqual([]);
    } finally { size.mockRestore(); }
  });

});


describe('Vue cell selection through Core', () => {
  it('selects and toggles typed cells atomically, and keeps native controls independent', async () => {
    const changed = vi.fn();
    const view = await mountTable(base, { onChangeSelection: changed }, { cell: payload => payload.column.id === 'name' ? h('input', { value: payload.value }) : String(payload.value) });
    const cells = view.host.querySelectorAll('tbody td');
    click(cells[0]!); await nextTick();
    expect(changed).toHaveBeenCalledTimes(1);
    expect(view.table.value!.getSelectedCells()).toEqual([{ rowId: 'a', columnId: 'score', value: 3 }]);
    click(cells[2]!, { ctrlKey: true });
    expect(view.table.value!.getSelectedCells()).toHaveLength(2);
    click(cells[0]!, { metaKey: true });
    expect(view.table.value!.getSelectedCells()).toEqual([{ rowId: 'b', columnId: 'score', value: 1 }]);
    click(cells[1]!.querySelector('input')!);
    expect(view.table.value!.getSelectedCells()).toHaveLength(1);
    view.input.value = { ...base, cellSelection: false }; await nextTick();
    click(cells[4]!);
    await nextTick();
    expect(view.table.value!.getSelection().rowIds).toEqual(['c']);
    expect(view.table.value!.getSelectedCells()).toHaveLength(1);
    expect(view.host.querySelectorAll('td[data-selected="true"]')).toHaveLength(0);
  });

  it('uses sorted visible order for Shift rectangles and values, preserves typed IDs and snapshots', async () => {
    const typed: Row[] = [{ id: 1, score: 3, name: 'N' }, { id: '1', score: 1, name: 'S' }, { id: 'z', score: 2, name: 'Z' }];
    const view = await mountTable({ ...base, data: typed });
    const api = view.table.value!;
    api.setSortState({ columnId: 'score', direction: 'asc' }); await nextTick();
    const cells = view.host.querySelectorAll('tbody td');
    click(cells[0]!); click(cells[5]!, { shiftKey: true }); await nextTick();
    expect(api.getSelectedCells().map(cell => [cell.rowId, cell.columnId, cell.value])).toEqual([
      ['1', 'score', 1], ['1', 'name', 'S'], ['z', 'score', 2], ['z', 'name', 'Z'], [1, 'score', 3], [1, 'name', 'N'],
    ]);
    expect(view.host.querySelectorAll('[data-range-selected="true"]')).toHaveLength(6);
    const snapshot = api.getSelectedCells(); snapshot[0]!.columnId = 'invalid';
    expect(api.getSelectedCells()[0]!.columnId).toBe('score');
    const layout = api.getColumnLayout(); layout.columns.name = { hidden: true }; api.setColumnLayout(layout); await nextTick();
    expect(api.getSelectedCells().every(cell => cell.columnId !== 'name')).toBe(true);
    view.input.value = { ...base, data: typed.slice(1) }; await nextTick();
    expect(api.getSelectedCells().some(cell => cell.rowId === 1)).toBe(false);
  });

  it('supports Enter/Space selection without intercepting nested editors or native Tab', async () => {
    const view = await mountTable(base);
    const cells = view.host.querySelectorAll('tbody td');
    const key = (element: Element, name: string, shiftKey = false) => {
      const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, shiftKey }); element.dispatchEvent(event); return event;
    };
    expect(key(cells[0]!, 'Enter').defaultPrevented).toBe(true);
    key(cells[3]!, ' ', true); await nextTick();
    expect(view.table.value!.getSelectedCells()).toHaveLength(4);
    expect(key(cells[3]!, 'Tab').defaultPrevented).toBe(false);
    expect(key(cells[3]!, 'ArrowDown').defaultPrevented).toBe(false);
  });

  it('owns a pointer range, suppresses trailing click and releases listeners on cancellation/replacement/unmount', async () => {
    const view = await mountTable(base);
    const cells = view.host.querySelectorAll('tbody td');
    const originalPoint = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
    const point = vi.fn().mockReturnValue(cells[5]!);
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: point });
    const pointer = (target: EventTarget, type: string, id = 7) => target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, buttons: 1, pointerId: id, clientX: 10, clientY: 10 }));
    try {
      pointer(cells[0]!, 'pointerdown'); pointer(window, 'pointermove', 8);
      expect(view.table.value!.getSelection().range).toBeNull();
      pointer(window, 'pointermove'); pointer(window, 'pointerup'); click(cells[5]!); await nextTick();
      expect(view.table.value!.getSelectedCells()).toHaveLength(6);
      pointer(cells[0]!, 'pointerdown'); pointer(window, 'pointercancel');
      point.mockReturnValue(cells[2]!); pointer(window, 'pointermove');
      expect(view.table.value!.getSelectedCells()).toHaveLength(6);
      pointer(cells[0]!, 'pointerdown'); view.input.value = { ...base, data: [...data] }; await nextTick();
      pointer(window, 'pointermove'); expect(view.table.value!.getSelectedCells()).toHaveLength(6);
      pointer(cells[0]!, 'pointerdown'); app!.unmount(); app = undefined;
      pointer(window, 'pointermove'); expect(errors).toEqual([]);
    } finally { if (originalPoint) Object.defineProperty(document, 'elementFromPoint', originalPoint); else Reflect.deleteProperty(document, 'elementFromPoint'); }
  });
});


describe('Vue clipboard bridge', () => {
  function clipboard(target: Element, type: 'copy' | 'paste', text = '', types = ['text/plain']) {
    const values = new Map<string, string>([['text/plain', text]]);
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', { value: { types, getData: (key: string) => values.get(key) ?? '', setData: (key: string, value: string) => values.set(key, value) } });
    target.dispatchEvent(event);
    return { event, values };
  }
  it('writes native plain text, preserves holes and guards, and leaves nested editor copy alone', async () => {
    const view = await mountTable({ ...base, clipboard: true, rowSelectionOnClick: false,
      columns: [{ field: 'score', label: 'Score' }, { field: 'name', label: 'Name', cell: { props: { copyable: false }, render: ({ value }) => h('input', { value }) } }] });
    const cells = view.host.querySelectorAll('tbody td');
    click(cells[0]!); click(cells[3]!, { ctrlKey: true });
    const copied = clipboard(cells[0]!, 'copy');
    expect(copied.event.defaultPrevented).toBe(true);
    expect(copied.values.get('text/plain')).toBe('3\t\n\t');
    expect(clipboard(cells[1]!.querySelector('input')!, 'copy').event.defaultPrevented).toBe(false);
    view.input.value = { ...base, clipboard: false }; await nextTick();
    expect(clipboard(cells[0]!, 'copy').event.defaultPrevented).toBe(false);
  });

  it('pastes parsed TSV from the sorted rectangle corner atomically and exposes Vue payloads', async () => {
    const changed = vi.fn(), parser = vi.fn(({ text }: { text: string }) => Number(text));
    const guard = vi.fn(() => true);
    const view = await mountTable({ ...base, clipboardPaste: true, rowSelectionOnClick: false,
      columns: [{ field: 'score', label: h('b', 'Rich'), sort: true, cell: { parseClipboard: parser, props: { pasteable: guard } } }, { field: 'name', label: 'Name' }] }, { onChangeData: changed });
    view.table.value!.setSortState({ columnId: 'score', direction: 'desc' }); await nextTick();
    const cells = view.host.querySelectorAll('tbody td');
    click(cells[3]!); click(cells[0]!, { shiftKey: true });
    const pasted = clipboard(cells[0]!, 'paste', '10\tX\n20\tY'); await nextTick();
    expect(pasted.event.defaultPrevented).toBe(true);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(changed.mock.calls[0][0]).toEqual([{ id: 'a', score: 10, name: 'X' }, data[1], { id: 'c', score: 20, name: 'Y' }]);
    expect(parser.mock.calls[0][0]).toMatchObject({ row: { id: 'a', dataIndex: 0, index: 0 }, column: { id: 'score', index: 0 }, value: 3, text: '10' });
    expect(guard.mock.calls[1][0]).toMatchObject({ row: { id: 'c', dataIndex: 2, index: 1 } });
    expect(parser.mock.calls[0][0].column.label).toEqual(view.input.value.columns[0]!.label);
    expect(data[0]!.score).toBe(3);
  });

  it('reports parser failure with no partial data change and protects guarded/read-only/editor destinations', async () => {
    const changed = vi.fn(), error = vi.fn();
    const view = await mountTable({ ...base, clipboardPaste: true,
      columns: [{ field: 'score', label: 'Score', cell: { parseClipboard: ({ text }) => { if (text === 'bad') throw new Error('Invalid number'); return Number(text); } } },
        { field: 'name', label: 'Name', cell: { props: { pasteable: false }, render: ({ value }) => h('input', { value }) } }] }, { onChangeData: changed, onClipboardError: error });
    const cell = view.host.querySelector('tbody td')!;
    clipboard(cell, 'paste', '10\nbad');
    expect(changed).not.toHaveBeenCalled(); expect(error).toHaveBeenCalledTimes(1);
    expect(view.table.value!.getSelectedCells()).toEqual([]);
    expect(view.host.querySelector('tbody td')!.textContent).toBe('3');
    expect(clipboard(view.host.querySelector('tbody input')!, 'paste', 'changed').event.defaultPrevented).toBe(false);
    expect(clipboard(cell, 'paste', 'ignored', ['text/html']).event.defaultPrevented).toBe(false);
    view.attrs.value = { onClipboardError: error }; await nextTick();
    expect(clipboard(cell, 'paste', '99').event.defaultPrevented).toBe(false);
    expect(view.host.querySelector('tbody td')!.textContent).toBe('3');
  });

  it('copies through the async public API and reports denied permission exactly once', async () => {
    const descriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    const writeText = vi.fn().mockResolvedValue(undefined), error = vi.fn();
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    try {
      const view = await mountTable({ ...base, rowSelectionOnClick: false }, { onClipboardError: error });
      expect(await view.table.value!.copySelection()).toBeNull();
      click(view.host.querySelector('tbody td')!);
      expect(await view.table.value!.copySelection('cells')).toBe('3');
      expect(writeText).toHaveBeenCalledWith('3');
      writeText.mockRejectedValueOnce(new Error('Denied'));
      await expect(view.table.value!.copySelection()).rejects.toThrow('Denied');
      expect(error).toHaveBeenCalledTimes(1);
    } finally { if (descriptor) Object.defineProperty(navigator, 'clipboard', descriptor); else Reflect.deleteProperty(navigator, 'clipboard'); }
  });
});

describe('Vue context menu event bridge', () => {
  function context(element: Element) {
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 25, clientY: 40 });
    element.dispatchEvent(event); return event;
  }
  it('keeps selected rows and ranges, notifies before callbacks, and gives the cell callback event ownership', async () => {
    const row = vi.fn(), cell = vi.fn(), changed = vi.fn();
    const view = await mountTable(base, { onContextMenuCell: cell, onContextMenuRow: row, onChangeSelection: changed });
    const api = view.table.value!;
    api.setSelectedRows([0, 1]); await nextTick();
    const cells = view.host.querySelectorAll('tbody td');
    click(cells[0]!); click(cells[3]!, { shiftKey: true });
    api.setSelectedRows([0, 1]); changed.mockClear();
    context(cells[0]!);
    expect(api.getSelectedCells()).toHaveLength(4);
    expect(api.getSelection().rowIds).toEqual(['a', 'b']);
    expect(changed).not.toHaveBeenCalled(); expect(cell).toHaveBeenCalledTimes(1); expect(row).not.toHaveBeenCalled();
    context(cells[4]!);
    expect(api.getSelection().rowIds).toEqual(['c']);
    expect(api.getSelectedCells()).toEqual([{ rowId: 'c', columnId: 'score', value: 2 }]);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(cell.mock.calls[1][0]).toMatchObject({ index: 2, row: { id: 'c', dataIndex: 2 }, column: { id: 'score', index: 0 }, value: 2 });
    expect(cell.mock.calls[1][0].event).toBeInstanceOf(MouseEvent);
  });
  it('falls through to row callbacks without repeating selection and preserves native control menus', async () => {
    const row = vi.fn(), changed = vi.fn();
    const view = await mountTable(base, { onContextMenuRow: row, onChangeSelection: changed }, { cell: payload => payload.column.id === 'name' ? h('input', { value: payload.value }) : String(payload.value) });
    context(view.host.querySelector('tbody td')!);
    expect(row).toHaveBeenCalledTimes(1); expect(changed).toHaveBeenCalledTimes(1);
    const native = context(view.host.querySelector('tbody input')!);
    expect(native.defaultPrevented).toBe(false);
    expect(row).toHaveBeenCalledTimes(1); expect(changed).toHaveBeenCalledTimes(1);
    view.input.value = { ...base, cellSelection: false, rowSelectionOnClick: false }; await nextTick();
    context(view.host.querySelectorAll('tbody td')[4]!);
    expect(view.table.value!.getSelection().rowIds).toEqual(['a']);
    expect(row).toHaveBeenCalledTimes(2);
  });
  it('supports keyboard context requests with sorted typed coordinates and honors native prevention', async () => {
    const cell = vi.fn();
    const view = await mountTable({ ...base, data: [{ id: 1, name: 'Number', score: 2 }, { id: '1', name: 'String', score: 1 }] }, { onContextMenuCell: cell });
    view.table.value!.setSortState({ columnId: 'score', direction: 'asc' }); await nextTick();
    const target = view.host.querySelector('tbody td')!;
    const event = new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true, cancelable: true }); target.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(cell.mock.calls[0][0]).toMatchObject({ index: 0, row: { id: '1', dataIndex: 1, index: 0 }, value: 1 });
    const prevented = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); prevented.preventDefault(); target.dispatchEvent(prevented);
    expect(cell).toHaveBeenCalledTimes(1);
    view.attrs.value = {}; await nextTick();
    const native = new KeyboardEvent('keydown', { key: 'ContextMenu', bubbles: true, cancelable: true }); target.dispatchEvent(native);
    expect(native.defaultPrevented).toBe(false);
  });
});

describe('Vue built-in components', () => {
  it('keeps Input draft across sorted keyed moves and commits once on Enter/Blur with native payloads', async () => {
    const commit = vi.fn(), value = vi.fn();
    const cols: CominsTableColumn<Row>[] = [columns[0]!, { field: 'name', label: 'Name', cell: { components: [{ id: 'editor', type: 'input', props: payload => ({ value: payload.value, 'aria-label': 'Name editor' }), onChange: commit, onValueChange: value }] } }];
    const view = await mountTable({ ...base, columns: cols });
    expect(view.host.querySelector('tbody input')).toBeNull();
    view.table.value!.setSelectedRow(0); await nextTick();
    const input = view.host.querySelector<HTMLInputElement>('tbody input')!;
    input.focus(); input.value = 'Draft'; input.dispatchEvent(new Event('input', { bubbles: true })); await nextTick();
    expect(value).not.toHaveBeenCalled(); expect(data[0]!.name).toBe('Alpha');
    view.table.value!.setSortState({ columnId: 'score', direction: 'asc' }); await nextTick();
    expect(view.host.querySelector('tbody input')).toBe(input); expect(input.value).toBe('Draft'); expect(document.activeElement).toBe(input);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true }));
    expect(value).not.toHaveBeenCalled();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await nextTick();
    expect(value).toHaveBeenCalledTimes(1); expect(commit).toHaveBeenCalledTimes(1);
    expect(commit.mock.calls[0][0].event).toBeInstanceOf(KeyboardEvent);
    expect(value.mock.calls[0][0]).toMatchObject({ row: { id: 'a', dataIndex: 0, index: 2 }, value: 'Draft' });
    view.input.value = { ...base, columns: cols, data: data.map(row => row.id === 'a' ? { ...row, name: 'Server' } : row) }; await nextTick();
    expect(input.value).toBe('Server');
    input.focus(); input.value = 'Blur'; input.dispatchEvent(new Event('input', { bubbles: true })); input.blur(); await nextTick();
    expect(value).toHaveBeenCalledTimes(2); expect(commit.mock.calls[1][0].event).toBeInstanceOf(FocusEvent);
    view.table.value!.setSelectedRows([0, 1]); await nextTick(); expect(view.host.querySelector('tbody input')).toBeNull();
  });

  it('isolates Button, Checkbox and Toggle events and reflects controlled checked changes', async () => {
    const button = vi.fn(), checked = vi.fn(), toggle = vi.fn(), row = vi.fn(), cell = vi.fn();
    const make = (disabled = false): CominsTableColumn<Row>[] => [{ field: 'name', label: 'Name', cell: { components: [
      { type: 'button', props: { children: h('b', 'Action'), disabled }, onClick: button },
      { type: 'checkbox', props: { checked: disabled, disabled, 'aria-label': 'Check' }, onCheckedChange: checked },
      { type: 'toggle', props: { children: 'OFF', checked: disabled, disabled, 'aria-label': 'Toggle' }, onCheckedChange: toggle },
    ] } }];
    const view = await mountTable({ ...base, columns: make() }, { onClickRow: row, onClickCell: cell });
    const first = view.host.querySelector('tbody tr')!;
    click(first.querySelector('button')!); await nextTick();
    expect(button).toHaveBeenCalledTimes(1); expect(button.mock.calls[0][0].event).toBeInstanceOf(MouseEvent);
    first.querySelector<HTMLInputElement>('input')!.click(); await nextTick();
    expect(checked.mock.calls[0][0]).toMatchObject({ row: { id: 'a' }, value: 'Alpha', checked: true });
    const toggler = first.querySelectorAll('button')[1]!; click(toggler); await nextTick();
    expect(toggler.getAttribute('aria-pressed')).toBe('true'); expect(toggler.textContent).toBe('ON'); expect(toggle).toHaveBeenCalledTimes(1);
    expect(row).not.toHaveBeenCalled(); expect(cell).not.toHaveBeenCalled(); expect(view.table.value!.getSelection().rowIds).toEqual([]);
    view.input.value = { ...base, columns: make(true) }; await nextTick();
    click(first.querySelector('button')!); expect(button).toHaveBeenCalledTimes(1);
    expect(first.querySelector<HTMLInputElement>('input')!.checked).toBe(true);
    view.input.value = { ...base, columns: make() }; await nextTick();
    expect(first.querySelector<HTMLInputElement>('input')!.checked).toBe(false);
  });

  it('renders Radio and selection-gated Select with unique row groups, callbacks and disabled options', async () => {
    const value = vi.fn();
    const cols: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Choice', cell: { components: [
      { type: 'radio', options: [{ label: 'Alpha', value: 'Alpha' }, { label: 'Beta', value: 'Beta' }], onValueChange: value },
      { type: 'select', options: [{ label: 'Alpha', value: 'Alpha' }, { label: 'Beta', value: 'Beta' }, { label: 'Blocked', value: 'blocked', disabled: true }], onValueChange: value },
    ] } }];
    const view = await mountTable({ ...base, columns: cols });
    const radios = view.host.querySelectorAll<HTMLInputElement>('input[type="radio"]');
    expect(radios[0]!.name).not.toBe(radios[2]!.name); expect(radios[0]!.checked).toBe(true); expect(radios[3]!.checked).toBe(true);
    radios[1]!.click(); expect(value.mock.calls[0][0]).toMatchObject({ row: { id: 'a' }, value: 'Beta' });
    expect(view.host.querySelector('select')).toBeNull();
    view.table.value!.setSelectedRow(0); await nextTick();
    const select = view.host.querySelector<HTMLSelectElement>('select')!;
    expect(select.value).toBe('Alpha'); expect(select.options[2]!.disabled).toBe(true);
    select.value = 'Beta'; select.dispatchEvent(new Event('change', { bubbles: true }));
    expect(value.mock.calls[1][0]).toMatchObject({ row: { id: 'a' }, value: 'Beta' });
  });

  it('supports Header placement and Progress while preserving renderer/default/slot precedence', async () => {
    const header = vi.fn();
    const cols: CominsTableColumn<Row>[] = [{ field: 'score', label: 'Score', sort: true,
      header: { components: [{ type: 'button', id: 'head', direction: 'right', align: 'end', props: { children: 'Header action' }, onClick: header }] },
      cell: { components: [{ type: 'progress', props: ({ value }) => ({ value, max: 4, 'aria-label': 'Score progress' }) }] } }];
    const view = await mountTable({ ...base, columns: cols });
    click(view.host.querySelector('thead .comins-table__component-button')!); await nextTick();
    expect(header.mock.calls[0][0]).toMatchObject({ column: { id: 'score' }, sort: { direction: null } }); expect(view.table.value!.getSortModel()).toEqual([]);
    expect(view.host.querySelector('[data-comins-component-id="head"]')?.getAttribute('data-comins-component-direction')).toBe('right');
    const progress = view.host.querySelector('[role="progressbar"]')!;
    expect(progress.getAttribute('aria-valuenow')).toBe('3'); expect(progress.querySelector<HTMLElement>('span')!.style.width).toBe('75%');
    view.input.value = { ...base, columns: [{ ...cols[0]!, cell: { ...cols[0]!.cell, render: () => null } }] }; await nextTick();
    expect(view.host.querySelectorAll('tbody [role="progressbar"]')).toHaveLength(0);
    expect(errors).toEqual([]);
  });
});

it('isolates native Radio groups between independently mounted Vue applications', async () => {
  const cols: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Choice', cell: { components: [{ type: 'radio', options: [{ label: 'A', value: 'Alpha' }, { label: 'B', value: 'Beta' }] }] } }];
  const first = await mountTable({ ...base, columns: cols });
  const otherHost = document.createElement('div'); document.body.append(otherHost);
  const other = createApp({ render: () => h(CominsTable<Row>, { ...base, columns: cols }) });
  try {
    other.mount(otherHost); await nextTick();
    expect(first.host.querySelector<HTMLInputElement>('input[type="radio"]')!.name).not.toBe(otherHost.querySelector<HTMLInputElement>('input[type="radio"]')!.name);
  } finally { other.unmount(); otherHost.remove(); }
});

describe('Vue Header Menu component', () => {
  it('resolves items, preserves native payloads and typed values, and isolates Header sorting', async () => {
    const before = vi.fn(() => true), changed = vi.fn(), selected = vi.fn();
    const view = await mountTable({ ...base, columns: [{ field: 'score', label: 'Score', sort: true, header: { components: [{ type: 'menu',
      props: { children: h('b', 'Actions') }, items: ({ column }) => [{ type: 'label', label: h('em', column.id) }, { label: 'Number', value: 1 }, { type: 'divider' }, { label: 'Disabled', value: false, disabled: true }],
      onBeforeChange: before, onOpenChange: changed, onSelect: selected,
    }] } }] });
    const trigger = view.host.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]')!;
    click(trigger); await nextTick();
    expect(trigger.getAttribute('aria-expanded')).toBe('true'); expect(view.table.value!.getSortModel()).toEqual([]);
    const menu = view.host.querySelector('[role="menu"]')!;
    expect(menu.id).toBe(trigger.getAttribute('aria-controls')); expect(menu.querySelector('em')!.textContent).toBe('score');
    expect(menu.querySelectorAll('[role="separator"]')).toHaveLength(1);
    const buttons = menu.querySelectorAll<HTMLButtonElement>('button');
    expect(buttons[1]!.disabled).toBe(true); click(buttons[1]!); expect(selected).not.toHaveBeenCalled();
    click(buttons[0]!); await nextTick();
    expect(selected.mock.calls[0][0]).toMatchObject({ column: { id: 'score' }, value: 1, item: { value: 1 }, sort: { direction: null } });
    expect(selected.mock.calls[0][0].event).toBeInstanceOf(MouseEvent);
    expect(before.mock.calls.map(([payload]) => payload.open)).toEqual([true, false]);
    expect(changed.mock.calls.map(([payload]) => payload.open)).toEqual([true, false]);
    expect(document.activeElement).toBe(trigger); expect(view.host.querySelector('[role="menu"]')).toBeNull();
  });

  it('honors open/close veto, default prevention and external disabled replacement', async () => {
    let allow = false;
    const changed = vi.fn();
    const make = (disabled = false, prevent = false): CominsTableColumn<Row>[] => [{ field: 'score', label: 'Score', header: { components: [{ type: 'menu',
      items: [{ label: 'Item', value: 'x' }], props: { disabled, onClick: event => { if (prevent) event.preventDefault(); } },
      onBeforeChange: () => allow, onOpenChange: changed,
    }] } }];
    const view = await mountTable({ ...base, columns: make() });
    const trigger = view.host.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]')!;
    click(trigger); await nextTick(); expect(view.host.querySelector('[role="menu"]')).toBeNull(); expect(changed).not.toHaveBeenCalled();
    allow = true; click(trigger); await nextTick(); expect(view.host.querySelector('[role="menu"]')).not.toBeNull();
    allow = false; document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })); await nextTick();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    view.input.value = { ...base, columns: make(true) }; await nextTick();
    expect(view.host.querySelector('[role="menu"]')).toBeNull(); expect(changed.mock.calls.at(-1)![0].open).toBe(false);
    allow = true; view.input.value = { ...base, columns: make(false, true) }; await nextTick();
    click(trigger); await nextTick(); expect(view.host.querySelector('[role="menu"]')).toBeNull();
  });

  it('navigates enabled items, clamps position, dismisses and cleans listeners on column removal/unmount', async () => {
    const changed = vi.fn();
    const view = await mountTable({ ...base, columns: [{ field: 'score', label: 'Score', header: { components: [{ type: 'menu', onOpenChange: changed,
      items: [{ label: 'First', value: 'a' }, { label: 'Disabled', value: 'x', disabled: true }, { label: 'Last', value: 'b' }],
    }] } }] });
    const trigger = view.host.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]')!;
    const key = (target: Element, value: string) => target.dispatchEvent(new KeyboardEvent('keydown', { key: value, bubbles: true, cancelable: true }));
    key(trigger, 'ArrowDown'); await nextTick();
    const menu = view.host.querySelector<HTMLElement>('[role="menu"]')!;
    const buttons = menu.querySelectorAll<HTMLButtonElement>('button'); expect(document.activeElement).toBe(buttons[0]);
    key(buttons[0]!, 'ArrowDown'); expect(document.activeElement).toBe(buttons[2]);
    key(buttons[2]!, 'Home'); expect(document.activeElement).toBe(buttons[0]);
    key(buttons[0]!, 'End'); expect(document.activeElement).toBe(buttons[2]);
    await vi.waitFor(() => { expect(Number.parseFloat(menu.style.left)).toBeGreaterThanOrEqual(8); expect(Number.parseFloat(menu.style.top)).toBeGreaterThanOrEqual(8); });
    key(buttons[2]!, 'Escape'); await nextTick(); expect(document.activeElement).toBe(trigger); expect(trigger.getAttribute('aria-expanded')).toBe('false');
    click(trigger); await nextTick(); document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })); await nextTick();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    click(trigger); await nextTick(); view.input.value = { ...base }; await nextTick(); expect(view.host.querySelector('[role="menu"]')).toBeNull();
    const count = changed.mock.calls.length;
    window.dispatchEvent(new Event('resize')); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true })); expect(changed).toHaveBeenCalledTimes(count);
    app!.unmount(); app = undefined; expect(errors).toEqual([]);
  });
});

it('windows a native Virtual List, selects its row, searches with original indexes and resets on deselection', async () => {
  const clicked = vi.fn(), context = vi.fn();
  const items = Array.from({ length: 10000 }, (_, index) => ({ value: index, label: h('span', `Item ${index}`), disabled: index === 1 }));
  const view = await mountTable({ ...base, columns: [{ field: 'name', label: 'List', cell: { components: [{ type: 'virtual-list', items, props: { height: 186, itemHeight: 28, limit: 5, searchable: true, more: true }, onClickItem: clicked, onContextMenuItem: context }] } }] });
  const list = view.host.querySelector('[role="listbox"]')!;
  expect(list.querySelectorAll('[role="option"]')).toHaveLength(5);
  const more = list.querySelector<HTMLButtonElement>('[aria-label="전체 목록 보기"]')!; more.click(); await nextTick();
  expect(view.table.value!.getSelection().rowIds).toEqual(['a']);
  expect(list.querySelectorAll('[role="option"]').length).toBeLessThan(15);
  const search = list.querySelector<HTMLInputElement>('input')!; search.value = 'Item 9999'; search.dispatchEvent(new Event('input', { bubbles: true })); await nextTick();
  expect(list.querySelectorAll('[role="option"]')).toHaveLength(1);
  const item = list.querySelector<HTMLButtonElement>('[role="option"]')!; item.click(); await nextTick();
  expect(clicked.mock.calls[0][0]).toMatchObject({ row: { id: 'a' }, value: 9999, itemIndex: 9999 });
  item.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })); expect(context).toHaveBeenCalledTimes(1);
  view.table.value!.setSelectedRows([]); await nextTick(); expect(list.querySelector('input')).toBeNull(); expect(list.querySelectorAll('[role="option"]')).toHaveLength(5);
  expect(errors).toEqual([]);
});

it('renders controlled details, summaries, row/cell props and paged filtering with source coordinates', async () => {
  const detail = vi.fn();
  const cols: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name' }, { field: 'score', label: 'Score', filter: { kind: 'number' }, cell: { props: { class: 'score-cell', style: { color: 'red' } }, tooltip: ({ value }) => `Score ${value}` } }];
  const view = await mountTable({ ...base, columns: cols, pagination: { pageSize: 1, pageIndex: 1 }, columnFiltering: { model: [{ columnId: 'score', operator: 'greaterThan', value: 1 }] },
    summary: { columns: { score: 'sum' }, label: 'Total' }, rowProps: { class: 'row-class' }, expandedRowIds: ['c'], renderRowDetail: ({ row }) => h('strong', `Detail ${row.data.name}`), rowDetailHeight: 80,
  }, { onChangeExpandedRowIds: detail });
  expect(view.host.querySelectorAll('tbody tr')).toHaveLength(2);
  expect(view.host.querySelector('tbody tr')!.getAttribute('data-comins-row-data-index')).toBe('2');
  expect(view.host.querySelector('tbody tr')!.classList.contains('row-class')).toBe(true);
  expect(view.host.querySelector('.score-cell')!.getAttribute('style')).toContain('color: red');
  expect(view.host.querySelector('.comins-table__row-detail')!.textContent).toBe('Detail Gamma');
  expect(view.host.querySelector('tfoot')!.textContent).toContain('2');
  view.host.querySelector<HTMLButtonElement>('[aria-label="Toggle row detail"]')!.click(); expect(detail).toHaveBeenCalledWith([]);
  const cell = view.host.querySelector('.score-cell')!; cell.dispatchEvent(new MouseEvent('mouseenter', { clientX: 10, clientY: 10 })); await nextTick();
  expect(view.host.querySelector('[role="tooltip"]')!.textContent).toBe('Score 2');
  expect(errors).toEqual([]);
});

it('uses Core grouped aggregation/collapse and native Tree expansion with distinct IDs', async () => {
  const expanded = vi.fn(), treeChanged = vi.fn();
  const grouping = { groups: [{ id: 'odd' }, { id: 'even' }, { id: 'empty' }], getGroupId: (group: unknown) => (group as {id:string}).id, getRowGroupId: (row: Row) => row.score % 2 ? 'odd' : 'even', aggregations: { score: 'sum' as const }, expandedGroupIds: ['odd','even','empty'], onChangeExpandedGroupIds: expanded };
  const view = await mountTable({ ...base, rowGrouping: grouping });
  expect(view.host.querySelectorAll('.comins-table__group-row')).toHaveLength(3);
  view.host.querySelector<HTMLButtonElement>('[aria-label="Toggle group odd"]')!.click(); expect(expanded).toHaveBeenCalledWith(['even','empty']);
  view.input.value = { ...base, rowGrouping: { ...grouping, expandedGroupIds: ['even'] } }; await nextTick();
  expect(view.host.querySelectorAll('tr[data-comins-row-data-index]')).toHaveLength(1);
  const nodes = [{ item: { id: 1, name: 'Parent', score: 1 }, children: [{ item: { id: '1', name: 'Child', score: 2 } }] }];
  view.attrs.value = { onChangeTreeData: treeChanged }; view.input.value = { ...base, data: [], tree: { nodes } }; await nextTick();
  expect(view.host.querySelectorAll('tr[data-comins-row-data-index]')).toHaveLength(1);
  view.host.querySelector<HTMLButtonElement>('[aria-label="Toggle tree row"]')!.click(); await nextTick();
  expect(view.host.querySelectorAll('tr[data-comins-row-data-index]')).toHaveLength(2);
  expect(treeChanged.mock.calls[0][0][0].expand).toBe(true);
  view.table.value!.fold(); await nextTick(); expect(view.host.querySelectorAll('tr[data-comins-row-data-index]')).toHaveLength(1);
  expect(errors).toEqual([]);
});

it('coalesces lazy requests, exposes errors and retries, and aborts a pending request on unmount', async()=>{
  const requests:Array<{signal:AbortSignal;reason:string}>=[];
  const load=vi.fn((request:{signal:AbortSignal;reason:string})=>{requests.push(request);if(requests.length===1)return Promise.reject(new Error('Load failed'));if(requests.length===2)return Promise.resolve();return new Promise<void>(()=>{});});
  const view=await mountTable({...base,data:[],lazyLoad:true,onLazyLoad:load,hasMoreRows:true});
  await vi.waitFor(()=>expect(view.host.querySelector('[role="alert"]')?.textContent).toContain('Load failed'));
  view.host.querySelector<HTMLButtonElement>('[role="alert"] button')!.click();
  await vi.waitFor(()=>expect(load).toHaveBeenCalledTimes(2));expect(requests[1]!.reason).toBe('refresh');
  await Promise.resolve();view.input.value={...view.input.value,data:[data[0]!]};await nextTick();
  view.host.querySelector('.comins-table__body-viewport')!.dispatchEvent(new Event('scroll'));await vi.waitFor(()=>expect(load).toHaveBeenCalledTimes(3));
  app!.unmount();app=undefined;expect(requests[2]!.signal.aborted).toBe(true);
});

it('routes a native row gesture between Vue tables through the shared transfer policy',async()=>{
  const {createCominsTableTransferCoordinator}=await import('../src/vue/transfer-coordinator');
  const transferred=vi.fn(),coordinator=createCominsTableTransferCoordinator<Row>({onTransfer:transferred});
  const first=await mountTable({...base,rowProps:{draggable:true},tableTransfer:{coordinator,scope:'test',tableId:'left'}});
  const secondHost=document.createElement('div');document.body.append(secondHost);
  const right=createApp({render:()=>h(CominsTable<Row>,{...base,data:[{id:'d',name:'Delta',score:4}],rowProps:{draggable:true},tableTransfer:{coordinator,scope:'test',tableId:'right'}})});
  const original=document.elementFromPoint;
  try{
    right.mount(secondHost);await nextTick();Object.defineProperty(document,'elementFromPoint',{configurable:true,value:()=>secondHost.querySelector('tbody td')});
    const dispatch=(target:EventTarget,type:string,x:number)=>{const event=new MouseEvent(type,{bubbles:true,cancelable:true,button:0,buttons:type==='pointerup'?0:1,clientX:x,clientY:10});Object.defineProperty(event,'pointerId',{value:4});target.dispatchEvent(event);};
    dispatch(first.host.querySelector('[aria-label="Move row"]')!,'pointerdown',0);dispatch(window,'pointermove',40);dispatch(window,'pointerup',40);
    expect(transferred).toHaveBeenCalledTimes(1);expect(transferred.mock.calls[0][0].source.data.map((row:Row)=>row.id)).toEqual(['b','c']);expect(transferred.mock.calls[0][0].target.data.some((row:Row)=>row.id==='a')).toBe(true);expect(data).toHaveLength(3);
  }finally{right.unmount();secondHost.remove();if(original)Object.defineProperty(document,'elementFromPoint',{configurable:true,value:original});else Reflect.deleteProperty(document,'elementFromPoint');}
});

it('toggles uncontrolled groups and supports imperative expansion without a callback owner',async()=>{
  const view=await mountTable({...base,rowGrouping:{groups:['all'],getGroupId:group=>String(group),getRowGroupId:()=> 'all'}});
  expect(view.host.querySelectorAll('tr[data-comins-row-data-index]')).toHaveLength(3);
  view.host.querySelector<HTMLButtonElement>('[aria-label="Toggle group all"]')!.click();await nextTick();
  expect(view.host.querySelectorAll('tr[data-comins-row-data-index]')).toHaveLength(0);
  view.table.value!.expandGroups();await nextTick();expect(view.host.querySelectorAll('tr[data-comins-row-data-index]')).toHaveLength(3);
});

it('splits summary spans at effective pin boundaries and synchronizes the bottom scrollbar', async () => {
  const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400);
  const scrollWidth = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(1000);
  try {
    const view = await mountTable({ ...base, columns: [
      { field: 'name', width: 120, pinned: 'left' },
      { field: 'score', width: 760 },
      { field: 'id', width: 120, pinned: 'right' },
    ], summary: { columns: { name: { aggregate: 'count', colSpan: 3 } } } });
    const footer = view.host.querySelector<HTMLElement>('[aria-label="Table summary"]')!;
    expect(footer).not.toBeNull();
    const fragments = [...footer.querySelectorAll<HTMLTableCellElement>('td')];
    expect(fragments.map(cell => [cell.colSpan, cell.dataset.cominsPinned ?? null, cell.textContent])).toEqual([[1,'left','3'],[1,null,''],[1,'right','']]);
    expect(fragments[0]!.style.left).toBe('0px');
    expect(fragments[2]!.style.right).toBe('0px');
    const body = view.host.querySelector<HTMLElement>('.comins-table__body-viewport')!;
    const header = view.host.querySelector<HTMLElement>('div.comins-table__header')!;
    const bar = view.host.querySelector<HTMLElement>('[data-testid="table-horizontal-scrollbar"]')!;
    expect(bar).not.toBeNull();
    expect(body.dataset.horizontalOverflow).toBe('true');
    bar.scrollLeft = 250; bar.dispatchEvent(new Event('scroll')); await nextTick();
    expect([body.scrollLeft,header.scrollLeft,footer.scrollLeft]).toEqual([250,250,250]);
    body.scrollLeft = 500; body.dispatchEvent(new Event('scroll')); await nextTick();
    expect([bar.scrollLeft,header.scrollLeft,footer.scrollLeft]).toEqual([500,500,500]);
    const wheel = new WheelEvent('wheel', { shiftKey:true,deltaY:10,deltaMode:1,bubbles:true,cancelable:true });
    body.dispatchEvent(wheel); await nextTick();
    expect(body.scrollLeft).toBe(600); expect(wheel.defaultPrevented).toBe(true);
    scrollWidth.mockReturnValue(400);
    view.input.value = { ...view.input.value, columns: [{field:'name',width:100},{field:'score',width:100},{field:'id',width:100}], summary: { columns: { score:'sum' } } }; await nextTick();
    view.table.value!.setColumnLayout({order:['name','score','id'],columns:{name:{width:100},score:{width:100},id:{width:100}}}); await nextTick();
    expect(view.host.querySelector('[data-testid="table-horizontal-scrollbar"]')).toBeNull();
    expect(body.scrollLeft).toBe(0); expect(footer.scrollLeft).toBe(0);
    expect(errors).toEqual([]);
  } finally { width.mockRestore(); scrollWidth.mockRestore(); }
});

it('keeps group controls inside the shared sticky full-width group content structure', async () => {
  const view = await mountTable({ ...base, rowGrouping: { groups:['all'],getGroupId:group=>String(group),getRowGroupId:()=> 'all',groupDraggable:true } });
  const cell=view.host.querySelector('.comins-table__group-row > .comins-table__group-cell')!;
  expect(cell).not.toBeNull();
  expect(cell.querySelector('.comins-row-group-cell-content [aria-label="Toggle group all"]')).not.toBeNull();
  expect(cell.querySelector('.comins-row-group-cell-content [aria-label="Move group"]')).not.toBeNull();
  expect(cell.querySelector('.comins-row-group-content')?.textContent).toContain('all');
});
