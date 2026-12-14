// @vitest-environment jsdom
import { createApp, h, nextTick, ref, shallowRef } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CominsTable, createCominsTableTransferCoordinator, type CominsTableColumn, type CominsTableProps, type CominsTableRef } from '../src/vue';
type Id = string | number;
type Row = { id: Id; name: string; groupId: Id };
type Group = { id: Id; label: string };
const columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name', sort: true }];
const getRowId = (row: Row) => row.id;
const cleanups: Array<() => void> = [];
afterEach(() => { cleanups.splice(0).reverse().forEach(close => close()); vi.restoreAllMocks(); });
function pointer(target: EventTarget, type: string, x = 0) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: 20 });
  Object.defineProperties(event, { pointerId: { value: 23 }, pointerType: { value: 'mouse' } }); target.dispatchEvent(event); return event;
}
function hit(node: Element) {
  const previous = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
  Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => node });
  cleanups.push(() => { if (previous) Object.defineProperty(document, 'elementFromPoint', previous); else Reflect.deleteProperty(document, 'elementFromPoint'); });
}
async function mount(props: CominsTableProps<Row>) {
  const input = shallowRef(props), listeners = shallowRef<Record<string, unknown>>({}), api = ref<CominsTableRef<Row>>(), errors: unknown[] = [];
  const host = document.createElement('div'); document.body.append(host);
  const app = createApp({ render: () => h(CominsTable<Row>, { ...input.value, ...listeners.value, ref: api }) });
  app.config.errorHandler = error => errors.push(error); app.mount(host); await nextTick();
  cleanups.push(() => { app.unmount(); host.remove(); });
  return { host, input, api, listeners, errors };
}
function grouping(groups: Group[]) {
  return { groups, groupDraggable: true, getGroupId: (group: Group) => group.id,
    getGroupLabel: (group: Group) => group.label, getRowGroupId: (row: Row) => row.groupId,
    setRowGroupId: ({ row, toGroupId }: { row: Row; toGroupId: Id }) => ({ ...row, groupId: toGroupId }) };
}
async function pair(options: { operation?: 'row' | 'group'; memberConflict?: boolean; duplicateId?: Id; targetId?: Id; veto?: boolean; targetGrouped?: boolean } = {}) {
  const id = options.duplicateId ?? 0, grouped = options.operation === 'group';
  const sourceRows = Object.freeze([{ id, name: 'Source', groupId: 0 }]);
  const targetRows = Object.freeze([{ id: options.targetId ?? (grouped && !options.memberConflict ? 'target' : id), name: 'Target', groupId: grouped && options.memberConflict ? 'other' : 0 }]);
  const transferred = vi.fn(), rejected = vi.fn(), before = vi.fn(), drag = vi.fn(), after = vi.fn(), sourceChange = vi.fn(), targetChange = vi.fn(), feedback = vi.fn((_rejection: unknown) => 'Duplicate payload');
  const coordinator = createCominsTableTransferCoordinator<Row>({ onTransfer: transferred, onTransferRejected: rejected });
  const source = await mount({ data: sourceRows, columns, getRowId, rowProps: { draggable: true }, onBeforeRowDrag: before,
    ...(grouped ? { rowGrouping: grouping([{ id: 0, label: 'Source group' }]) } : {}),
    tableTransfer: { coordinator, scope: 'payload', tableId: '__proto__' } });
  const target = await mount({ data: targetRows, columns, getRowId,
    ...(grouped || options.targetGrouped ? { rowGrouping: grouping([{ id: options.memberConflict ? 'other' : 0, label: 'Target group' }]) } : {}),
    tableTransfer: { coordinator, scope: 'payload', tableId: 'constructor', canTransfer: () => !options.veto,
      rejectionFeedback: { renderTooltip: feedback } } });
  source.listeners.value = { onRowDrag: drag, onAfterDragRow: after, onChangeData: sourceChange };
  target.listeners.value = { onChangeData: targetChange }; await nextTick();
  const destination = target.host.querySelector(grouped ? 'tr[data-comins-group-index] td' : 'tr[data-comins-row-data-index] td')!;
  const handle = source.host.querySelector(grouped ? '[aria-label="Move group"]' : '[aria-label="Move row"]')!;
  const begin = () => { hit(destination); pointer(handle, 'pointerdown'); pointer(window, 'pointermove', 40); };
  const drop = async () => { begin(); pointer(window, 'pointerup', 40); await nextTick(); };
  return { source, target, sourceRows, targetRows, transferred, rejected, before, drag, after, sourceChange, targetChange, feedback, coordinator, begin, drop };
}

describe('Vue additive transfer rejection payload (G08)', () => {
  it.each([0, '0', '__proto__'] as const)('preserves legacy reason and exact typed duplicate row endpoints for %j', async id => {
    const view = await pair({ duplicateId: id }); await view.drop();
    expect(view.source.errors).toEqual([]); expect(view.target.errors).toEqual([]);
    expect(view.rejected).toHaveBeenCalledTimes(1);
    const rejection = view.rejected.mock.calls[0]![0];
    expect(rejection).toMatchObject({ reason: 'rejected', kind: 'row', sourceTableId: '__proto__', targetTableId: 'constructor',
      rejection: { kind: 'row', reason: 'duplicate-id', sourceTableId: '__proto__', targetTableId: 'constructor',
        conflict: { kind: 'row', rowId: id, source: { row: view.sourceRows[0], rowId: id, dataIndex: 0, tableId: '__proto__' },
          target: { row: view.targetRows[0], rowId: id, dataIndex: 0, tableId: 'constructor' } } } });
    expect(rejection.rejection).toBe(view.feedback.mock.calls[0]![0]); expect(Object.isFrozen(rejection.rejection)).toBe(true);
    expect(view.after).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ result: 'rejected', reason: 'duplicate-id', sourceTableId: '__proto__' }));
    expect(view.transferred).not.toHaveBeenCalled(); expect(view.sourceChange).not.toHaveBeenCalled(); expect(view.targetChange).not.toHaveBeenCalled();
    expect(view.sourceRows[0]!.name).toBe('Source'); expect(view.targetRows[0]!.name).toBe('Target');
  });

  it.each([false, true])('keeps operation kind group separate from member conflict kind (member=%s)', async memberConflict => {
    const view = await pair({ operation: 'group', memberConflict }); await view.drop();
    expect(view.rejected).toHaveBeenCalledTimes(1);
    const payload = view.rejected.mock.calls[0]![0];
    expect(payload.reason).toBe('rejected'); expect(payload.kind).toBe('group'); expect(payload.rejection.kind).toBe('group');
    expect(payload.rejection.reason).toBe('duplicate-id'); expect(payload.rejection.conflict.kind).toBe(memberConflict ? 'row' : 'group');
    expect(payload.rejection).toBe(view.feedback.mock.calls[0]![0]);
    expect(payload.rejection.conflict.source.tableId).toBe('__proto__'); expect(payload.rejection.conflict.target.tableId).toBe('constructor');
    if (!memberConflict) expect(payload.rejection.conflict).toMatchObject({ groupId: 0, source: { groupIndex: 0, rows: [{ rowId: 0, dataIndex: 0 }] }, target: { groupIndex: 0 } });
    expect(view.transferred).not.toHaveBeenCalled(); expect(view.sourceRows).toHaveLength(1); expect(view.targetRows).toHaveLength(1);
  });

  it('keeps veto and cancellation out of coordinator rejection callbacks', async () => {
    const veto = await pair({ veto: true }); await veto.drop();
    expect(veto.rejected).not.toHaveBeenCalled(); expect(veto.feedback).not.toHaveBeenCalled(); expect(veto.transferred).not.toHaveBeenCalled();
    expect(veto.after).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ reason: 'invalid-target', result: 'rejected', sourceTableId: '__proto__' }));
    const cancel = await pair({ targetId: 'other' }); cancel.begin();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    pointer(window, 'pointerup', 40); await nextTick();
    expect(cancel.after).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ reason: 'escape', result: 'cancelled', sourceTableId: '__proto__' }));
    expect(cancel.rejected).not.toHaveBeenCalled(); expect(cancel.transferred).not.toHaveBeenCalled();
  });

  it('uses the latest rejection callback and target resolver before source fallback', async () => {
    const view = await pair(), latest = vi.fn(), sourceResolver = vi.fn(() => 'overwrite' as const), targetResolver = vi.fn(() => 'reject' as const);
    view.coordinator.options.onTransferRejected = latest;
    view.source.input.value = { ...view.source.input.value, tableTransfer: { ...view.source.input.value.tableTransfer!, resolveConflict: sourceResolver } };
    view.target.input.value = { ...view.target.input.value, tableTransfer: { ...view.target.input.value.tableTransfer!, resolveConflict: targetResolver } };
    await nextTick(); await view.drop();
    expect(view.rejected).not.toHaveBeenCalled(); expect(latest).toHaveBeenCalledTimes(1); expect(latest.mock.calls[0]![0].rejection.conflict.rowId).toBe(0);
    expect(targetResolver).toHaveBeenCalledTimes(1); expect(sourceResolver).not.toHaveBeenCalled(); expect(view.transferred).not.toHaveBeenCalled();
  });

  it('reports mode mismatch as invalid-target even when the target contains the same ID', async () => {
    const view = await pair({ targetGrouped: true }); await view.drop();
    expect(view.source.errors).toEqual([]); expect(view.target.errors).toEqual([]);
    expect(view.after).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ result: 'rejected', reason: 'invalid-target' }));
    expect(view.rejected).toHaveBeenCalledExactlyOnceWith({ reason: 'rejected', kind: 'row', sourceTableId: '__proto__', targetTableId: 'constructor' });
    expect(Object.hasOwn(view.rejected.mock.calls[0]![0], 'rejection')).toBe(false);
    expect(view.feedback).not.toHaveBeenCalled(); expect(view.transferred).not.toHaveBeenCalled();
    expect(view.sourceChange).not.toHaveBeenCalled(); expect(view.targetChange).not.toHaveBeenCalled();
    expect(view.sourceRows).toHaveLength(1); expect(view.targetRows).toHaveLength(1);
  });

  it.each(['overwrite', 'distinct-id'] as const)('emits one atomic pair of full result snapshots for %s', async policy => {
    const view = await pair({ targetId: policy === 'distinct-id' ? '0' : 0 });
    const sourceFallback = vi.fn(() => 'overwrite' as const), targetResolver = vi.fn(() => undefined);
    if (policy === 'overwrite') {
      view.source.input.value = { ...view.source.input.value, tableTransfer: { ...view.source.input.value.tableTransfer!, resolveConflict: sourceFallback } };
      view.target.input.value = { ...view.target.input.value, tableTransfer: { ...view.target.input.value.tableTransfer!, resolveConflict: targetResolver } };
      await nextTick();
    }
    await view.drop(); expect(view.transferred).toHaveBeenCalledTimes(1);
    const result = view.transferred.mock.calls[0]![0];
    expect(result.kind).toBe('row'); expect(result.source).toEqual({ tableId: '__proto__', data: [] });
    expect(result.target.tableId).toBe('constructor'); expect(result.target.data.map((row: Row) => row.id)).toEqual(policy === 'overwrite' ? [0] : [0, '0']);
    expect(result.details.conflicts).toHaveLength(policy === 'overwrite' ? 1 : 0);
    if (policy === 'overwrite') { expect(result.details.conflicts[0]).toMatchObject({ policy: 'overwrite', conflict: { kind: 'row', rowId: 0 } }); expect(sourceFallback).toHaveBeenCalledTimes(1); }
    expect(view.rejected).not.toHaveBeenCalled(); expect(view.feedback).not.toHaveBeenCalled();
    expect(view.after).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ sourceTableId: '__proto__', reason: 'drop', result: 'moved' }));
    expect(view.sourceChange).not.toHaveBeenCalled(); expect(view.targetChange).not.toHaveBeenCalled();
    expect(view.sourceRows).toHaveLength(1); expect(view.targetRows).toHaveLength(1);
  });
});

describe('Vue drag source metadata (G08)', () => {
  it.each([0, '0', ''] as const)('uses original source index and group ID %j before/progress/after', async groupId => {
    const rows: Row[] = [{ id: 'a', name: 'Zulu', groupId }, { id: 'b', name: 'Alpha', groupId }, { id: 'c', name: 'Beta', groupId }];
    const getGroup = vi.fn((row: Row, sourceIndex: number) => { expect(rows[sourceIndex]).toBe(row); return row.groupId; });
    const before = vi.fn(), drag = vi.fn(), after = vi.fn();
    const view = await mount({ data: rows, columns, getRowId, rowProps: { draggable: true }, onBeforeRowDrag: before,
      rowGrouping: { ...grouping([{ id: groupId, label: 'Group' }]), getRowGroupId: getGroup } });
    view.listeners.value = { onRowDrag: drag, onAfterDragRow: after }; view.api.value!.setSortState({ columnId: 'name', direction: 'asc' }); await nextTick();
    expect(view.errors).toEqual([]); const source = view.host.querySelector('tr[data-comins-row-data-index="1"]')!;
    hit(view.host.querySelector('tr[data-comins-row-data-index="2"] td')!);
    pointer(source.querySelector('[aria-label="Move row"]')!, 'pointerdown'); pointer(window, 'pointermove', 40);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); pointer(window, 'pointerup', 40); await nextTick();
    for (const event of [before.mock.calls[0]![0], drag.mock.calls[0]![0], after.mock.calls[0]![0]]) {
      expect(event).toMatchObject({ sourceGroupId: groupId, row: { id: 'b', dataIndex: 1, index: 0 } }); expect(event.sourceTableId).toBeUndefined();
    }
    expect(after).toHaveBeenCalledTimes(1); expect(getGroup).toHaveBeenCalled();
  });
});
