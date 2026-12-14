// @vitest-environment jsdom
import { createApp, h, nextTick, shallowReactive, shallowRef } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CominsHeightIndex } from '../src/core/layout/virtual';
import { useVueVirtualization } from '../src/vue/virtualization';
import type { CominsTableProps } from '../src/vue/types';

type Row = { id: string; name: string };
const cleanups: Array<() => void> = [];
afterEach(() => { cleanups.splice(0).forEach(close => close()); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

async function geometry(extra: Partial<CominsTableProps<Row>> & { estimatedRowDetailHeight?: number }) {
  const row = { id: 'a', name: 'Alpha' };
  const props: CominsTableProps<Row> = { data: [row], columns: [{ field: 'name', label: 'Name' }], getRowId: row => row.id,
    rowHeight: 36, virtualized: true, expandedRowIds: ['a'], renderRowDetail: () => 'Detail', ...extra };
  const rows = shallowRef([{ kind: 'data' as const, key: 'data:string:a', row, rowId: 'a', dataIndex: 0,
    visibleIndex: 0, visibleLeafIndex: 0 }]);
  let virtual!: ReturnType<typeof useVueVirtualization<Row>>;
  const host = document.createElement('div'); document.body.append(host);
  const app = createApp({ setup() {
    virtual = useVueVirtualization({ props, rows, viewport: shallowRef(), header: shallowRef() });
    // No measurement target: the assertion observes the initial estimate, not jsdom's zero-height layout.
    return () => h('div', String(virtual.rows.value[0]?.detailHeight));
  } });
  app.mount(host); await nextTick();
  cleanups.push(() => { app.unmount(); host.remove(); });
  return virtual.rows.value[0]!;
}

describe('Vue automatic Detail estimates before DOM measurement (G02)', () => {
  it.each([undefined, 0, -1, NaN, Infinity, -Infinity])('normalizes estimate %s to the global rowHeight fallback', async estimate => {
    const entry = await geometry({ rowDetailHeight: () => 'auto', estimatedRowDetailHeight: estimate, rowHeight: 42 });
    expect(entry.detailAuto).toBe(true); expect(entry.detailHeight).toBe(42); expect(entry.height).toBe(84);
  });

  it.each([undefined, 0, -1, NaN, Infinity, -Infinity])('uses an explicit estimate for omitted/invalid height %s', async height => {
    const entry = await geometry({ rowDetailHeight: height, estimatedRowDetailHeight: 180 });
    expect(entry.detailAuto).toBe(true); expect(entry.detailHeight).toBe(180); expect(entry.height).toBe(216);
  });

  it('uses the global base rowHeight rather than an independent per-row fixed height as fallback', async () => {
    const entry = await geometry({ rowDetailHeight: () => 'auto', rowHeight: 42, getRowHeight: () => 96 });
    expect(entry.baseHeight).toBe(96); expect(entry.detailHeight).toBe(42); expect(entry.height).toBe(138);
  });

  it('does not apply an estimate to a finite fixed Detail', async () => {
    const entry = await geometry({ rowDetailHeight: 240, estimatedRowDetailHeight: 180 });
    expect(entry.detailAuto).toBe(false); expect(entry.detailHeight).toBe(240); expect(entry.height).toBe(276);
  });
});

async function measuredGeometry(count = 100) {
  const observers: Array<{ active: Set<Element>; callback: ResizeObserverCallback }> = [];
  class Observer {
    active = new Set<Element>();
    constructor(readonly callback: ResizeObserverCallback) { observers.push(this); }
    observe(element: Element) { this.active.add(element); }
    unobserve(element: Element) { this.active.delete(element); }
    disconnect() { this.active.clear(); }
  }
  vi.stubGlobal('ResizeObserver', Observer);
  const frames = new Map<number, FrameRequestCallback>();
  let nextFrame = 0;
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { frames.set(++nextFrame, callback); return nextFrame; });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(id => { frames.delete(id); });
  const data = Array.from({ length: count }, (_, index) => ({ id: String(index), name: `Owner ${index}` }));
  const props = shallowReactive<CominsTableProps<Row>>({ data, columns: [{ field: 'name', label: 'Name' }],
    getRowId: row => row.id, rowHeight: 36, virtualized: true, body: { height: 360 }, bufferSize: 2,
    estimatedRowDetailHeight: 80, expandedRowIds: ['0', '1'], renderRowDetail: () => 'Detail' });
  const rows = shallowRef(data.map((row, index) => ({ kind: 'data' as const, key: `data:string:${row.id}`,
    row, rowId: row.id, dataIndex: index, visibleIndex: index, visibleLeafIndex: index })));
  const viewport = shallowRef<HTMLElement>(), columnWidths = shallowRef([300]);
  let virtual!: ReturnType<typeof useVueVirtualization<Row>>;
  const host = document.createElement('div'); document.body.append(host);
  const app = createApp({ setup() {
    virtual = useVueVirtualization({ props, rows, viewport, header: shallowRef(), columnWidths });
    return () => h('div', { ref: (element: unknown) => { if (element instanceof HTMLElement) viewport.value = element; } },
      virtual.rows.value.flatMap(row => [h('div', { key: row.key }, row.row.name),
        ...(row.detailAuto ? [h('div', { key: `${row.key}:detail`, 'data-comins-detail-key': row.key }, 'Detail')] : [])]));
  } });
  app.mount(host); await nextTick();
  let closed = false;
  const close = () => { if (!closed) { closed = true; app.unmount(); host.remove(); } };
  cleanups.push(close);
  const deliver = (id: string, height: number) => {
    const element = host.querySelector<HTMLElement>(`[data-comins-detail-key="data:string:${id}"]`)!;
    expect(element).not.toBeNull();
    const observer = observers.find(value => value.active.has(element))!;
    expect(observer).toBeDefined();
    const entry = { target: element, borderBoxSize: [{ blockSize: height, inlineSize: 300 }] } as unknown as ResizeObserverEntry;
    observer.callback([entry], {} as ResizeObserver);
    return { observer, entry };
  };
  const flush = async () => {
    for (const [id, callback] of [...frames]) { frames.delete(id); callback(0); }
    await nextTick();
  };
  return { props, virtual, viewport, columnWidths, frames, observers, host, close, deliver, flush };
}

describe('Vue automatic Detail measurement and anchor lifetime', () => {
  it('batches mounted Details into the existing 100000-row height index without rebuilding it', async () => {
    const view = await measuredGeometry(100_000);
    const build = vi.spyOn(CominsHeightIndex, 'from');
    const update = vi.spyOn(CominsHeightIndex.prototype, 'updateHeight');
    view.deliver('0', 420); view.deliver('1', 180);
    expect(view.frames.size).toBe(1);
    await view.flush();
    expect(build).not.toHaveBeenCalled(); expect(update).toHaveBeenCalledTimes(2);
    expect(update.mock.calls).toEqual([[0, 456], [1, 216]]);
    expect(view.virtual.rows.value.find(row => row.rowId === '0')!.detailHeight).toBe(420);
    expect(view.host.querySelectorAll('[data-comins-detail-key]')).toHaveLength(2);
    expect(view.virtual.rows.value.length).toBeLessThan(40);
  });

  it('preserves the logical owner anchor when a preceding measured Detail grows', async () => {
    const view = await measuredGeometry();
    view.viewport.value!.scrollTop = 120; view.virtual.scroll(); await nextTick();
    expect(view.virtual.range.value.logicalScrollTop).toBe(120);
    view.deliver('0', 140); await view.flush();
    expect(view.virtual.range.value.logicalScrollTop).toBe(180);
    expect(view.viewport.value!.scrollTop).toBe(180);
    view.columnWidths.value = [160]; await nextTick();
    expect(view.virtual.rows.value.find(row => row.rowId === '0')!.detailHeight).toBe(80);
    view.deliver('0', 160); await view.flush();
    expect(view.virtual.range.value.logicalScrollTop).toBe(200);
  });

  it('ignores subpixel changes and releases pending frames, targets and stale callbacks on unmount', async () => {
    const view = await measuredGeometry();
    view.deliver('0', 120); await view.flush();
    const update = vi.spyOn(CominsHeightIndex.prototype, 'updateHeight');
    view.deliver('0', 120.25); await view.flush();
    expect(update).not.toHaveBeenCalled();
    const stale = view.deliver('0', 180);
    expect(view.frames.size).toBe(1); view.close();
    expect(view.frames.size).toBe(0);
    expect(view.observers.every(observer => observer.active.size === 0)).toBe(true);
    stale.observer.callback([stale.entry], {} as ResizeObserver); await view.flush();
    expect(update).not.toHaveBeenCalled(); expect(view.frames.size).toBe(0);
  });
});
