// @vitest-environment jsdom
import { createApp, h, nextTick, ref, shallowRef } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CominsTable from '../src/vue/CominsTable.vue';
import { validateVueTableInput } from '../src/vue/model';
import type { CominsTableColumn, CominsTableProps, CominsTableRef } from '../src/vue/types';

type Row = { id: string; name: string; age: number };
const data: Row[] = [{ id: 'a', name: 'Alpha', age: 30 }, { id: 'b', name: 'Beta', age: 10 }];
const cleanups: Array<() => void> = [];
afterEach(() => { cleanups.splice(0).reverse().forEach(close => close()); vi.restoreAllMocks(); });
function columns(props: unknown, pinned = false): CominsTableColumn<Row>[] {
  return [{ field: 'name', label: 'Name', width: 120, sort: true, ...(pinned ? { pinned: 'left' } : {}), header: { props } },
    { field: 'age', label: 'Age', width: 100, sort: true }] as unknown as CominsTableColumn<Row>[];
}
function pointer(type: string, x: number) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperties(event, { button: { value: 0 }, clientX: { value: x }, clientY: { value: 20 }, pointerType: { value: 'mouse' }, pointerId: { value: 71 } });
  return event;
}
async function mount(value: CominsTableColumn<Row>[], onSort = vi.fn()) {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const left = this.dataset.cominsColumnId === 'age' ? 120 : 0, width = this.tagName === 'TH' ? this.dataset.cominsColumnId === 'age' ? 100 : 120 : 800;
    return { left, right: left + width, top: 0, bottom: 40, x: left, y: 0, width, height: 40, toJSON: () => ({}) };
  });
  const input = shallowRef<CominsTableProps<Row>>({ data, columns: value, getRowId: row => row.id });
  const api = ref<CominsTableRef<Row>>(), errors: unknown[] = [], host = document.createElement('div'); document.body.append(host);
  const changed = vi.fn(), app = createApp({ render: () => h(CominsTable<Row>, { ...input.value, ref: api, onChangeSort: onSort, onChangeColumnLayout: changed }) });
  app.config.errorHandler = error => errors.push(error); app.mount(host); await nextTick(); await nextTick();
  cleanups.push(() => { app.unmount(); host.remove(); });
  return { host, input, api, errors, changed, onSort, header: () => host.querySelector<HTMLTableCellElement>('th[data-comins-column-id="name"]')! };
}

describe('Vue native Header props preserve Table ownership (G05)', () => {
  it('forwards class/style/aria/data to the actual th and removes replaced attrs/styles/listeners', async () => {
    const entered = vi.fn(), view = await mount(columns({ class: 'consumer-header', style: { color: 'red' }, 'aria-label': 'Consumer Name', 'data-custom': 'first', onMouseenter: entered }));
    expect(view.errors).toEqual([]); const th = view.header();
    expect(th.tagName).toBe('TH'); expect(th.classList.contains('comins-table__th')).toBe(true); expect(th.classList.contains('consumer-header')).toBe(true);
    expect(th.style.color).toBe('red'); expect(th.getAttribute('aria-label')).toBe('Consumer Name'); expect(th.dataset.custom).toBe('first');
    th.dispatchEvent(new MouseEvent('mouseenter')); expect(entered).toHaveBeenCalledTimes(1);
    view.input.value = { ...view.input.value, columns: columns({ class: undefined, style: undefined, 'aria-label': undefined, 'data-custom': undefined, onMouseenter: undefined }) }; await nextTick();
    expect(th.classList.contains('consumer-header')).toBe(false); expect(th.style.color).toBe(''); expect(th.hasAttribute('aria-label')).toBe(false); expect(th.hasAttribute('data-custom')).toBe(false);
    th.dispatchEvent(new MouseEvent('mouseenter')); expect(entered).toHaveBeenCalledTimes(1); expect(view.errors).toEqual([]);
  });

  it('protects owned geometry, IDs, structural attributes and sort state against consumer collisions', async () => {
    const view = await mount(columns({ colspan: 99, rowspan: 99, scope: 'row', tabindex: 99, 'aria-sort': 'descending',
      'data-comins-column-id': 'forged', 'data-sortable': 'false', 'data-column-moving': 'true',
      style: { width: '999px', position: 'absolute', left: '999px', color: 'red' } }, true));
    expect(view.errors).toEqual([]); const th = view.header();
    expect(th).not.toBeNull(); expect(th.colSpan).toBe(1); expect(th.rowSpan).toBe(1); expect(th.scope).toBe('col'); expect(th.tabIndex).toBe(0);
    expect(th.getAttribute('aria-sort')).toBe('none'); expect(th.dataset.cominsColumnId).toBe('name'); expect(th.dataset.sortable).toBe('true');
    expect(th.hasAttribute('data-column-moving')).toBe(false); expect(th.style.width).toBe('120px'); expect(th.style.position).toBe('sticky'); expect(th.style.left).toBe('0px'); expect(th.style.color).toBe('red');
  });

  it('calls consumer click and keyboard handlers before sorting and honors preventDefault', async () => {
    const order: string[] = [], click = vi.fn(() => { order.push('click'); }), key = vi.fn(() => { order.push('key'); });
    const view = await mount(columns({ onClick: click, onKeydown: key }), vi.fn(() => { order.push('sort'); }));
    expect(view.errors).toEqual([]);
    view.header().click(); await nextTick(); expect(order).toEqual(['click', 'sort']);
    order.length = 0; view.header().dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter' })); await nextTick(); expect(order).toEqual(['key', 'sort']);
    const veto = vi.fn((event: Event) => event.preventDefault());
    view.input.value = { ...view.input.value, columns: columns({ onClick: veto, onKeydown: veto }) }; await nextTick();
    const prior = view.api.value!.getSortModel(); view.header().click();
    view.header().dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: ' ' })); await nextTick();
    expect(veto).toHaveBeenCalledTimes(2); expect(view.api.value!.getSortModel()).toEqual(prior); expect(view.onSort).toHaveBeenCalledTimes(2);
  });

  it('keeps pointerdown owned by Table and does not call consumer callbacks on the active placeholder', async () => {
    const clicked = vi.fn(), keyed = vi.fn(), consumerPointer = vi.fn((event: Event) => event.preventDefault());
    const view = await mount(columns({ onClick: clicked, onKeydown: keyed, onPointerdown: consumerPointer }));
    expect(view.errors).toEqual([]); const th = view.header();
    th.dispatchEvent(pointer('pointerdown', 50)); window.dispatchEvent(pointer('pointermove', 60)); await nextTick();
    expect(th.dataset.columnPlaceholder).toBe('true'); expect(consumerPointer).not.toHaveBeenCalled();
    th.click(); th.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter' })); await nextTick();
    expect(clicked).not.toHaveBeenCalled(); expect(keyed).not.toHaveBeenCalled(); expect(view.onSort).not.toHaveBeenCalled();
    window.dispatchEvent(pointer('pointerup', 60)); await nextTick();
  });

  it('retains resize ownership and suppresses only the derived sorting click', async () => {
    const clicked = vi.fn(), view = await mount(columns({ onClick: clicked }));
    expect(view.errors).toEqual([]);
    view.header().querySelector('[data-testid="resize-name"]')!.dispatchEvent(pointer('pointerdown', 120));
    window.dispatchEvent(pointer('pointermove', 150)); window.dispatchEvent(pointer('pointerup', 150)); await nextTick();
    expect(view.changed).toHaveBeenCalled(); expect(view.api.value!.getColumnLayout().columns.name?.width).toBe(150);
    view.header().click(); await nextTick(); expect(view.onSort).not.toHaveBeenCalled(); expect(clicked).toHaveBeenCalledTimes(1);
    view.header().click(); await nextTick(); expect(view.onSort).toHaveBeenCalledTimes(1); expect(clicked).toHaveBeenCalledTimes(2);
  });

  it.each([{ innerHTML: '<img src=x>' }, { textContent: 'replace' }, { children: 'replace' }, { ref: 'replace' },
    { onVnodeMounted: () => undefined }, { onClick: 'execute' }])('rejects unsafe Header DOM props (%j)', props => {
    expect(() => validateVueTableInput({ data, columns: columns(props), getRowId: row => row.id })).toThrow();
  });
});
