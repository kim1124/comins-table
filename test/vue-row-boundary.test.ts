// @vitest-environment jsdom
import { createApp, h, nextTick, shallowRef } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CominsTable from '../src/vue/CominsTable.vue';
import { createCominsViewportData } from '../src/core/viewport/data';
import type { CominsTableProps } from '../src/vue/types';

type Row = { id: number; groupId: string; text: string };
const makeRows = (count: number) => Array.from({ length: count }, (_, id) => ({ id, groupId: 'populated', text: `Row ${id}` }));
const cleanups: Array<() => void> = [];
const observers: Observer[] = [];
class Observer {
  active = new Set<Element>();
  constructor(readonly callback: ResizeObserverCallback) { observers.push(this); }
  observe(element: Element) { this.active.add(element); }
  unobserve(element: Element) { this.active.delete(element); }
  disconnect() { this.active.clear(); }
}
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  observers.length = 0;
  vi.unstubAllGlobals();
});

async function mount(extra: Partial<CominsTableProps<Row>> = {}) {
  vi.stubGlobal('ResizeObserver', Observer);
  const input = shallowRef<CominsTableProps<Row>>({
    data: makeRows(3), columns: [{ field: 'text', label: 'Text' }], getRowId: row => row.id,
    rowHeight: 36, body: { height: 108 }, bufferSize: 1, ...extra,
  });
  const host = document.createElement('div'); document.body.append(host);
  const errors: unknown[] = [];
  const app = createApp({ render: () => h(CominsTable<Row>, input.value) });
  app.config.errorHandler = error => errors.push(error);
  app.mount(host); await nextTick(); await nextTick();
  cleanups.push(() => { app.unmount(); host.remove(); });
  expect(errors).toEqual([]);
  const viewport = host.querySelector<HTMLElement>('.comins-table__body-viewport')!;
  const dataRows = () => [...host.querySelectorAll<HTMLTableRowElement>('tr[data-comins-row-data-index]')];
  const ends = () => [...host.querySelectorAll<HTMLTableRowElement>('tr.comins-table__tr--viewport-end')];
  async function scroll(top: number) { viewport.scrollTop = top; viewport.dispatchEvent(new Event('scroll')); await nextTick(); }
  async function resize(height: number) {
    Object.defineProperty(viewport, 'clientHeight', { configurable: true, value: height });
    const owner = observers.find(observer => observer.active.has(viewport))!;
    expect(owner).toBeDefined();
    owner.callback([{ target: viewport, contentRect: { height, width: 300 } } as unknown as ResizeObserverEntry], {} as ResizeObserver);
    await new Promise<void>(resolve => window.setTimeout(resolve, 30)); await nextTick();
  }
  return { input, host, viewport, errors, dataRows, ends, scroll, resize };
}

async function measure(element: Element, height: number) {
  const owner = observers.find(observer => observer.active.has(element))!;
  expect(owner).toBeDefined();
  owner.callback([{ target: element, borderBoxSize: [{ blockSize: height, inlineSize: 300 }] } as unknown as ResizeObserverEntry], {} as ResizeObserver);
  await new Promise<void>(resolve => window.setTimeout(resolve, 30)); await nextTick();
}

describe('Vue viewport-end borders follow the final logical row and real body geometry', () => {
  it('marks only the last nonvirtual row when content fills or exceeds the body, preserving custom row classes', async () => {
    const view = await mount({ rowProps: { class: 'consumer-row' } });
    expect(view.ends()).toEqual([view.dataRows().at(-1)]);
    expect(view.dataRows().every(row => row.classList.contains('consumer-row'))).toBe(true);
    view.input.value = { ...view.input.value, body: { height: 109 } }; await nextTick();
    expect(view.ends()).toHaveLength(0);
    view.input.value = { ...view.input.value, body: { height: 72 } }; await nextTick();
    expect(view.ends()).toEqual([view.dataRows().at(-1)]);
    expect(view.errors).toEqual([]);
  });

  it('responds to actual body measurements rather than retaining the declared height', async () => {
    const view = await mount();
    expect(view.ends()).toHaveLength(1);
    await view.resize(180);
    expect(view.input.value.body?.height).toBe(108);
    expect(view.ends()).toHaveLength(0);
    await view.resize(108);
    expect(view.ends()).toEqual([view.dataRows().at(-1)]);
    expect(view.errors).toEqual([]);
  });

  it('uses incremental automatic row measurements when short content grows to fill the body', async () => {
    const view = await mount({ data: makeRows(2), estimatedRowHeight: 40, getRowHeight: () => 'auto' });
    expect(view.ends()).toHaveLength(0);
    await measure(view.dataRows()[0]!, 68);
    expect(view.ends()).toEqual([view.dataRows().at(-1)]);
    expect(view.errors).toEqual([]);
  });

  it('distinguishes an intermediate virtual window tail from the final logical row and a short dataset', async () => {
    const view = await mount({ data: makeRows(100), virtualized: true });
    expect(view.dataRows().at(-1)!.dataset.cominsRowDataIndex).not.toBe('99');
    expect(view.ends()).toHaveLength(0);
    await view.scroll(3600);
    expect(view.dataRows().at(-1)!.dataset.cominsRowDataIndex).toBe('99');
    expect(view.ends()).toEqual([view.dataRows().at(-1)]);
    view.input.value = { ...view.input.value, data: makeRows(2) }; await nextTick(); await nextTick();
    expect(view.ends()).toHaveLength(0);
    expect(view.errors).toEqual([]);
  });

  it('does not remove the bottom border from an expanded final Detail owner', async () => {
    const view = await mount({ data: makeRows(2), body: { height: 172 },
      expandedRowIds: [1], renderRowDetail: () => 'Detail', rowDetailHeight: 100 });
    expect(view.host.querySelector('.comins-table__detail-row')).not.toBeNull();
    expect(view.ends()).toHaveLength(0);
    view.input.value = { ...view.input.value, expandedRowIds: [], body: { height: 72 } }; await nextTick();
    expect(view.ends()).toEqual([view.dataRows().at(-1)]);
    expect(view.errors).toEqual([]);
  });

  it('counts an earlier expanded Detail when deciding whether the nonvirtual content fills the body', async () => {
    const view = await mount({ data: makeRows(2), body: { height: 172 },
      expandedRowIds: [0], renderRowDetail: () => 'Detail', rowDetailHeight: 100 });
    expect(view.ends()).toEqual([view.dataRows().at(-1)]);
    view.input.value = { ...view.input.value, body: { height: 173 } }; await nextTick();
    expect(view.ends()).toHaveLength(0);
    expect(view.errors).toEqual([]);
  });

  it.each([false, true])('uses the projected final empty group instead of the final leaf in virtual=%s mode', async virtualized => {
    const view = await mount({ data: makeRows(1), virtualized, rowGrouping: {
      groups: [{ id: 'populated' }, { id: 'empty' }],
      getGroupId: group => (group as { id: string }).id, getRowGroupId: row => row.groupId,
      getGroupRowProps: () => ({ class: 'consumer-group' }),
    } });
    const groups = view.host.querySelectorAll<HTMLTableRowElement>('tr.comins-table__group-row');
    expect(groups).toHaveLength(2);
    expect(view.ends()).toEqual([groups[1]]);
    expect(groups[1]!.textContent).toContain('empty');
    expect(groups[1]!.classList.contains('consumer-group')).toBe(true);
    expect(view.dataRows()[0]!.classList.contains('comins-table__tr--viewport-end')).toBe(false);
    expect(view.errors).toEqual([]);
  });

  it('uses sparse absolute rowCount rather than the last loaded data row as the logical boundary', async () => {
    const view = await mount({ data: makeRows(2), virtualized: true, viewportDatasource: {
      data: createCominsViewportData<Row>({ revision: 0, rowCount: 1000 }), indices: [100, 101], onRequest: () => {}, onChangeData: () => {},
    } });
    await view.scroll(3600);
    expect(view.dataRows()).toHaveLength(2);
    expect(view.ends()).toHaveLength(0);
    view.input.value = { ...view.input.value, data: makeRows(2), viewportDatasource: { ...view.input.value.viewportDatasource!, indices: [998, 999] } };
    await nextTick(); await view.scroll(36000);
    expect(view.dataRows().at(-1)!.getAttribute('aria-rowindex')).toBe('1000');
    expect(view.ends()).toEqual([view.dataRows().at(-1)]);
    expect(view.host.querySelectorAll('[data-comins-viewport-placeholder].comins-table__tr--viewport-end')).toHaveLength(0);
    expect(view.errors).toEqual([]);
  });
});
