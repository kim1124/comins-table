// @vitest-environment jsdom
// Authored follow-up contracts only. Run after Tree package/type/Playground
// acceptance; these are not part of the current frozen Tree verification set.
import { createApp, defineComponent, h, nextTick, onBeforeUnmount, shallowReactive, shallowRef, type App } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CominsTable from '../src/vue/CominsTable.vue';
import { useCominsViewport } from '../src/vue/viewport';
import type { CominsViewportRequest } from '../src/browser/viewport-requests';
import type { CominsTableColumn, CominsTableProps } from '../src/vue/types';

type Row = { id: number; text: string };
type Request = Parameters<NonNullable<CominsTableProps<Row>['onLazyLoad']>>[0];
const data: Row[] = [{ id: 0, text: 'Zero' }, { id: 1, text: 'One' }];
const columns: CominsTableColumn<Row>[] = [{ field: 'text', label: 'Text', width: 240 }];
const getRowId = (row: Row) => row.id;
const cleanups: Array<() => void> = [];
async function mount(extra: Record<string, unknown> = {}) {
  const input = shallowRef(Object.assign({ data, columns, getRowId }, extra));
  const host = document.createElement('div'), errors: unknown[] = []; document.body.append(host);
  const app: App = createApp({ render: () => h(CominsTable<Row>, input.value) });
  app.config.errorHandler = error => errors.push(error); app.mount(host); await nextTick();
  let closed = false;
  const close = () => { if (!closed) { closed = true; app.unmount(); host.remove(); } };
  cleanups.push(close);
  return { input, host, errors, close, viewport: () => host.querySelector<HTMLElement>('.comins-table__body-viewport')! };
}
afterEach(() => { cleanups.splice(0).forEach(close => close()); vi.restoreAllMocks(); });

describe('follow-up Vue asynchronous loading and Body contracts', () => {
  it('renders the real Loading card skeleton count without data rows and retains the header through empty/ready transitions', async () => {
    // LoadingStateFeature passes both public options to the React Table.
    const view = await mount({ data: [], loading: true, persistHeaderWhenEmpty: true, skeletonRowCount: 5 });
    expect(view.errors).toEqual([]);
    expect(view.host.querySelectorAll('[data-testid="loading-skeleton-row"]')).toHaveLength(5);
    expect(view.host.querySelector('thead')).not.toBeNull();
    expect(view.host.querySelectorAll('tr[data-comins-row-data-index]')).toHaveLength(0);
    view.input.value = { ...view.input.value, loading: false }; await nextTick();
    expect(view.host.querySelectorAll('[data-testid="loading-skeleton-row"]')).toHaveLength(0);
    expect(view.host.querySelector('thead')).not.toBeNull();
    expect(view.host.querySelector('[data-testid="data-table-empty-state"]')).not.toBeNull();
    view.input.value = { ...view.input.value, data }; await nextTick();
    const original = view.host.querySelector('tr[data-comins-row-data-index="0"]');
    view.input.value = { ...view.input.value, loading: true }; await nextTick();
    expect(view.host.querySelector('tr[data-comins-row-data-index="0"]')).toBe(original);
    expect(view.host.querySelector('[data-testid="data-table-loading-overlay"]')).not.toBeNull();
    expect(view.host.querySelectorAll('[data-testid="loading-skeleton-row"]')).toHaveLength(0);
  });

  it('honors persistHeaderWhenEmpty:false while loading itself still preserves column context', async () => {
    const view = await mount({ data: [], persistHeaderWhenEmpty: false }); expect(view.errors).toEqual([]);
    expect(view.host.querySelector('thead')).toBeNull();
    view.input.value = { ...view.input.value, loading: true }; await nextTick();
    expect(view.host.querySelector('thead')).not.toBeNull();
    view.input.value = { ...view.input.value, loading: false, data }; await nextTick();
    expect(view.host.querySelector('thead')).not.toBeNull();
  });

  it('starts Lazy initial requests at offset zero even with seeded rows and scroll-only loading/end guards set', async () => {
    // React requestLazyLoad applies loading/hasMore guards only to "scroll".
    const requests: Request[] = [], load = vi.fn((request: Request) => { requests.push(request); });
    const view = await mount({ lazyLoad: true, lazyLoadBatchSize: 5, loading: true, loadingMore: true, hasMoreRows: false, onLazyLoad: load });
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    expect(requests[0]).toMatchObject({ offset: 0, limit: 5, reason: 'initial' });
    expect(requests[0]!.signal).toBeInstanceOf(AbortSignal); expect(requests[0]!.signal.aborted).toBe(false);
    expect(view.input.value.data).toBe(data); expect(view.errors).toEqual([]);
  });

  it('aborts the prior Lazy request and restarts initial loading when the batch-size contract changes', async () => {
    // resolvedLazyLoadBatchSize is an explicit React initial-request effect key.
    const requests: Request[] = [], load = vi.fn((request: Request) => { requests.push(request); return new Promise<void>(() => {}); });
    const view = await mount({ data: [], lazyLoad: true, lazyLoadBatchSize: 5, onLazyLoad: load });
    await vi.waitFor(() => expect(requests).toHaveLength(1));
    view.input.value = { ...view.input.value, lazyLoadBatchSize: 10 }; await nextTick();
    expect(requests[0]!.signal.aborted).toBe(true);
    await vi.waitFor(() => expect(requests).toHaveLength(2));
    expect(requests[1]).toMatchObject({ offset: 0, limit: 10, reason: 'initial' });
    view.close(); expect(requests[1]!.signal.aborted).toBe(true);
  });

  it('starts an initial Lazy request when a previously absent handler becomes available', async () => {
    // Handler presence, not callback identity, is a React effect dependency.
    const load = vi.fn(() => {}), view = await mount({ data: [], lazyLoad: true });
    await nextTick(); expect(load).not.toHaveBeenCalled();
    view.input.value = { ...view.input.value, onLazyLoad: load }; await nextTick();
    await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(1));
    expect(load).toHaveBeenCalledWith(expect.objectContaining({ offset: 0, reason: 'initial' }));
    expect(view.errors).toEqual([]);
  });

  it('applies the real Infinite threshold, dedupes each row count and resumes only after a new controlled batch', async () => {
    const load = vi.fn(), view = await mount({ infiniteScroll: true, infiniteScrollThreshold: 40, hasMoreRows: true, onLoadMore: load });
    const viewport = view.viewport(); let top = 59;
    Object.defineProperties(viewport, { clientHeight: { configurable: true, value: 100 }, scrollHeight: { configurable: true, value: 200 }, scrollTop: { configurable: true, get: () => top } });
    viewport.dispatchEvent(new Event('scroll')); expect(load).not.toHaveBeenCalled();
    top = 60; viewport.dispatchEvent(new Event('scroll')); viewport.dispatchEvent(new Event('scroll')); expect(load).toHaveBeenCalledTimes(1);
    view.input.value = { ...view.input.value, data: [...data, { id: 2, text: 'Two' }], loadingMore: true }; await nextTick();
    viewport.dispatchEvent(new Event('scroll')); expect(load).toHaveBeenCalledTimes(1);
    view.input.value = { ...view.input.value, loadingMore: false }; await nextTick(); viewport.dispatchEvent(new Event('scroll')); expect(load).toHaveBeenCalledTimes(2);
    view.input.value = { ...view.input.value, data: [...view.input.value.data, { id: 3, text: 'Three' }], hasMoreRows: false }; await nextTick();
    viewport.dispatchEvent(new Event('scroll')); expect(load).toHaveBeenCalledTimes(2); expect(view.errors).toEqual([]);
  });

  it('aborts actual mounted Viewport executors on query replacement and unmount without accepting late rows', async () => {
    const pending: Array<{ signal: AbortSignal; revision: string | number; resolve: (rows: Row[]) => void }> = [];
    const options = shallowReactive({ rowCount: 1000, queryKey: 'first', blockSize: 2, cacheSize: 4, maxConcurrentRequests: 2, getRowId,
      getRows: (request: CominsViewportRequest) => new Promise<Row[]>(resolve => pending.push({ signal: request.signal, revision: request.revision, resolve })) });
    let controller: ReturnType<typeof useCominsViewport<Row>> | undefined;
    const host = document.createElement('div'); document.body.append(host);
    const app = createApp({ setup() { controller = useCominsViewport(() => options); return () => h(CominsTable<Row>, { ...controller!.tableProps.value, columns, body: { height: 72 }, bufferSize: 0 }); } });
    app.mount(host); let closed = false; const close = () => { if (!closed) { closed = true; app.unmount(); host.remove(); } }; cleanups.push(close);
    await vi.waitFor(() => expect(pending.length).toBeGreaterThan(0));
    const old = [...pending]; expect(old.length).toBeLessThanOrEqual(2);
    options.queryKey = 'second'; await nextTick(); await nextTick();
    expect(old.every(request => request.signal.aborted)).toBe(true);
    old.forEach(request => request.resolve([{ id: 999, text: 'Late old query' }])); await Promise.resolve(); await nextTick();
    expect(controller!.tableProps.value.data.some(row => row.id === 999)).toBe(false);
    await vi.waitFor(() => expect(pending.some(request => request.revision === 'second')).toBe(true));
    const current = pending.filter(request => request.revision === 'second'); close(); expect(current.every(request => request.signal.aborted)).toBe(true);
  });

  it('disposes heavy Body renderer instances when rows leave the real virtual window and on unmount', async () => {
    let active = 0, disposed = 0;
    const Heavy = defineComponent({ props: { text: { type: String, required: true } }, setup(props) { active++; onBeforeUnmount(() => { active--; disposed++; }); return () => h('strong', { 'data-heavy-owned': '' }, props.text); } });
    const rows = Array.from({ length: 1000 }, (_, id) => ({ id, text: `Heavy ${id}` }));
    const view = await mount({ data: rows, virtualized: true, rowHeight: 36, bufferSize: 0, body: { height: 72 },
      columns: [{ field: 'text', label: 'Text', width: 240, cell: { render: ({ value }: { value: string }) => h(Heavy, { text: value }) } }] });
    expect(view.errors).toEqual([]); expect(active).toBeGreaterThan(0); expect(active).toBeLessThan(5);
    const viewport = view.viewport(); viewport.scrollTop = 1800; viewport.dispatchEvent(new Event('scroll')); await nextTick();
    expect(view.host.textContent).toContain('Heavy 50'); expect(disposed).toBeGreaterThan(0); expect(active).toBeLessThan(5);
    view.close(); expect(active).toBe(0);
  });

  it('reconciles replacement auto/fixed row-height callbacks without replacing keyed renderer DOM or retaining stale estimates', async () => {
    const rows = Array.from({ length: 10 }, (_, id) => ({ id, text: `Height ${id}` }));
    const view = await mount({ data: rows, virtualized: true, bufferSize: 0, body: { height: 100 },
      getRowHeight: () => 'auto', estimatedRowHeight: 56 });
    expect(view.errors).toEqual([]);
    const first = view.host.querySelector('tr[data-comins-row-data-index="0"]');
    const sizer = view.host.querySelector<HTMLElement>('.comins-table__body-virtual-sizer')!;
    expect(sizer.style.height).toBe('560px');
    view.input.value = { ...view.input.value, getRowHeight: () => 96 }; await nextTick();
    expect(sizer.style.height).toBe('960px'); expect(view.host.querySelector('tr[data-comins-row-data-index="0"]')).toBe(first);
    view.input.value = { ...view.input.value, getRowHeight: () => 'auto', estimatedRowHeight: 80 }; await nextTick();
    expect(sizer.style.height).toBe('800px'); expect(view.host.querySelector('tr[data-comins-row-data-index="0"]')).toBe(first);
    // This proves model reconciliation only. Browser geometry/measurement and
    // the focused performance gate remain separate required acceptance.
  });
});
