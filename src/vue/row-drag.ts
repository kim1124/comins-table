import { onBeforeUnmount, ref, watch, type Ref } from 'vue';
import { resolveCoreTreePointerPosition } from '../core/selection/navigation';
import { applyCominsDragScroll, captureCominsPointer, registerCominsPointerListeners, startCominsPointerFrames } from '../browser/pointer';
import type { createVueStateBridge } from './state';
import type { CominsTableProps } from './types';
import type { VueAfterRowDragPayload, VueRowDragPayload, VueRowDragTarget } from './feature-types';
import type { VueTransferOutcome } from './transfer-types';

export function useVueRowDrag<TData extends object, TGroup = unknown>(props: CominsTableProps<TData, TGroup>,
  bridge: ReturnType<typeof createVueStateBridge<TData, TGroup>>, viewport: Ref<HTMLElement | undefined>,
  disabled: (row: ReturnType<typeof bridge.getRows>[number]) => boolean,
  transfer?: (x: number, y: number, id: string | number, group?: boolean) => VueTransferOutcome,
  callbacks: { onRowDrag?: (payload: VueRowDragPayload<TData>) => void;
    onAfterDragRow?: (payload: VueAfterRowDragPayload<TData>) => void } = {},
) {
  const dragging = ref<string | number | null>(null), target = ref<string | number | null>(null);
  type Result = VueAfterRowDragPayload<TData>['result'];
  type Reason = VueAfterRowDragPayload<TData>['reason'];
  let finishActive: ((event: PointerEvent | null, result: Result, reason: Reason) => void) | undefined;
  const stop = () => finishActive?.(null, 'rejected', 'stale-target');

  function begin(event: PointerEvent, row: ReturnType<typeof bridge.getRows>[number]) {
    if (event.defaultPrevented || event.button !== 0 || props.loading || (!row.group && disabled(row))) return;
    const payload = { index: row.visibleIndex,
      sourceGroupId: row.group ? row.rowId : props.rowGrouping?.getRowGroupId(row.row, row.dataIndex),
      sourceTableId: props.tableTransfer?.tableId,
      row: { data: row.row, dataIndex: row.dataIndex, id: row.rowId, index: row.visibleIndex } };
    if (!row.group && (props.onBeforeRowDrag?.({ ...payload, event }) === false || event.defaultPrevented)) return;
    event.preventDefault(); stop();
    const data = bridge.state.value.rows, source = bridge.getRows(), owner = event.currentTarget as HTMLElement;
    const release = captureCominsPointer(owner, event.pointerId);
    let moved = false, finished = false, x = event.clientX, y = event.clientY, lastTime = 0;
    let lastTarget: VueRowDragTarget | undefined;
    let lastEvent = event;
    let cleanup = () => {};
    const finish = (pointerEvent: PointerEvent | null, result: Result, reason: Reason) => {
      if (finished) return;
      finished = true; cleanup(); finishActive = undefined;
      dragging.value = null; target.value = null;
      if (!row.group) callbacks.onAfterDragRow?.({ ...payload, event: pointerEvent, result, reason,
        ...(lastTarget ? { target: { ...lastTarget } } : {}) });
    };
    finishActive = finish;
    const update = () => {
      const hit = owner.ownerDocument.elementFromPoint?.(x, y)?.closest<HTMLElement>('tr[data-comins-row-data-index],tr[data-comins-group-index]');
      const own = hit?.closest('.comins-table__body-viewport') === viewport.value;
      const groupIndex = hit?.dataset.cominsGroupIndex === undefined ? -1 : Number(hit.dataset.cominsGroupIndex);
      const grouping = props.rowGrouping;
      const groupId = own && grouping && Number.isInteger(groupIndex) && groupIndex >= 0 && groupIndex < grouping.groups.length
        ? grouping.getGroupId(grouping.groups[groupIndex]!) : undefined;
      const dataIndex = own && hit?.dataset.cominsRowDataIndex !== undefined ? Number(hit.dataset.cominsRowDataIndex) : undefined;
      const rowId = dataIndex === undefined ? undefined : bridge.state.value.rowIds[dataIndex];
      target.value = groupId ?? rowId ?? null;
      const next: VueRowDragTarget = groupId !== undefined ? { groupId, valid: true }
        : rowId !== undefined ? { rowId, dataIndex, valid: true } : { valid: false };
      if (!lastTarget || next.rowId !== lastTarget.rowId || next.groupId !== lastTarget.groupId
        || next.dataIndex !== lastTarget.dataIndex || next.valid !== lastTarget.valid) {
        lastTarget = next;
        if (!row.group) callbacks.onRowDrag?.({ ...payload, event: lastEvent, target: { ...next } });
      }
    };
    const frames = typeof requestAnimationFrame === 'function' ? startCominsPointerFrames(time => {
      if (moved && viewport.value) {
        const bounds = viewport.value.getBoundingClientRect();
        applyCominsDragScroll(viewport.value, { top: bounds.top, bottom: bounds.bottom, clientY: y, deltaMs: lastTime ? time - lastTime : 16 });
        update();
      }
      lastTime = time;
    }) : () => {};
    const remove = registerCominsPointerListeners({
      keyCapture: true,
      move: next => {
        if (next.pointerId !== event.pointerId || next.buttons !== 1) return;
        lastEvent = next; x = next.clientX; y = next.clientY;
        moved ||= Math.hypot(x - event.clientX, y - event.clientY) >= 4;
        if (moved) { dragging.value = row.rowId; update(); }
      },
      up: end => {
        if (end.pointerId !== event.pointerId) return;
        lastEvent = end; x = end.clientX; y = end.clientY;
        if (!moved) { finish(end, 'cancelled', 'unchanged'); return; }
        update();
        if (bridge.state.value.rows !== data) { finish(end, 'rejected', 'stale-target'); return; }
        const transferred = transfer?.(x, y, row.rowId, !!row.group);
        if (transferred) {
          lastTarget = transferred.target;
          finish(end, transferred.moved ? 'moved' : 'rejected', transferred.reason);
          return;
        }
        const to = target.value;
        if (to === null) { finish(end, 'rejected', 'invalid-target'); return; }
        let changed = false;
        if (row.group) changed = bridge.moveGroup(row.rowId, to);
        else if (props.tree) {
          const element = owner.ownerDocument.elementFromPoint?.(x, y)?.closest<HTMLElement>('tr[data-comins-row-data-index]');
          const rect = element?.getBoundingClientRect();
          changed = bridge.moveTree(row.rowId, to, resolveCoreTreePointerPosition(rect ? (y - rect.top) / rect.height : .5, props.tree.rowDrag?.allowReparent));
        } else if (lastTarget?.groupId !== undefined) {
          changed = bridge.moveRowToGroup(row.rowId, lastTarget.groupId);
        } else {
          const targetIndex = source.findIndex(entry => entry.rowId === to);
          if (targetIndex >= 0) {
            bridge.ref.setMoveTargetRow(targetIndex, row.visibleIndex);
            changed = data.some((item, index) => item !== bridge.state.value.rows[index]);
          }
        }
        finish(end, changed ? 'moved' : 'cancelled', changed ? 'drop' : 'unchanged');
      },
      cancel: end => { if (end.pointerId === event.pointerId) finish(end, 'cancelled', 'pointer-cancel'); },
      blur: () => finish(null, 'cancelled', 'blur'),
      key: key => { if (key.key === 'Escape') { key.preventDefault(); finish(null, 'cancelled', 'escape'); } },
    });
    cleanup = () => { frames(); remove(); release(); };
  }
  watch(() => [props.data, props.columns, props.rowProps, props.pagination, props.columnFiltering, bridge.state.value.sortModel], stop);
  onBeforeUnmount(() => finishActive?.(null, 'cancelled', 'pointer-cancel'));
  return { begin, dragging, target };
}
