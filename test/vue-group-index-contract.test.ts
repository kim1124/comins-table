// @vitest-environment jsdom
import { createApp, h, nextTick, ref } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CominsTable, type CominsTableColumn, type CominsTableProps, type CominsTableRef } from '../src/vue';

type Id = string | number;
type Row = { id: string; name: string; groupId: Id };
type Group = { id: Id; label: string };
const columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name', sort: true }];
const getRowId = (row: Row) => row.id;
const cleanup: Array<() => void> = [];
afterEach(() => { cleanup.splice(0).reverse().forEach(close => close()); vi.restoreAllMocks(); });
function pointer(target: EventTarget, type: string, x = 0) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: 20 });
  Object.defineProperties(event, { pointerId: { value: 37 }, pointerType: { value: 'mouse' } });
  target.dispatchEvent(event);
}
function pointAt(node: Element) {
  const previous = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
  Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => node });
  cleanup.push(() => { if (previous) Object.defineProperty(document, 'elementFromPoint', previous); else Reflect.deleteProperty(document, 'elementFromPoint'); });
}
async function mount<TGroup>(groups: TGroup[], resolveId: (group: TGroup) => Id) {
  const data: Row[] = [{ id: 'a', name: 'Zulu', groupId: 0 }, { id: 'b', name: 'Alpha', groupId: '0' }, { id: 'c', name: 'Beta', groupId: 0 }];
  const groupId = vi.fn(resolveId), before = vi.fn(), progress = vi.fn(), after = vi.fn(), changed = vi.fn(), reordered = vi.fn();
  let movedRow: Row | undefined;
  const membership = vi.fn((row: Row, dataIndex: number) => {
    if (movedRow !== undefined && row === movedRow) {
      expect(dataIndex).toBe(2);
      expect(row).toEqual({ ...data[2]!, groupId: '0' });
      expect(row).not.toBe(data[2]);
    } else expect(data[dataIndex]).toBe(row);
    return row.groupId;
  });
  const props: CominsTableProps<Row, TGroup> = { data, columns, getRowId, rowProps: { draggable: true }, onBeforeRowDrag: before,
    rowGrouping: { groups, getGroupId: groupId, getRowGroupId: membership, groupDraggable: true, onChangeGroups: reordered,
      setRowGroupId: ({ row, rowId, fromGroupId, toGroupId }) => {
        expect(row).toBe(data[2]);
        expect({ rowId, fromGroupId, toGroupId }).toEqual({ rowId: 'c', fromGroupId: 0, toGroupId: '0' });
        movedRow = { ...row, groupId: toGroupId };
        return movedRow;
      } } };
  const api = ref<CominsTableRef<Row>>(), errors: unknown[] = [], host = document.createElement('div'); document.body.append(host);
  const app = createApp({ render: () => h(CominsTable<Row, TGroup>, { ...props, ref: api, onRowDrag: progress, onAfterDragRow: after, onChangeData: changed }) });
  app.config.errorHandler = error => errors.push(error); app.mount(host); await nextTick();
  cleanup.push(() => { app.unmount(); host.remove(); });
  api.value!.setSortState({ columnId: 'name', direction: 'asc' }); await nextTick();
  expect(errors).toEqual([]);
  const source = host.querySelector('tr[data-comins-row-data-index="2"] [aria-label="Move row"]')!;
  const destination = host.querySelector('tr[data-comins-group-index="1"] td')!;
  return { host, data, groups, groupId, before, progress, after, changed, reordered, membership, source, destination, errors };
}
function assertMetadata(view: Pick<Awaited<ReturnType<typeof mount>>, 'before' | 'progress' | 'after' | 'data'>, result: 'moved' | 'rejected') {
  for (const callback of [view.before, view.progress, view.after]) {
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback.mock.calls[0]![0]).toMatchObject({ sourceGroupId: 0, row: { id: 'c', dataIndex: 2, index: 0 } });
    expect(callback.mock.calls[0]![0].row.data).toBe(view.data[2]);
  }
  expect(view.after.mock.calls[0]![0]).toMatchObject({ result, reason: result === 'moved' ? 'drop' : 'invalid-target' });
}


function assertMovedSnapshot(view: Pick<Awaited<ReturnType<typeof mount>>, 'changed' | 'data'>) {
  expect(view.changed).toHaveBeenCalledTimes(1);
  const next: Row[] = view.changed.mock.calls[0]![0];
  expect(next).toEqual([view.data[0], view.data[1], { id: 'c', name: 'Beta', groupId: '0' }]);
  expect(next[0]).toBe(view.data[0]); expect(next[1]).toBe(view.data[1]); expect(next[2]).not.toBe(view.data[2]);
  expect(view.data).toEqual([{ id: 'a', name: 'Zulu', groupId: 0 }, { id: 'b', name: 'Alpha', groupId: '0' }, { id: 'c', name: 'Beta', groupId: 0 }]);
}

describe('Vue Group index boundary (G09)', () => {
  it.each(['-1', '0.5', '99', 'NaN', 'Infinity'])('does not resolve an invalid/stale DOM group index %s', async index => {
    const view = await mount<Group>([{ id: 0, label: 'Zero' }, { id: '0', label: 'String zero' }], group => group.id);
    view.destination.closest('tr')!.setAttribute('data-comins-group-index', index); pointAt(view.destination);
    pointer(view.source, 'pointerdown'); view.groupId.mockClear();
    // Observe the gesture synchronously: later render projections legitimately resolve every Group.
    pointer(window, 'pointermove', 40); pointer(window, 'pointerup', 40);
    expect(view.groupId).not.toHaveBeenCalled(); assertMetadata(view, 'rejected');
    expect(view.changed).not.toHaveBeenCalled(); expect(view.reordered).not.toHaveBeenCalled();
    await nextTick(); expect(view.errors).toEqual([]); expect(view.data[2]!.groupId).toBe(0);
  });

  it('moves a sorted row into the typed string-zero group while preserving its source coordinates', async () => {
    const view = await mount<Group>([{ id: 0, label: 'Zero' }, { id: '0', label: 'String zero' }], group => group.id);
    pointAt(view.destination); pointer(view.source, 'pointerdown'); view.groupId.mockClear();
    pointer(window, 'pointermove', 40); pointer(window, 'pointerup', 40);
    expect(view.groupId).toHaveBeenCalledWith(view.groups[1]); assertMetadata(view, 'moved');
    assertMovedSnapshot(view);
    expect(view.data[2]!.groupId).toBe(0); expect(view.reordered).not.toHaveBeenCalled();
    await nextTick(); expect(view.errors).toEqual([]);
  });

  it('passes an actual undefined Group value at a valid index to its declared resolver', async () => {
    const view = await mount<Group | undefined>([{ id: 0, label: 'Zero' }, undefined], group => group?.id ?? '0');
    pointAt(view.destination); pointer(view.source, 'pointerdown'); view.groupId.mockClear();
    pointer(window, 'pointermove', 40); pointer(window, 'pointerup', 40);
    expect(view.groupId).toHaveBeenCalledWith(undefined); assertMetadata(view, 'moved');
    assertMovedSnapshot(view);
    await nextTick(); expect(view.errors).toEqual([]);
  });

  it('preserves the source group reorder index and does not emit Row drag lifecycle callbacks', async () => {
    const view = await mount<Group>([{ id: 0, label: 'Zero' }, { id: '0', label: 'String zero' }], group => group.id);
    const source = view.host.querySelector('tr[data-comins-group-index="1"] [aria-label="Move group"]')!;
    pointAt(view.host.querySelector('tr[data-comins-group-index="0"] td')!);
    pointer(source, 'pointerdown'); pointer(window, 'pointermove', 40); pointer(window, 'pointerup', 40);
    expect(view.reordered).toHaveBeenCalledExactlyOnceWith([view.groups[1], view.groups[0]], {
      fromIndex: 1, toIndex: 0, groupId: '0', targetGroupId: 0, reason: 'move',
    });
    expect(view.before).not.toHaveBeenCalled(); expect(view.progress).not.toHaveBeenCalled(); expect(view.after).not.toHaveBeenCalled();
    expect(view.changed).not.toHaveBeenCalled(); await nextTick(); expect(view.errors).toEqual([]);
  });
});
