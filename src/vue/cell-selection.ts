import { computed, onBeforeUnmount, watch, type Ref } from 'vue';
import { getCellRangeBounds, selectCell, selectCellRange, selectRow, selectRows } from '../core/selection/state';
import { focusCominsPointerTarget, registerCominsPointerListeners } from '../browser/pointer';
import type { CominsCellAddress } from '../model';
import type { createVueStateBridge } from './state';
import type { CominsTableProps } from './types';

/** Vue owns gesture lifetime; selection transitions and rectangle bounds stay in Core. */
export function useVueSelection<TData extends object, TGroup = unknown>(input: {
  props: CominsTableProps<TData, TGroup>; bridge: ReturnType<typeof createVueStateBridge<TData, TGroup>>;
  viewport: Ref<HTMLElement | undefined>;
}) {
  const { props, bridge, viewport } = input;
  const order = computed(() => bridge.getRows().map(row => row.rowId));
  const bounds = computed(() => bridge.state.value.selection.range
    ? getCellRangeBounds(bridge.state.value, bridge.state.value.selection.range, order.value) : null);
  const discrete = computed(() => {
    const selected = new Map<CominsCellAddress['rowId'], Set<string>>();
    const value = bridge.state.value.selection;
    for (const cell of value.cells?.length ? value.cells : value.cell ? [value.cell] : []) {
      if (!selected.has(cell.rowId)) selected.set(cell.rowId, new Set());
      selected.get(cell.rowId)!.add(cell.columnId);
    }
    return selected;
  });
  function selected(address: CominsCellAddress) { return props.cellSelection !== false && (discrete.value.get(address.rowId)?.has(address.columnId) ?? false); }
  function inRange(row: number, column: number) {
    const value = bounds.value;
    return Boolean(props.cellSelection !== false && value && row >= value.rowStart && row <= value.rowEnd && column >= value.columnStart && column <= value.columnEnd);
  }
  let rowAnchor: CominsCellAddress['rowId'] | undefined;
  function choose(event: MouseEvent | KeyboardEvent, address: CominsCellAddress) {
    bridge.commit(current => {
      let next = current;
      const anchor = current.selection.cell;
      if (props.rowSelectionOnClick !== false) {
        const first = rowAnchor === undefined ? -1 : order.value.indexOf(rowAnchor), last = order.value.indexOf(address.rowId);
        next = event.shiftKey && first >= 0 && last >= 0
          ? selectRows(current, order.value.slice(Math.min(first, last), Math.max(first, last) + 1))
          : selectRow(current, address.rowId, { multi: event.ctrlKey || event.metaKey, toggle: event.ctrlKey || event.metaKey });
      }
      return props.cellSelection === false ? next : event.shiftKey && anchor
        ? selectCellRange(next, { anchor, focus: address })
        : selectCell(next, address, { multi: event.ctrlKey || event.metaKey, toggle: event.ctrlKey || event.metaKey });
    });
    rowAnchor = address.rowId;
  }
  function context(address: CominsCellAddress, columnIndex: number) {
    const retained = selected(address) || inRange(order.value.indexOf(address.rowId), columnIndex);
    bridge.commit(current => {
      const next = props.rowSelectionOnClick === false || current.selection.rowIds.includes(address.rowId)
        ? current : selectRow(current, address.rowId);
      return props.cellSelection === false || retained ? next : selectCell(next, address);
    });
    rowAnchor = address.rowId;
  }
  function contextRow(rowId: CominsCellAddress['rowId']) {
    bridge.commit(current => props.rowSelectionOnClick === false || current.selection.rowIds.includes(rowId)
      ? current : selectRow(current, rowId));
    rowAnchor = rowId;
  }
  let stopGesture = () => {};
  let moved = false;
  let resetClick: number | undefined;
  function consumeClick() {
    if (!moved) return false;
    moved = false;
    return true;
  }
  function begin(event: PointerEvent, address: CominsCellAddress) {
    if (props.cellSelection === false || props.loading || event.defaultPrevented || event.button !== 0 || event.pointerType === 'touch') return;
    stopGesture();
    moved = false;
    if (resetClick !== undefined) window.clearTimeout(resetClick);
    const element = event.currentTarget as HTMLElement;
    event.preventDefault();
    element.ownerDocument.getSelection()?.removeAllRanges();
    focusCominsPointerTarget(element);
    if (event.shiftKey) return;
    let last = address;
    let x = event.clientX, y = event.clientY;
    const update = () => {
      const cell = element.ownerDocument.elementFromPoint?.(x, y)?.closest<HTMLElement>('td[data-comins-owned-cell]');
      if (!cell || cell.closest('.comins-table__body-viewport') !== viewport.value) return;
      const rowId = bridge.state.value.rowIds[Number(cell.dataset.cominsDataIndex)];
      const columnId = cell.dataset.cominsColumnId;
      if (rowId === undefined || columnId === undefined || (last.rowId === rowId && last.columnId === columnId)) return;
      last = { rowId, columnId }; moved = true;
      bridge.commit(current => selectCellRange(current, { anchor: address, focus: last }));
    };
    const stopListeners = registerCominsPointerListeners({
      move: move => { if (move.pointerId !== event.pointerId) return; if (move.buttons !== 1) { stopGesture(); return; } x = move.clientX; y = move.clientY; update(); },
      up: end => { if (end.pointerId === event.pointerId) { stopGesture(); resetClick = window.setTimeout(() => { moved = false; resetClick = undefined; }, 0); } },
      cancel: end => { if (end.pointerId === event.pointerId) stopGesture(); },
      blur: () => stopGesture(), key: key => { if (key.key === 'Escape') stopGesture(); },
    });
    stopGesture = () => { stopListeners(); stopGesture = () => {}; };
  }
  const stopWatch = watch([() => props.data, () => props.columns, () => props.columnGroups,
    () => props.getRowId, () => props.cellSelection, () => props.loading,
    () => bridge.state.value.sortModel, () => bridge.state.value.columnOrder, () => bridge.state.value.columnState], () => {
    stopGesture(); rowAnchor = undefined;
  }, { flush: 'sync' });
  onBeforeUnmount(() => { stopGesture(); stopWatch(); if (resetClick !== undefined) window.clearTimeout(resetClick); });
  return { choose, context, contextRow, begin, consumeClick, selected, inRange };
}
