// @vitest-environment jsdom
import { createApp, h, nextTick, type App } from 'vue';
import { afterEach, expect, it, vi } from 'vitest';
import CominsTable from '../src/vue/CominsTable.vue';
import type { CominsTableColumn } from '../src/vue/types';
import { iconData } from '../src/shared/icon-data';

type Row = { id: string; name: string; age: number; role: string };
const columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name', width: 100 }, { field: 'age', label: 'Age', width: 100 }, { field: 'role', label: 'Role', width: 100 }];
const nodes = [{ item: { id: 'parent', name: 'Parent', age: 100, role: 'Owner' }, expand: true,
  children: [{ item: { id: 'child', name: 'Child', age: 20, role: 'Viewer' } }] }];
const cleanups: Array<() => void> = [];
async function mount() {
  const host = document.createElement('div'), layout = vi.fn(); document.body.append(host);
  const app: App = createApp({ render: () => h(CominsTable<Row>, { data: [], columns, getRowId: row => row.id,
    tree: { nodes }, onChangeColumnLayout: layout }) }); app.mount(host); cleanups.push(() => { app.unmount(); host.remove(); }); await nextTick();
  return { host, layout };
}
function pointer(target: EventTarget, type: string, x: number) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: 15 });
  Object.defineProperties(event, { pointerId: { value: 31 }, pointerType: { value: 'mouse' } }); target.dispatchEvent(event);
}
afterEach(() => { cleanups.splice(0).forEach(close => close()); vi.restoreAllMocks(); });

it('automatically locks the first declared Tree column while allowing real remaining-column Core movement', async () => {
  const view = await mount(), first = view.host.querySelector('th[data-comins-column-id="name"]')!;
  expect(first.getAttribute('data-column-position-locked')).toBe('true');
  expect(first.querySelector('[data-testid="column-move-handle-name"]')).toBeNull();
  expect(view.host.querySelector('[data-testid="column-move-handle-age"]')).not.toBeNull();
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function(this: HTMLElement) {
    const left = this.dataset.cominsColumnId === 'age' ? 100 : this.dataset.cominsColumnId === 'role' ? 200 : 0;
    return { x: left, y: 0, top: 0, bottom: 30, left, right: left + 100, width: 100, height: 30, toJSON: () => ({}) };
  });
  pointer(view.host.querySelector('[data-testid="column-move-handle-age"]')!, 'pointerdown', 150);
  pointer(window, 'pointermove', 250); pointer(window, 'pointerup', 250); await nextTick();
  expect(view.layout).toHaveBeenCalledWith(expect.objectContaining({ order: ['name', 'role', 'age'] }));
  expect(Array.from(view.host.querySelectorAll('tbody tr:first-child td[data-comins-column-id]'), element => element.getAttribute('data-comins-column-id'))).toEqual(['name', 'role', 'age']);
});

it('uses the existing shared Chevron geometry for semantic expanded/collapsed Tree disclosure without extra rendering', async () => {
  const view = await mount(), button = view.host.querySelector<HTMLButtonElement>('.comins-tree-expander')!;
  const expanded = button.querySelector('svg[data-comins-icon="disclosureExpanded"]'); expect(expanded).not.toBeNull();
  expect(expanded?.getAttribute('width')).toBe('15'); expect(expanded?.getAttribute('height')).toBe('15');
  expect(expanded?.getAttribute('aria-hidden')).toBe('true'); expect(expanded?.getAttribute('focusable')).toBe('false');
  expect(Array.from(expanded!.querySelectorAll('path'), path => path.getAttribute('d'))).toEqual(iconData.ChevronRightIcon.paths.map(path => path.d));
  button.click(); await nextTick(); expect(button.getAttribute('aria-expanded')).toBe('false');
  expect(button.querySelector('svg[data-comins-icon="disclosureCollapsed"]')).not.toBeNull();
  expect(view.host.querySelectorAll('tr[data-comins-row-data-index]')).toHaveLength(1);
});
