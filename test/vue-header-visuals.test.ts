// @vitest-environment jsdom
import { createApp, defineComponent, h, nextTick, ref, shallowRef, type App } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CominsTable from '../src/vue/CominsTable.vue';
import type { CominsTableColumn, CominsTableProps } from '../src/vue/types';
import { projectVueColumnGroups } from '../src/vue/model';

type Row = { a: string; b: string; c: string };
const columns: CominsTableColumn<Row>[] = [{ field: 'a', label: 'Alpha', width: 100, sort: true }, { field: 'b', label: 'Beta', width: 100 }, { field: 'c', label: 'Gamma', width: 100 }];
const mounted: Array<{ app: App; host: HTMLElement }> = [];
afterEach(() => { mounted.splice(0).forEach(({ app, host }) => { app.unmount(); host.remove(); }); vi.restoreAllMocks(); });
function pointer(type: string, x: number, y = 55) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperties(event, { button: { value: 0 }, clientX: { value: x }, clientY: { value: y }, pointerType: { value: 'mouse' }, pointerId: { value: 1 } });
  return event;
}
async function mount(patch: Partial<CominsTableProps<Row>> = {}) {
  const changed = vi.fn(); const sort = vi.fn(); const input = shallowRef<CominsTableProps<Row>>({ data: [{ a: 'a', b: 'b', c: 'c' }], columns, getRowId: row => row.a, ...patch });
  const host = document.createElement('div'); document.body.append(host);
  const app = createApp({ setup: () => () => h(CominsTable<Row>, { ...input.value, onChangeColumnLayout: changed, onChangeSort: sort }) });
  app.mount(host); mounted.push({ app, host }); await nextTick();
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function(this: HTMLElement) {
    const id = this.dataset.cominsColumnId;
    // Grouped header DOM is parent row [group,c(rowSpan)] then child row [a,b],
    // not the visual [a,b,c] order. Body cells retain the logical x coordinates.
    const cells = Array.from(host.querySelectorAll<HTMLElement>('tbody tr[data-comins-row-data-index] td[data-comins-column-id]'));
    const left = id ? cells.findIndex(cell => cell.dataset.cominsColumnId === id) * 100 : 0;
    const top = this.dataset.cominsGroupId ? 0 : 40;
    return { left, right: left + (this.dataset.cominsGroupId ? 200 : 100), top, bottom: top + 30, x: left, y: top, width: 100, height: 30, toJSON: () => ({}) };
  });
  return { app, host, input, changed, sort, cell: (id: string) => host.querySelector<HTMLElement>(`th[data-comins-column-id="${id}"]`)! };
}

describe('actual Vue Table header move visuals', () => {
  it('focuses sortable headers and cycles Enter/Space sorting while ignoring inner controls, prevented keys and nonsortable headers', async () => {
    const view = await mount({ columns: [{ ...columns[0]!, header: { render: () => h('input', { 'aria-label': 'Header input' }) } }, columns[1]!, columns[2]!] });
    const source = view.cell('a'); expect(source.tabIndex).toBe(0); source.focus(); expect(document.activeElement).toBe(source);
    const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }); source.dispatchEvent(enter); await nextTick();
    expect(enter.defaultPrevented).toBe(true); expect(source.getAttribute('aria-sort')).toBe('ascending'); expect(view.sort).toHaveBeenCalledTimes(1);
    source.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })); await nextTick();
    expect(source.getAttribute('aria-sort')).toBe('descending'); expect(view.sort).toHaveBeenCalledTimes(2);
    for (const target of [source.querySelector('input')!, source.querySelector('.comins-sort-indicator')!]) {
      target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    }
    const prevented = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }); prevented.preventDefault(); source.dispatchEvent(prevented);
    view.cell('b').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await nextTick();
    expect(view.sort).toHaveBeenCalledTimes(2); expect(view.cell('b').tabIndex).toBe(-1);
  });

  it('renders source placeholder, semantic ghost and target feedback before committing a header drop', async () => {
    const view = await mount(); const source = view.cell('a');
    source.dispatchEvent(pointer('pointerdown', 50)); window.dispatchEvent(pointer('pointermove', 56)); await nextTick();
    expect(source.dataset.columnPlaceholder).toBe('true');
    expect(source.querySelector('.comins-column-placeholder-label')?.textContent).toBe('Alpha');
    const ghost = view.host.querySelector<HTMLElement>('[data-testid="column-move-ghost"]');
    expect(ghost?.getAttribute('aria-hidden')).toBe('true'); expect(ghost?.style.left).toBe('68px');
    expect(ghost?.querySelector('[data-comins-icon="columnMove"]')?.getAttribute('width')).toBe('15');
    window.dispatchEvent(pointer('pointermove', 250)); await nextTick();
    expect(view.cell('c').dataset.columnDropValid).toBe('true');
    expect(view.cell('c').querySelector('.comins-column-drop-marker')).not.toBeNull();
    expect(view.changed).not.toHaveBeenCalled();
    window.dispatchEvent(pointer('pointerup', 250)); await nextTick();
    expect(view.changed).toHaveBeenCalledTimes(1);
    expect(view.host.querySelector('[data-testid="column-move-ghost"]')).toBeNull();
    source.dispatchEvent(new MouseEvent('click', { bubbles: true })); await nextTick(); expect(view.sort).not.toHaveBeenCalled();
    source.dispatchEvent(new MouseEvent('click', { bubbles: true })); await nextTick(); expect(view.sort).toHaveBeenCalledTimes(1);
  });

  it('continues a handle-captured pointer gesture even when source content becomes inert and capture-blocked', async () => {
    const view = await mount(); const source = view.cell('a');
    const handle = source.querySelector<HTMLElement>('[data-testid="column-move-handle-a"]')!;
    handle.dispatchEvent(pointer('pointerdown', 50)); await nextTick();
    expect(source.dataset.columnPlaceholder).toBe('true');
    handle.dispatchEvent(pointer('pointermove', 250)); await nextTick();
    expect(view.cell('c').dataset.columnDropValid).toBe('true');
    expect(view.host.querySelector<HTMLElement>('[data-testid="column-move-ghost"]')?.style.left).toBe('262px');
    handle.dispatchEvent(pointer('pointerup', 250)); await nextTick(); expect(view.changed).toHaveBeenCalledTimes(1);
  });

  it('keeps custom header DOM mounted but inert and capture-blocked while displaying only a plain placeholder', async () => {
    const clicked = vi.fn(); let setups = 0;
    const Header = defineComponent({ setup() { setups++; const count = ref(0); return () => h('button', { onClick: () => { clicked(); count.value++; } }, `Header ${count.value}`); } });
    const view = await mount({ columns: [{ ...columns[0]!, header: { render: () => h(Header) } }, columns[1]!, columns[2]!] });
    const source = view.cell('a'); const button = source.querySelector('button:not(.comins-sort-indicator)')!;
    button.dispatchEvent(new MouseEvent('click', { bubbles: true })); await nextTick(); expect(button.textContent).toBe('Header 1');
    source.dispatchEvent(pointer('pointerdown', 50)); window.dispatchEvent(pointer('pointermove', 56)); await nextTick();
    const body = source.querySelector('.comins-table__header-content')!;
    expect(body.hasAttribute('inert')).toBe(true); expect(body.getAttribute('aria-hidden')).toBe('true');
    expect(source.querySelector('.comins-column-placeholder-label button')).toBeNull();
    expect(source.querySelector('button:not(.comins-sort-indicator)')).toBe(button); expect(setups).toBe(1);
    const click = new MouseEvent('click', { bubbles: true, cancelable: true }); button.dispatchEvent(click); await nextTick();
    expect(click.defaultPrevented).toBe(true); expect(clicked).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); await nextTick();
    expect(body.hasAttribute('inert')).toBe(false); expect(source.querySelector('button:not(.comins-sort-indicator)')).toBe(button);
    button.dispatchEvent(new MouseEvent('click', { bubbles: true })); await nextTick(); expect(button.textContent).toBe('Header 2');
  });

  it('marks group and child placeholders and renders invalid cross-depth feedback with complete cancel cleanup', async () => {
    const view = await mount({ columnGroups: [{ id: 'pair', label: 'Pair', children: ['a', 'b'] }] });
    const group = view.host.querySelector<HTMLElement>('th[data-comins-group-id="pair"]')!;
    expect(Array.from(view.host.querySelectorAll<HTMLElement>('th[data-comins-column-id]'), cell => cell.dataset.cominsColumnId)).toEqual(['c', 'a', 'b']);
    expect(view.cell('b').getBoundingClientRect().left).toBe(100);
    group.dispatchEvent(pointer('pointerdown', 50, 15)); window.dispatchEvent(pointer('pointermove', 56, 15)); await nextTick();
    expect(group.dataset.columnPlaceholder).toBe('true'); expect(view.cell('a').dataset.columnPlaceholder).toBe('true'); expect(view.cell('b').dataset.columnPlaceholder).toBe('true');
    expect(group.querySelector('.comins-column-placeholder-label')?.textContent).toBe('Pair');
    window.dispatchEvent(pointer('pointermove', 150)); await nextTick(); expect(view.cell('b').dataset.columnDropValid).toBe('false');
    window.dispatchEvent(pointer('pointercancel', 150)); await nextTick();
    expect(view.host.querySelector('[data-column-placeholder]')).toBeNull(); expect(view.host.querySelector('[data-column-drop-target]')).toBeNull();
    expect(view.host.querySelector('[data-testid="column-move-ghost"]')).toBeNull(); expect(view.changed).not.toHaveBeenCalled();
  });

  it('extracts native VNode group text for placeholder and ghost without replacing source DOM or leaking VNodes into Core', async () => {
    const groups = [{ id: 'pair', label: h('span', ['Rich ', h('b', 'group')]), children: ['a', 'b'] }];
    const view = await mount({ columnGroups: groups });
    const group = view.host.querySelector<HTMLElement>('th[data-comins-group-id="pair"]')!;
    const original = group.querySelector('.comins-table__header-label > span');
    expect(original?.textContent).toBe('Rich group'); expect(projectVueColumnGroups(groups)?.[0]?.label).toBe('pair');
    group.dispatchEvent(pointer('pointerdown', 50, 15)); window.dispatchEvent(pointer('pointermove', 56, 15)); await nextTick();
    expect(group.querySelector('.comins-column-placeholder-label')?.textContent).toBe('Rich group');
    expect(view.host.querySelector('.comins-column-move-ghost__label')?.textContent).toBe('Rich group');
    expect(group.querySelector('.comins-table__header-label > span')).toBe(original);
    expect(projectVueColumnGroups(groups)?.[0]?.label).toBe('pair');
  });

  it('uses the group ID fallback without invoking a custom label component again for visual feedback', async () => {
    let setups = 0;
    const Label = defineComponent({ setup() { setups++; return () => h('span', 'Custom group'); } });
    const view = await mount({ columnGroups: [{ id: 'pair', label: h(Label), children: ['a', 'b'] }] });
    const group = view.host.querySelector<HTMLElement>('th[data-comins-group-id="pair"]')!;
    const original = group.querySelector('.comins-table__header-label > span'); expect(setups).toBe(1);
    group.dispatchEvent(pointer('pointerdown', 50, 15)); window.dispatchEvent(pointer('pointermove', 56, 15)); await nextTick();
    expect(group.querySelector('.comins-column-placeholder-label')?.textContent).toBe('pair');
    expect(view.host.querySelector('.comins-column-move-ghost__label')?.textContent).toBe('pair');
    expect(group.querySelector('.comins-table__header-label > span')).toBe(original); expect(setups).toBe(1);
  });
});
