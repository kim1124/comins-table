// @vitest-environment jsdom
import { createApp, h, nextTick, shallowReactive, shallowRef } from 'vue';
import { afterEach, expect, it, vi } from 'vitest';
import { CominsHeightIndex, getCominsMixedVirtualRange } from '../src/core/layout/virtual';
import { createCominsViewportData } from '../src/core/viewport/data';
import { useVueVirtualization } from '../src/vue/virtualization';
import type { CominsTableProps } from '../src/vue/types';

type Row = { id: number | string; text: string };
type Entry = Parameters<typeof useVueVirtualization<Row>>[0]['rows']['value'][number];
const cleanups: Array<() => void> = [];
const observers: Observer[] = [];
class Observer {
  active = new Set<Element>();
  constructor(readonly callback: ResizeObserverCallback) { observers.push(this); }
  observe(element: Element) { this.active.add(element); }
  unobserve(element: Element) { this.active.delete(element); }
  disconnect() { this.active.clear(); }
}
afterEach(() => { cleanups.splice(0).forEach(close => close()); observers.length = 0; vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const entries = (data: Row[], start = 0): Entry[] => data.map((row, index) => ({
  kind: 'data', key: `data:${typeof row.id}:${encodeURIComponent(String(row.id))}`, row, rowId: row.id,
  dataIndex: index, visibleIndex: start + index, visibleLeafIndex: start + index,
}));
async function mount(data: Row[], extra: Partial<CominsTableProps<Row>> = {}, sparse = false, rounded = false) {
  vi.stubGlobal('ResizeObserver', Observer);
  const props = shallowReactive<CominsTableProps<Row>>({ data, columns: [{ field: 'text', label: 'Text' }], getRowId: row => row.id,
    virtualized: true, body: { height: 360 }, bufferSize: 2, getRowHeight: () => 'auto', estimatedRowHeight: 40, ...extra });
  const rows = shallowRef(entries(data));
  if (sparse) rows.value = rows.value.map(row => ({ ...row, absoluteIndex: row.visibleIndex }));
  const viewport = shallowRef<HTMLElement>(), header = shallowRef<HTMLElement>();
  const columnWidths = shallowRef([300]);
  let virtual!: ReturnType<typeof useVueVirtualization<Row>>;
  const host = document.createElement('div'); document.body.append(host);
  const app = createApp({ setup() {
    virtual = useVueVirtualization({ props, rows, viewport, header, columnWidths });
    return () => h('div', { ref: (element: unknown) => {
      if (!(element instanceof HTMLElement)) return;
      if (rounded && !Object.getOwnPropertyDescriptor(element, 'scrollTop')) {
        let position = 0;
        Object.defineProperty(element, 'scrollTop', { configurable: true, get: () => position, set: value => { position = Math.round(value); } });
      }
      viewport.value = element;
    }, onScroll: virtual.scroll }, virtual.rows.value.filter(row => !row.placeholder).map(row => h('div', {
      key: row.key, 'data-comins-row-key': row.key, 'data-comins-row-auto-height': row.auto ? 'true' : undefined,
    }, row.row.text)));
  } });
  app.mount(host); await nextTick(); await nextTick();
  let closed = false;
  const close = () => { if (!closed) { closed = true; app.unmount(); host.remove(); } };
  cleanups.push(close);
  const measure = async (key: string, height: number) => {
    const element = host.querySelector<HTMLElement>(`[data-comins-row-key="${key}"]`)!;
    expect(element).not.toBeNull();
    const observer = observers.find(candidate => candidate.active.has(element))!;
    expect(observer).toBeDefined();
    observer.callback([{ target: element, borderBoxSize: [{ blockSize: height, inlineSize: 300 }] } as unknown as ResizeObserverEntry], {} as ResizeObserver);
    await new Promise<void>(resolve => window.setTimeout(resolve, 30)); await nextTick();
  };
  const scroll = async (top: number) => { viewport.value!.scrollTop = top; virtual.scroll(); await nextTick(); await nextTick(); };
  return { props, rows, virtual, viewport, columnWidths, host, measure, scroll, close };
}

it('updates a measured row through the existing height index without rebuilding every structural entry', async () => {
  const resolve = vi.fn(() => 'auto' as const);
  const view = await mount(Array.from({ length: 100_000 }, (_, id) => ({ id, text: String(id) })), { getRowHeight: resolve });
  resolve.mockClear(); const rebuild = vi.spyOn(CominsHeightIndex, 'from');
  await view.measure('data:number:0', 120);
  expect(view.virtual.rows.value[0]!.height).toBe(120);
  expect(rebuild).not.toHaveBeenCalled();
  expect(resolve.mock.calls.length).toBeLessThan(30);
});

it('invalidates structural geometry on column, row reference and height resolver replacement without merging typed keys', async () => {
  const data: Row[] = [{ id: 1, text: 'Numeric' }, { id: '1', text: 'String' }];
  const view = await mount(data);
  await view.measure('data:number:1', 120);
  expect(view.virtual.rows.value.map(row => row.height)).toEqual([120, 40]);
  view.props.columns = [{ field: 'text', label: 'Replacement' }]; await nextTick();
  expect(view.virtual.rows.value.map(row => row.height)).toEqual([40, 40]);
  await view.measure('data:string:1', 80);
  const replacement = [{ ...data[0]!, text: 'New numeric' }, data[1]!];
  view.props.data = replacement; view.rows.value = entries(replacement); await nextTick();
  expect(view.virtual.rows.value.map(row => row.height)).toEqual([40, 80]);
  view.props.getRowHeight = ({ row }) => typeof row.id === 'number' ? 64 : 96; await nextTick();
  expect(view.virtual.rows.value.map(row => row.height)).toEqual([64, 96]);
  expect(view.virtual.rows.value.map(row => row.key)).toEqual(['data:number:1', 'data:string:1']);
});

it('resets sparse physical scrolling on typed revision and configuration changes but not loaded batch replacement', async () => {
  const data = [{ id: 0, text: 'Zero' }];
  const make = (revision: number | string, rowCount = 1_000_000, blockSize = 100) => ({
    data: createCominsViewportData<Row>({ revision, rowCount, blockSize }), indices: [0], onRequest: () => {},
  });
  const view = await mount(data, { viewportDatasource: make(0) }, true);
  await view.scroll(500_000);
  const before = view.viewport.value!.scrollTop;
  view.props.viewportDatasource = { ...view.props.viewportDatasource!, data: { ...view.props.viewportDatasource!.data } }; await nextTick();
  expect(view.viewport.value!.scrollTop).toBe(before);
  view.props.viewportDatasource = make('0'); await nextTick();
  expect(view.viewport.value!.scrollTop).toBe(0);
  await view.scroll(500_000); view.props.viewportDatasource = make('0', 500_000); await nextTick();
  expect(view.viewport.value!.scrollTop).toBe(0);
  await view.scroll(500_000); view.props.viewportDatasource = make('0', 500_000, 50); await nextTick();
  expect(view.viewport.value!.scrollTop).toBe(0);
});

it('retains a sparse absolute anchor when a loaded row before it changes height', async () => {
  const data = Array.from({ length: 30 }, (_, id) => ({ id, text: String(id) }));
  const view = await mount(data, { viewportDatasource: { data: createCominsViewportData<Row>({ revision: 0, rowCount: 1000 }), indices: data.map(row => row.id), onRequest: () => {} } }, true);
  await view.scroll(400);
  const before = view.virtual.range.value;
  expect(before.logicalScrollTop).toBe(400);
  await view.measure('data:number:8', 120);
  expect(view.virtual.range.value.logicalScrollTop).toBeCloseTo(480, 5);
  expect(view.virtual.range.value.startIndex).toBe(before.startIndex);
});

it('preserves the logical anchor through rounded physical DOM writes rather than multiplying rounding error', async () => {
  const data = Array.from({ length: 100_000 }, (_, id) => ({ id, text: String(id) }));
  const view = await mount(data, {}, false, true);
  await view.scroll(700_000);
  const original = view.virtual.range.value;
  const anchor = Math.floor(original.logicalScrollTop / 40), offset = original.logicalScrollTop - anchor * 40;
  const changed = anchor - 1;
  await view.measure(`data:number:${changed}`, 121.25);
  expect(view.virtual.range.value.logicalScrollTop).toBeCloseTo(anchor * 40 + 81.25 + offset, 5);
  expect(view.virtual.range.value.renderOffset).toBeCloseTo(view.viewport.value!.scrollTop -
    (view.virtual.range.value.logicalScrollTop - view.virtual.range.value.logicalStartOffset), 5);
  // A genuine user scroll ends the measurement transaction.
  await view.scroll(view.viewport.value!.scrollTop + 100);
  const expected = getCominsMixedVirtualRange({ heightIndex: CominsHeightIndex.from([4_000_081.25]), physicalScrollTop: view.viewport.value!.scrollTop, viewportHeight: 360 });
  expect(view.virtual.range.value.logicalScrollTop).toBeCloseTo(expected.logicalScrollTop, 5);
});

it('ignores queued measurements after unmount and disconnects every observed target', async () => {
  const view = await mount([{ id: 1, text: 'One' }]);
  const element = view.host.querySelector<HTMLElement>('[data-comins-row-key]')!;
  const observer = observers.find(candidate => candidate.active.has(element))!;
  const resolve = vi.spyOn(CominsHeightIndex, 'from'); view.close(); resolve.mockClear();
  observer.callback([{ target: element, borderBoxSize: [{ blockSize: 120, inlineSize: 300 }] } as unknown as ResizeObserverEntry], {} as ResizeObserver);
  await new Promise<void>(done => window.setTimeout(done, 30));
  expect(resolve).not.toHaveBeenCalled(); expect(observers.every(candidate => candidate.active.size === 0)).toBe(true);
});

it('invalidates automatic measurements on width and automatic resolver replacement', async () => {
  const view = await mount([{ id: 0, text: 'Zero' }]);
  await view.measure('data:number:0', 120);
  expect(view.virtual.rows.value[0]!.baseHeight).toBe(120);
  view.columnWidths.value = [180]; await nextTick();
  expect(view.virtual.rows.value[0]!.baseHeight).toBe(40);
  await view.measure('data:number:0', 96);
  expect(view.virtual.rows.value[0]!.baseHeight).toBe(96);
  view.props.getRowHeight = () => 'auto'; await nextTick();
  expect(view.virtual.rows.value[0]!.baseHeight).toBe(40);
});

it('preserves typed data and group namespaces while updating only a measured leaf', async () => {
  const data: Row[] = [{ id: 0, text: 'Numeric zero' }, { id: '0', text: 'String zero' }];
  const view = await mount(data);
  view.rows.value = [{ ...entries([data[0]!])[0]!, key: 'group:number:0', group: {
    id: 0, label: 'Group zero', custom: false, expanded: true, count: 2, aggregateValues: {},
  } }, ...entries(data)]; await nextTick();
  await view.measure('data:number:0', 120);
  expect(view.virtual.rows.value.map(row => [row.key, row.height])).toEqual([
    ['group:number:0', 36], ['data:number:0', 120], ['data:string:0', 40],
  ]);
});

it('keeps sparse heights from an unloaded batch while preserving the absolute viewport anchor', async () => {
  const data = [{ id: 0, text: 'Zero' }];
  const view = await mount(data, { viewportDatasource: {
    data: createCominsViewportData<Row>({ revision: 0, rowCount: 1000 }), indices: [0], onRequest: () => {},
  } }, true);
  await view.measure('data:number:0', 120);
  await view.scroll(400);
  const before = view.virtual.range.value;
  const next = [{ id: 100, text: 'Hundred' }];
  view.props.data = next;
  view.props.viewportDatasource = { ...view.props.viewportDatasource!, indices: [100] };
  view.rows.value = entries(next, 100).map(row => ({ ...row, absoluteIndex: 100 })); await nextTick();
  expect(view.virtual.range.value.logicalScrollTop).toBe(before.logicalScrollTop);
  expect(view.virtual.range.value.startIndex).toBe(before.startIndex);
  expect(view.virtual.range.value.logicalStartOffset).toBe(before.logicalStartOffset);
});

it('restores the row anchor across reordered and filtered structural projections', async () => {
  const data = Array.from({ length: 100 }, (_, id) => ({ id, text: String(id) }));
  const view = await mount(data);
  await view.scroll(400);
  view.rows.value = entries([...data].reverse()); await nextTick();
  expect(view.virtual.range.value.logicalScrollTop).toBe(3560);
  view.rows.value = view.rows.value.filter(row => row.rowId !== 10); await nextTick();
  // Core chooses the preceding surviving slot (row 11) when row 10 disappears.
  expect(view.virtual.range.value.logicalScrollTop).toBe(3520);
});
