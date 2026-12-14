// @vitest-environment jsdom
import { createApp, h, nextTick, shallowRef, type App } from 'vue';
import { afterEach, expect, it, vi } from 'vitest';
import CominsTable from '../src/vue/CominsTable.vue';
import type { CominsTableProps } from '../src/vue/types';

type Row = { id: number; text: string };
const data = Array.from({ length: 100_000 }, (_, id) => ({ id, text: `Row ${id}` }));
const base = { data, columns: [{ field: 'text', label: 'Text', width: 300 }], getRowId: (row: Row) => row.id };
let app: App | undefined;
let host: HTMLDivElement | undefined;
afterEach(() => { app?.unmount(); host?.remove(); vi.unstubAllGlobals(); });
async function mount(extra: object = {}) {
  const input = shallowRef({ ...base, virtualized: true, body: { height: 360 }, rowHeight: 36, bufferSize: 2, ...extra } as CominsTableProps<Row>);
  host = document.createElement('div'); document.body.append(host);
  app = createApp({ setup: () => () => h(CominsTable<Row>, input.value) });
  app.mount(host); await nextTick(); await nextTick();
  return { input, host, viewport: host.querySelector<HTMLElement>('.comins-table__body-viewport')! };
}
it('bounds rendered rows for 100000 rows and reaches the last row with scaled scrolling', async () => {
  const view = await mount();
  expect(view.host.querySelectorAll('tbody tr[data-comins-row-data-index]').length).toBeLessThan(20);
  const sizer = view.host.querySelector<HTMLElement>('.comins-table__body-virtual-sizer')!;
  expect(Number.parseFloat(sizer.style.height)).toBeLessThanOrEqual(1_500_000);
  view.viewport.scrollTop = 1_500_000 - 360;
  view.viewport.dispatchEvent(new Event('scroll')); await nextTick();
  expect(view.host.querySelector('[data-comins-row-data-index="99999"]')).not.toBeNull();
  expect(view.host.querySelector('[data-comins-row-data-index="0"]')).toBeNull();
  view.input.value = { ...view.input.value, data: data.slice(0, 2) }; await nextTick(); await nextTick();
  expect(view.viewport.scrollTop).toBe(0);
  expect(view.host.querySelectorAll('tbody tr[data-comins-row-data-index]')).toHaveLength(2);
});
it('measures auto rows and disconnects every active observer on unmount', async () => {
  const observers: Array<{ active: Set<Element>; callback: ResizeObserverCallback; disconnect: ReturnType<typeof vi.fn> }> = [];
  class Observer {
    active = new Set<Element>();
    disconnect = vi.fn(() => this.active.clear());
    constructor(public callback: ResizeObserverCallback) { observers.push(this); }
    observe = (element: Element) => this.active.add(element);
    unobserve = (element: Element) => this.active.delete(element);
  }
  vi.stubGlobal('ResizeObserver', Observer);
  const view = await mount({ data: data.slice(0, 100), getRowHeight: () => 'auto', estimatedRowHeight: 40 });
  const row = view.host.querySelector<HTMLElement>('tbody tr[data-comins-row-data-index="0"]')!;
  const owner = observers.find(observer => observer.active.has(row))!;
  expect(owner).toBeDefined();
  owner.callback([{ target: row, borderBoxSize: [{ blockSize: 120, inlineSize: 300 }] } as unknown as ResizeObserverEntry], {} as ResizeObserver);
  await nextTick(); await nextTick();
  await vi.waitFor(() => expect(view.host!.querySelector<HTMLElement>('.comins-table__body-virtual-sizer')!.style.height).toBe('4080px'));
  app!.unmount(); app = undefined;
  expect(observers.every(observer => observer.active.size === 0)).toBe(true);
  expect(observers.every(observer => observer.disconnect.mock.calls.length > 0)).toBe(true);
});
it.each([{ rowHeight: 0 }, { bufferSize: -1 }, { estimatedRowHeight: Infinity }, { body: { height: 0 } }, { body: {} }, { body: null }])('rejects invalid geometry instead of exposing a no-op: %j', async extra => {
  const { validateVueTableInput } = await import('../src/vue/model');
  expect(() => validateVueTableInput({ ...base, virtualized: true, ...extra } as CominsTableProps<Row>)).toThrow();
});
