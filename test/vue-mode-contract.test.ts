// @vitest-environment jsdom
import { createApp, h, nextTick, ref, shallowRef } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CominsTable from '../src/vue/CominsTable.vue';
import { validateVueTableInput } from '../src/vue/model';
import { createVueStateBridge } from '../src/vue/state';
import { createCominsTableTransferCoordinator } from '../src/vue/transfer-coordinator';
import { createCominsViewportData } from '../src/core/viewport/data';
import type { CominsTableTransferResult } from '../src/core/transfer/policy';
import type { CominsTableColumn, CominsTableProps, CominsTableRef } from '../src/vue/types';

type Row = { id: string | number; name: string; groupId: string };
type Mode = 'tree' | 'grouped' | 'filtered' | 'filtered-grouped' | 'transfer' | 'viewport';
const columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name', sort: true }];
const rows: Row[] = [{ id: 'a', name: 'Alpha', groupId: 'one' }, { id: 'b', name: 'Beta', groupId: 'two' }];
const getRowId = (row: Row) => row.id;
const base: CominsTableProps<Row> = { data: rows, columns, getRowId };
const cleanups: Array<() => void> = [];
function grouping(onChangeGroups = vi.fn()) {
  return { groups: [{ id: 'one' }, { id: 'two' }], getGroupId: (group: unknown) => (group as { id: string }).id,
    getRowGroupId: (row: Row) => row.groupId, groupDraggable: true, onChangeGroups,
    setRowGroupId: ({ row, toGroupId }: { row: Row; toGroupId: string | number }) => ({ ...row, groupId: String(toGroupId) }) };
}
function transferConfig() {
  return { coordinator: createCominsTableTransferCoordinator<Row>({ onTransfer: vi.fn() }), scope: 'modes', tableId: 'one' };
}
function viewportConfig() {
  return { data: createCominsViewportData<Row>({ revision: 'modes', rowCount: 2, blockSize: 2 }),
    indices: [0, 1], onRequest: vi.fn(), onChangeData: vi.fn() };
}
// JS 소비자의 잘못된 입력을 의도적으로 타입 경계 밖에서 구성한다.
function jsInput(patch: Record<string, unknown>, mode?: Mode): CominsTableProps<Row> {
  const config = mode === 'tree' ? { data: [], tree: { nodes: rows.map(item => ({ item })) } }
    : mode === 'grouped' ? { rowGrouping: grouping() }
    : mode === 'filtered' ? { columnFiltering: { model: [] } }
    : mode === 'filtered-grouped' ? { rowGrouping: grouping(), columnFiltering: { model: [] } }
    : mode === 'transfer' ? { tableTransfer: transferConfig() }
    : mode === 'viewport' ? { viewportDatasource: viewportConfig(), virtualized: true } : {};
  return { ...base, ...config, ...patch } as unknown as CominsTableProps<Row>;
}
async function mount(inputValue: CominsTableProps<Row>, listeners: Record<string, unknown> = {}) {
  const host = document.createElement('div'); document.body.append(host);
  const input = shallowRef(inputValue), api = ref<CominsTableRef<Row>>(), errors: unknown[] = [];
  const app = createApp({ render: () => h(CominsTable<Row>, { ...input.value, ...listeners, ref: api }) });
  app.config.errorHandler = error => errors.push(error);
  app.mount(host);
  cleanups.push(() => { app.unmount(); host.remove(); });
  await nextTick();
  return { host, input, api, errors };
}
function pointAt(element: Element) {
  const previous = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
  Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => element });
  cleanups.push(() => { if (previous) Object.defineProperty(document, 'elementFromPoint', previous); else Reflect.deleteProperty(document, 'elementFromPoint'); });
}
function pointer(target: EventTarget, type: string, x: number) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0,
    buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: 20 });
  Object.defineProperties(event, { pointerId: { value: 41 }, pointerType: { value: 'mouse' } });
  target.dispatchEvent(event);
}
function drop(handle: Element, target: Element) {
  pointAt(target); pointer(handle, 'pointerdown', 0); pointer(window, 'pointermove', 40); pointer(window, 'pointerup', 40);
}
afterEach(() => { cleanups.splice(0).reverse().forEach(close => close()); vi.restoreAllMocks(); });

describe('Vue finite mode support and JavaScript refusal contract', () => {
  const modes: Mode[] = ['tree', 'grouped', 'filtered', 'filtered-grouped', 'transfer', 'viewport'];
  it('retains the SFC runtime prop inventory after resolving the finite union', () => {
    const declared: object = Reflect.get(CominsTable, 'props');
    expect(Object.keys(declared)).toEqual(expect.arrayContaining([
      'id', 'title', 'hidden', 'inert', 'onClick', 'data', 'columns', 'columnGroups', 'getRowId', 'showHeader',
      'persistHeaderWhenEmpty', 'skeletonRowCount', 'showColumnMoveHandle', 'loading', 'loadingMore', 'hasMoreRows',
      'infiniteScroll', 'infiniteScrollThreshold', 'lazyLoad', 'lazyLoadThreshold', 'lazyLoadBatchSize', 'onLoadMore', 'onLazyLoad',
      'multiSort', 'rowSelectionOnClick', 'cellSelection', 'clipboard', 'clipboardPaste', 'fillHandle',
      'tableTransfer', 'viewportDatasource', 'tree', 'rowGrouping', 'pagination', 'columnFiltering', 'onBeforeRowDrag',
      'rowProps', 'summary', 'expandedRowIds', 'renderRowDetail', 'isRowExpandable', 'rowDetailHeight',
      'class', 'style', 'theme', 'virtualized', 'body', 'rowHeight', 'bufferSize', 'estimatedRowHeight', 'getRowHeight',
      'loadingContent', 'emptyContent',
    ]));
  });

  it.each(modes)('mounts normal %s props with the existing Boolean absence casting', async mode => {
    const view = await mount(jsInput({}, mode));
    expect(view.errors).toEqual([]);
    expect(view.host.querySelector('.comins-table')).not.toBeNull();
  });

  const appendKeys = ['lazyLoad', 'infiniteScroll', 'loadingMore', 'hasMoreRows', 'onLoadMore', 'onLazyLoad'] as const;
  it.each(modes.flatMap(mode => appendKeys.map(key => ({ mode, key }))))('rejects $mode with defined append $key', ({ mode, key }) => {
    const value = key.startsWith('on') ? vi.fn() : true;
    expect(() => validateVueTableInput(jsInput({ [key]: value }, mode))).toThrow(/Unsupported Vue/);
    if (typeof value === 'function') expect(value).not.toHaveBeenCalled();
  });

  it.each(modes)('preserves benign false flags for JavaScript %s consumers', mode => {
    expect(() => validateVueTableInput(jsInput({ lazyLoad: false, infiniteScroll: false, hasMoreRows: false, loadingMore: false,
      rowProps: { draggable: false } }, mode))).not.toThrow();
  });

  it('keeps benign Viewport append tuning values accepted without enabling append', () => {
    expect(() => validateVueTableInput(jsInput({ infiniteScrollThreshold: 24, lazyLoadThreshold: 24, lazyLoadBatchSize: 10 }, 'viewport'))).not.toThrow();
  });

  it.each([true, () => true, () => false])('rejects Filtered Row drag declarations without invoking a resolver (%s)', draggable => {
    const resolver = typeof draggable === 'function' ? vi.fn(draggable) : draggable;
    for (const mode of ['filtered', 'filtered-grouped'] as const)
      expect(() => validateVueTableInput(jsInput({ rowProps: { draggable: resolver } }, mode))).toThrow(/Unsupported Vue/);
    if (typeof resolver === 'function') expect(resolver).not.toHaveBeenCalled();
  });

  it.each(['tree', 'viewport'] as const)('rejects %s Detail state and dependent configuration without a renderer', mode => {
    for (const patch of [{ expandedRowIds: ['a'] }, { isRowExpandable: () => true }, { rowDetailHeight: 120 }])
      expect(() => validateVueTableInput(jsInput(patch, mode))).toThrow(/Unsupported Vue/);
  });

  it.each(['tree', 'grouped', 'filtered', 'filtered-grouped'] as const)('rejects mounted %s Lazy callbacks before the initial effect', async mode => {
    const load = vi.fn();
    const view = await mount(jsInput({ lazyLoad: true, onLazyLoad: load }, mode));
    await Promise.resolve(); await nextTick();
    expect(view.errors.some(error => error instanceof Error && /Unsupported Vue/.test(error.message))).toBe(true);
    expect(load).not.toHaveBeenCalled();
  });

  it('rejects a replacement Filtered append contract without invoking its callback', async () => {
    const load = vi.fn(), view = await mount(jsInput({}, 'filtered'));
    expect(view.errors).toEqual([]);
    view.input.value = jsInput({ lazyLoad: true, onLazyLoad: load }, 'filtered');
    await nextTick(); await Promise.resolve(); await nextTick();
    expect(view.errors.some(error => error instanceof Error && /Unsupported Vue/.test(error.message))).toBe(true);
    expect(load).not.toHaveBeenCalled();
  });

  it('does not allow the Ref API to move a Filtered Group leaf', () => {
    const changed = vi.fn(), bridge = createVueStateBridge(jsInput({}, 'filtered-grouped'), { onChangeData: changed });
    cleanups.push(() => bridge.dispose());
    bridge.ref.setMoveTargetRow(0, 1);
    expect(bridge.state.value.rows).toEqual(rows);
    expect(bridge.state.value.rowIds).toEqual(['a', 'b']);
    expect(changed).not.toHaveBeenCalled();
  });

  it('retains Filtered Group dragging while keeping leaf handles disabled', async () => {
    const changed = vi.fn(), view = await mount(jsInput({ rowGrouping: grouping(changed) }, 'filtered-grouped'));
    expect(view.errors).toEqual([]);
    expect(view.host.querySelectorAll('[aria-label="Move row"]')).toHaveLength(0);
    const handles = view.host.querySelectorAll('[aria-label="Move group"]');
    expect(handles).toHaveLength(2);
    drop(handles[1]!, view.host.querySelector('tr[data-comins-group-index="0"] td')!);
    await nextTick();
    expect(changed).toHaveBeenCalledTimes(1);
    expect(changed.mock.calls[0]![0].map((group: { id: string }) => group.id)).toEqual(['two', 'one']);
  });
});

describe('Vue Flat pagination and cross-table Transfer source coordinates', () => {
  async function pair(sorted: boolean, duplicate = false) {
    const sourceRows = Object.freeze(Array.from({ length: 6 }, (_, index) => Object.freeze({
      id: index === 2 ? 1 : index === 3 ? '1' : `s${index}`, name: `Source ${index}`, groupId: '',
    })));
    const targetRows = Object.freeze(Array.from({ length: 6 }, (_, index) => Object.freeze({
      id: duplicate && index === 0 ? 1 : `t${index}`, name: `Target ${index}`, groupId: '',
    })));
    let source: Awaited<ReturnType<typeof mount>>, target: Awaited<ReturnType<typeof mount>>;
    const transferred = vi.fn((result: CominsTableTransferResult<Row, unknown>) => {
      // 하나의 coordinator 통지에서 양쪽 전체 snapshot을 함께 반영한다.
      source.input.value = { ...source.input.value, data: result.source.data };
      target.input.value = { ...target.input.value, data: result.target.data };
    });
    const rejected = vi.fn(), after = vi.fn(), sourceChanged = vi.fn(), targetChanged = vi.fn();
    const coordinator = createCominsTableTransferCoordinator<Row>({ onTransfer: transferred, onTransferRejected: rejected });
    const props = { columns, getRowId, pagination: { pageIndex: 1, pageSize: 2 }, rowProps: { draggable: true } };
    source = await mount({ ...props, data: sourceRows, tableTransfer: { coordinator, scope: 'paged', tableId: 'source' } },
      { onAfterDragRow: after, onChangeData: sourceChanged });
    target = await mount({ ...props, data: targetRows, tableTransfer: { coordinator, scope: 'paged', tableId: 'target' } },
      { onChangeData: targetChanged });
    expect(source.errors).toEqual([]); expect(target.errors).toEqual([]);
    if (sorted) {
      source.api.value!.setSortState({ columnId: 'name', direction: 'desc' });
      target.api.value!.setSortState({ columnId: 'name', direction: 'desc' });
      await nextTick();
    }
    const sourceRow = source.host.querySelector('tr[data-comins-row-data-index="2"]')!;
    const targetRow = target.host.querySelector('tr[data-comins-row-data-index="3"]')!;
    expect(sourceRow.textContent).toContain('Source 2'); expect(targetRow.textContent).toContain('Target 3');
    return { source, target, sourceRows, targetRows, sourceRow, targetRow, transferred, rejected, after, sourceChanged, targetChanged };
  }

  it.each([false, true])('updates both complete snapshots exactly once from non-first pages (sorted=%s)', async sorted => {
    const view = await pair(sorted);
    drop(view.sourceRow.querySelector('[aria-label="Move row"]')!, view.targetRow.querySelector('td')!);
    await nextTick();
    expect(view.transferred).toHaveBeenCalledTimes(1); expect(view.rejected).not.toHaveBeenCalled();
    const result = view.transferred.mock.calls[0]![0];
    expect(result.details).toMatchObject({ kind: 'row', sourceRowId: 1, targetRowId: 't3' });
    expect(result.source.data).toEqual(view.sourceRows.filter(row => row.id !== 1));
    expect(result.target.data).toEqual([...view.targetRows.slice(0, 3), view.sourceRows[2], ...view.targetRows.slice(3)]);
    expect(view.source.input.value.data).toBe(result.source.data); expect(view.target.input.value.data).toBe(result.target.data);
    expect(view.source.input.value.data.some(row => row.id === '1')).toBe(true);
    expect(view.sourceChanged).not.toHaveBeenCalled(); expect(view.targetChanged).not.toHaveBeenCalled();
    expect(view.after).toHaveBeenCalledTimes(1);
    expect(view.after).toHaveBeenCalledWith(expect.objectContaining({ result: 'moved', reason: 'drop', row: expect.objectContaining({ id: 1, dataIndex: 2 }),
      target: expect.objectContaining({ rowId: 't3', dataIndex: 3, tableId: 'target' }) }));
    expect(view.sourceRows).toHaveLength(6); expect(view.targetRows).toHaveLength(6);
    expect(view.source.errors).toEqual([]); expect(view.target.errors).toEqual([]);
  });

  it('rejects a duplicate on an off-page target row without changing either snapshot', async () => {
    const view = await pair(false, true);
    drop(view.sourceRow.querySelector('[aria-label="Move row"]')!, view.targetRow.querySelector('td')!);
    await nextTick();
    expect(view.transferred).not.toHaveBeenCalled(); expect(view.rejected).toHaveBeenCalledTimes(1);
    expect(view.source.input.value.data).toBe(view.sourceRows); expect(view.target.input.value.data).toBe(view.targetRows);
    expect(view.sourceChanged).not.toHaveBeenCalled(); expect(view.targetChanged).not.toHaveBeenCalled();
    expect(view.after).toHaveBeenCalledTimes(1);
    expect(view.after).toHaveBeenCalledWith(expect.objectContaining({ result: 'rejected', reason: 'duplicate-id' }));
  });
});
