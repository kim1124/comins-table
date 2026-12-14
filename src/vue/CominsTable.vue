<script setup lang="ts" generic="TData extends object, TGroup = unknown">
import { computed, getCurrentInstance, h, onBeforeUnmount, onBeforeUpdate, onUnmounted, onUpdated, ref, useAttrs, watch, type VNodeChild } from 'vue';
import { getCominsHeaderRows, getCominsVisibleColumns } from '../core/layout/columns';
import { useVueColumnPinning } from './pinning';
import { useVueColumnInteractions } from './column-interactions';
import { setCominsScrollLeft, createCominsDetailFocusRestorer } from '../browser/scroll';
import { useVueFillGesture } from './fill-gesture';
import FillHandle from './FillHandle.vue';
import TransferFeedback from './TransferFeedback.vue';
import FilterControl from './FilterControl.vue';
import { useVueRowDrag } from './row-drag';
import { useVueTreeDrag } from './tree-drag';
import TreeCellContent from './TreeCellContent.vue';
import { useVueTransfer } from './transfer';
import { useVueViewportRequests } from './viewport';
import { useVueLoading } from './loading';
import { useVueFeatures } from './features';
import { BuiltInComponents } from './built-in-components';
import { createRadioScope } from './radio-identity';
import type { ComponentConfig } from './component-types';
import type { VueRowDragPayload, VueAfterRowDragPayload } from './feature-types';
import { useVueSelection } from './cell-selection';
import { selectRow } from '../core/selection/state';
import { getAriaSortState, getNextSortModel } from '../table-state';
import type { CominsTreeNode } from '../tree';
import type { CominsRowId, CominsColumnLayout, CominsSelectionState, CominsSortModel, CominsSortState } from '../model';
import { createVueCellPayload, formatVueCell, getVueNativeAttributes, getVueHeaderAttributes, validateVueTableInput, type VueRuntimeColumn } from './model';
import { useVueStateBridge } from './state';
import { createRenderArea } from './render-content';
import { CominsColumnMoveIcon, CominsSortIcon } from './icons';
import { useVueVirtualization } from './virtualization';
import type {
  CominsCellEventPayload, CominsCellRenderPayload, CominsCellSlotPayload, CominsContentSlotPayload,
  CominsHeaderRenderPayload, CominsHeaderSlotPayload, CominsRowEventPayload, CominsTableProps, CominsTreeSlotPayload, VueTableOptions,
} from './types';

defineOptions({ inheritAttrs: false });
const props = withDefaults(defineProps<CominsTableProps<TData, TGroup>>(), {
  showHeader: true, persistHeaderWhenEmpty: true, loading: false, multiSort: false, rowSelectionOnClick: true, cellSelection: true, virtualized: false, showColumnMoveHandle: true,
});
// withDefaults의 generic union 멤버 접근은 never로 축소될 수 있다.
// 공개 SFC 입력은 union을 유지하고 내부 읽기만 동일 proxy의 안전한 상위 타입을 쓴다.
const options: Readonly<VueTableOptions<TData, TGroup>> = props;
const slots = defineSlots<{
  cell?: (payload: CominsCellSlotPayload<TData>) => VNodeChild;
  header?: (payload: CominsHeaderSlotPayload<TData>) => VNodeChild;
  loading?: (payload: CominsContentSlotPayload) => VNodeChild;
  empty?: (payload: CominsContentSlotPayload) => VNodeChild;
  'tree-leading'?: (payload: CominsTreeSlotPayload<TData>) => VNodeChild;
  'tree-content'?: (payload: CominsTreeSlotPayload<TData>) => VNodeChild;
  'tree-trailing'?: (payload: CominsTreeSlotPayload<TData>) => VNodeChild;
}>();
const emit = defineEmits<{
  'change-tree-data': [nodes: CominsTreeNode<TData>[]];
  'change-expanded-row-ids': [ids: CominsRowId[]];
  'clipboard-error': [error: Error];
  'change-data': [data: TData[]];
  'change-selection': [selection: CominsSelectionState];
  'change-column-layout': [layout: CominsColumnLayout];
  'change-sort': [sort: CominsSortState | null];
  'change-sort-model': [sortModel: CominsSortModel];
  'click-cell': [payload: CominsCellEventPayload<TData>];
  'click-row': [payload: CominsRowEventPayload<TData>];
  'context-menu-cell': [payload: CominsCellEventPayload<TData>];
  'context-menu-row': [payload: CominsRowEventPayload<TData>];
  'double-click-cell': [payload: CominsCellEventPayload<TData>];
  'double-click-row': [payload: CominsRowEventPayload<TData>];
  'key-down-cell': [payload: CominsCellEventPayload<TData, KeyboardEvent>];
  'key-down-row': [payload: CominsRowEventPayload<TData, KeyboardEvent>];
  'row-drag': [payload: VueRowDragPayload<TData>];
  'after-drag-row': [payload: VueAfterRowDragPayload<TData>];
}>();
const attrs = useAttrs();
const instance = getCurrentInstance();
const root = ref<HTMLElement>();
const radioScope = createRadioScope();
onUnmounted(() => radioScope.dispose());
const viewport = ref<HTMLElement>();
const header = ref<HTMLElement>();
const footer = ref<HTMLElement>();
const horizontalScrollbar = ref<HTMLElement>();
const validate = () => {
  validateVueTableInput({ ...props, ...attrs }, Object.keys(slots));
  return true;
};
validate();
function hasDataWriter() { const listeners=instance?.vnode.props;return !!(options.viewportDatasource?.onChangeData || (options.tree ? listeners?.onChangeTreeData || listeners?.onChangeTreeDataOnce : listeners?.onChangeData || listeners?.onChangeDataOnce)); }
const bridge = useVueStateBridge(() => props, {
  isEditable: () => hasDataWriter() && !props.loadingMore,
  onChangeTreeData: nodes => emit('change-tree-data', nodes),
  onClipboardError: error => emit('clipboard-error', error),
  onChangeData: data => emit('change-data', data),
  onChangeSelection: selection => emit('change-selection', selection),
  onChangeColumnLayout: layout => emit('change-column-layout', layout),
  onChangeSort: sort => emit('change-sort', sort),
  onChangeSortModel: sortModel => emit('change-sort-model', sortModel),
}, 'pre');
defineExpose(bridge.ref);

const GroupContent = createRenderArea<{ id: string }>();
const headerRows = computed(() => getCominsHeaderRows(bridge.state.value));
function groupLabel(id: string) { return props.columnGroups?.find(group => group.id === id)?.label; }
function leafHeader(id: string) {
  const index = columns.value.findIndex(column => column.id === id);
  return index < 0 ? [] : [{ column: columns.value[index]!, index }];
}
const CellContent = createRenderArea<CominsCellRenderPayload<TData>>();
const HeaderContent = createRenderArea<CominsHeaderRenderPayload<TData>>();
const StateContent = createRenderArea<Record<never, never>>();
const allRows = computed(() => bridge.getEntries());
const renderedHeaderVisible = computed(() => props.showHeader && (props.persistHeaderWhenEmpty || allRows.value.length > 0 || props.loading));
const skeletonRows = computed(() => Math.max(1, Math.floor(props.skeletonRowCount ?? Math.min(Math.max(1, props.pagination?.pageSize ?? bridge.state.value.pagination.pageSize), 5))));
const infiniteLoadingRowVisible = computed(() => !props.rowGrouping && !props.columnFiltering && (props.infiniteScroll || props.lazyLoad)
  && props.loadingMore && props.hasMoreRows && allRows.value.length > 0);
const columns = computed(() => {
  const metadata = new Map(bridge.columns.value.map(column => [column.id, column]));
  return getCominsVisibleColumns(bridge.state.value).flatMap(column => {
    const definition = metadata.get(column.id);
    return definition ? [props.viewportDatasource ? {...definition,sort:false} : definition] : [];
  });
});
const features = useVueFeatures(props, bridge, columns);
const internalFilterColumnId = ref<string | null>(null);
const filterControlled = computed(() => options.columnFiltering?.openColumnId !== undefined);
const openFilterColumnId = computed(() => filterControlled.value ? options.columnFiltering?.openColumnId ?? null : internalFilterColumnId.value);
// Releasing control continues from the last effective state, not an older local popup.
watch(() => options.columnFiltering?.openColumnId, columnId => {
  if (columnId !== undefined) internalFilterColumnId.value = columnId;
}, { immediate: true, flush: 'sync' });
function requestFilterColumn(columnId: string | null) {
  if (!filterControlled.value) internalFilterColumnId.value = columnId;
  options.columnFiltering?.onChangeOpenColumnId?.(columnId);
}
watch(() => [options.columnFiltering, columns.value, renderedHeaderVisible.value] as const, () => {
  if (!filterControlled.value && (!options.columnFiltering || !renderedHeaderVisible.value
    || !columns.value.some(column => column.id === internalFilterColumnId.value && column.filter))) internalFilterColumnId.value = null;
});
const columnWidths = computed(() => columns.value.map(column => bridge.state.value.columnState[column.id]?.width ?? column.width ?? 160));
const virtual = useVueVirtualization({ props, rows: allRows, viewport, header, columnWidths });
const rows = virtual.rows;
const viewportEndRowKey = computed(() => {
  const range = virtual.range.value;
  const last = rows.value.at(-1);
  if (!last || last.placeholder || (!last.group && features.expanded(last))) return undefined;
  const bodyHeight = virtual.viewportHeight.value;
  if (props.virtualized) {
    const lastLogical = options.viewportDatasource
      ? last.absoluteIndex === options.viewportDatasource.data.rowCount - 1
      : last.key === allRows.value.at(-1)?.key;
    return lastLogical && range.physicalScrollHeight >= bodyHeight - 1 ? last.key : undefined;
  }
  // Detail and loading rows also occupy body space; short content retains its
  // last separator above the remaining empty area, matching the React filler.
  const renderedHeight = rows.value.reduce((height, row) => height + row.height, 0)
    + (infiniteLoadingRowVisible.value ? props.rowHeight ?? 36 : 0);
  return renderedHeight >= bodyHeight ? last.key : undefined;
});
const horizontalOverflow = computed(() => virtual.containerWidth.value > 0 && virtual.tableWidth.value > virtual.containerWidth.value + .5);
function syncHorizontal(requested: number) {
  const containers = [viewport.value, header.value, footer.value, horizontalScrollbar.value].filter((element): element is HTMLElement => !!element);
  const maximum = Math.min(...containers.map(element => Math.max(0, element.scrollWidth - element.clientWidth)));
  const left = Math.max(0, Math.min(requested, Number.isFinite(maximum) ? maximum : 0));
  for (const element of containers) if (Math.abs(element.scrollLeft - left) > .5) setCominsScrollLeft(element, left);
  return left;
}
function scrollBody() { syncHorizontal(viewport.value?.scrollLeft ?? 0); virtual.scroll(); loadingState.scroll(); }
function wheelBody(event: WheelEvent) {
  if (!horizontalOverflow.value) return;
  const delta = Math.abs(event.deltaX) > .01 ? event.deltaX : event.shiftKey ? event.deltaY : 0;
  if (Math.abs(delta) <= .01) return;
  const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.value?.clientWidth ?? 1 : 1;
  const before = viewport.value?.scrollLeft ?? 0;
  if (Math.abs(syncHorizontal(before + delta * scale) - before) > .5) event.preventDefault();
}
// DOM widths can change without a scroll event after layout/visibility updates.
watch([virtual.tableWidth, virtual.containerWidth, () => props.summary, () => props.showHeader], () => syncHorizontal(viewport.value?.scrollLeft ?? 0), { flush: 'post' });
const retryViewport = useVueViewportRequests(() => props.viewportDatasource, computed(() => ({ startIndex: virtual.range.value.startIndex, endIndex: virtual.range.value.endIndex })));

const pinning = useVueColumnPinning({ state: bridge.state, columns, widths: columnWidths, containerWidth: virtual.containerWidth, viewport });
const gestures = useVueColumnInteractions({ bridge, header, columns, locked: pinning.locked, resizeMax: pinning.resizeMax, groupLabel });
// Preserve renderer/component identity while the source is an inert placeholder.
// Captured input also blocks programmatic events in environments without native inert.
function blockColumnPlaceholder(event: Event) {
  event.preventDefault(); event.stopPropagation();
  if (event.type === 'focus' && event.target instanceof HTMLElement) event.target.blur();
}
const columnPlaceholderBoundary = Object.fromEntries([
  'Beforeinput', 'Blur', 'Change', 'Click', 'Contextmenu', 'Dblclick', 'Focus', 'Input',
  'Keydown', 'Keypress', 'Keyup', 'Mousedown', 'Mousemove', 'Mouseout', 'Mouseover', 'Mouseup',
  'Pointercancel', 'Pointerdown', 'Pointermove', 'Pointerout', 'Pointerover', 'Pointerup',
  'Reset', 'Scroll', 'Submit', 'Touchcancel', 'Touchend', 'Touchmove', 'Touchstart', 'Wheel',
].map(name => [`on${name}Capture`, blockColumnPlaceholder]));
const loadingState = useVueLoading(props, viewport);
const transfer = useVueTransfer(props, bridge, root, viewport);
function detailId(key: string, part: 'toggle' | 'content') {
  return `${transfer.instanceId}-detail-${encodeURIComponent(key)}-${part}`;
}
const rowDrag = useVueRowDrag(props, bridge, viewport, features.disabled, transfer.transfer, {
  onRowDrag: payload => emit('row-drag', payload),
  onAfterDragRow: payload => emit('after-drag-row', payload),
});
const treeWriter = ref(hasDataWriter());
onBeforeUpdate(() => { treeWriter.value = hasDataWriter(); });
const treeDrag = useVueTreeDrag({ props, bridge, root, viewport, hasWriter: () => treeWriter.value, disabled: features.disabled,
  draggable: row => features.rowValue('draggable', row), revealRow: virtual.revealRow,
  onRowDrag: payload => emit('row-drag', payload), onAfterDragRow: payload => emit('after-drag-row', payload) });
const fillGesture = useVueFillGesture(props,bridge,viewport,addressAtPoint);
const selection = useVueSelection({ props, bridge, viewport });
type RowEntry = ReturnType<typeof bridge.getRows>[number];
const selectionHandled = new WeakSet<Event>();

function cellPayload(row: RowEntry, column: VueRuntimeColumn<TData>, index: number) {
  return features.payload(row, column, index);
}
function headerPayload(column: VueRuntimeColumn<TData>, index: number): CominsHeaderRenderPayload<TData> {
  const sortIndex = bridge.state.value.sortModel.findIndex(rule => rule.columnId === column.id);
  return {
    column: { definition: column, field: column.field, id: column.id, index, label: column.label },
    layout: { hidden: false, width: bridge.state.value.columnState[column.id]?.width },
    sort: { count: bridge.state.value.sortModel.length, enabled: Boolean(column.sort),
      direction: bridge.state.value.sortModel[sortIndex]?.direction ?? null,
      priority: sortIndex < 0 ? null : sortIndex + 1 },
  };
}
function cellRender(row: RowEntry, column: VueRuntimeColumn<TData>, index: number) {
  const render = column.cell?.render;
  if (!render) return undefined;
  return () => render(cellPayload(row, column, index));
}
function cellDefault(row: RowEntry, column: VueRuntimeColumn<TData>, index: number) {
  const payload = cellPayload(row, column, index);
  const content = formatVueCell(column, payload);
  return column.cell?.components?.length ? h(BuiltInComponents, { components: column.cell.components as readonly ComponentConfig<object>[], payload, content, radioContext: { scope: radioScope, area: 'cell', rowKey: row.key, columnId: column.id }, requestRowSelection: (event: MouseEvent | KeyboardEvent, exclusive: boolean) => {
    if(features.cellProps(row, column, index).disabled)return false;
    if (exclusive) bridge.commit(current => selectRow(current, row.rowId)); else selectFromEvent(event, row);
    return true;
  } }) : content;
}
function resolvedCell(row: RowEntry, column: VueRuntimeColumn<TData>, index: number) {
  return h(CellContent, { payload: cellPayload(row, column, index), render: cellRender(row, column, index),
    slot: slots.cell, defaultRender: () => cellDefault(row, column, index) });
}
function headerDefault(column: VueRuntimeColumn<TData>, index: number) {
  return column.header?.components?.length ? h(BuiltInComponents, { components: column.header.components as readonly ComponentConfig<object>[], payload: headerPayload(column, index), content: column.label, header: true, radioContext: { scope: radioScope, area: 'header', rowKey: null, columnId: column.id } }) : column.label;
}
function rowPayload<TEvent extends Event>(event: TEvent, row: RowEntry): CominsRowEventPayload<TData, TEvent> {
  return { event, index: row.visibleIndex,
    row: { data: row.row, dataIndex: row.absoluteIndex ?? row.dataIndex, id: row.rowId, index: row.visibleIndex } };
}
function interactive(event: Event) {
  const target = event.target instanceof Element ? event.target : null;
  const boundary = event.currentTarget instanceof Element ? event.currentTarget : null;
  const label = target?.closest('label');
  if (label instanceof HTMLLabelElement && label.control && boundary?.contains(label)) return true;
  const control = target?.closest('input,textarea,select,button,a[href],[contenteditable]:not([contenteditable="false"]),[tabindex],[role="button"],[role="checkbox"],[role="switch"],[role="menuitem"]');
  return Boolean(control && boundary?.contains(control) && control !== boundary && !control.hasAttribute('data-comins-owned-cell'));
}
function selectFromEvent(event: MouseEvent | KeyboardEvent, row: RowEntry) {
  if (features.disabled(row)) return;
  if (props.rowSelectionOnClick && !selectionHandled.has(event)) {
    bridge.commit(current => selectRow(current, row.rowId,
      { multi: event.ctrlKey || event.metaKey, toggle: event.ctrlKey || event.metaKey }));
    selectionHandled.add(event);
  }
}
function clickCell(event: MouseEvent, row: RowEntry, column: VueRuntimeColumn<TData>, index: number) {
  if (features.cellProps(row, column, index).disabled) { event.preventDefault(); event.stopPropagation(); return; }
  if (interactive(event) || event.defaultPrevented) return;
  if (selection.consumeClick()) { event.stopPropagation(); return; }
  selection.choose(event, { rowId: row.rowId, columnId: column.id });
  selectionHandled.add(event);
  const payload = cellPayload(row, column, index);
  emit('click-cell', { ...rowPayload(event, row), column: payload.column, value: payload.value });
  // Preserve React's cell-listener ownership: a registered cell callback
  // prevents the same click from also invoking the row callback.
  if (instance?.vnode.props?.onClickCell || instance?.vnode.props?.onClickCellOnce) event.stopPropagation();
}
function clickRow(event: MouseEvent, row: RowEntry) {
  if (features.disabled(row) || interactive(event) || event.defaultPrevented) return;
  selectFromEvent(event, row);
  emit('click-row', rowPayload(event, row));
}
function doubleCell(event: MouseEvent, row: RowEntry, column: VueRuntimeColumn<TData>, index: number) {
  if (features.cellProps(row, column, index).disabled) { event.preventDefault(); event.stopPropagation(); return; }
  if (interactive(event)) return;
  const payload = cellPayload(row, column, index);
  emit('double-click-cell', { ...rowPayload(event, row), column: payload.column, value: payload.value });
  if (instance?.vnode.props?.onDoubleClickCell || instance?.vnode.props?.onDoubleClickCellOnce) event.stopPropagation();
}
function doubleRow(event: MouseEvent, row: RowEntry) {
  if (!features.disabled(row) && !interactive(event)) emit('double-click-row', rowPayload(event, row));
}
function contextCell(event: MouseEvent, row: RowEntry, column: VueRuntimeColumn<TData>, index: number) {
  if (features.cellProps(row, column, index).disabled) { event.preventDefault(); event.stopPropagation(); return; }
  if (interactive(event) || event.defaultPrevented) return;
  selection.context({ rowId: row.rowId, columnId: column.id }, index);
  selectionHandled.add(event);
  const payload = cellPayload(row, column, index);
  emit('context-menu-cell', { ...rowPayload(event, row), column: payload.column, value: payload.value });
  if (instance?.vnode.props?.onContextMenuCell || instance?.vnode.props?.onContextMenuCellOnce) event.stopPropagation();
}
function contextRow(event: MouseEvent, row: RowEntry) {
  if (features.disabled(row) || interactive(event) || event.defaultPrevented) return;
  if (!selectionHandled.has(event)) selection.contextRow(row.rowId);
  emit('context-menu-row', rowPayload(event, row));
}
function keyboardContext(event: KeyboardEvent) {
  if ((event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) || event.defaultPrevented || interactive(event)) return false;
  const handlers = instance?.vnode.props;
  if (!handlers?.onContextMenuCell && !handlers?.onContextMenuCellOnce && !handlers?.onContextMenuRow && !handlers?.onContextMenuRowOnce) return false;
  event.preventDefault(); event.stopPropagation();
  const target = event.currentTarget as HTMLElement;
  const bounds = target.getBoundingClientRect();
  target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: bounds.left + bounds.width / 2, clientY: bounds.top + bounds.height / 2 }));
  return true;
}
function keyCell(event: KeyboardEvent, row: RowEntry, column: VueRuntimeColumn<TData>) {
  const index = columns.value.findIndex(candidate => candidate.id === column.id);
  if (features.cellProps(row, column, index).disabled) { event.preventDefault(); event.stopPropagation(); return; }
  if (interactive(event)) return;
  const payload = cellPayload(row, column, index);
  emit('key-down-cell', { ...rowPayload(event, row), column: payload.column, value: payload.value });
  if (!event.defaultPrevented) keyboardContext(event);
  // Row notification runs on the actual bubbled event, before Table's default
  // keyboard selection. A cell callback can veto selection with preventDefault.
}
function keyRow(event: KeyboardEvent, row: RowEntry) {
  if (features.disabled(row)) { event.preventDefault(); return; }
  if (interactive(event)) return;
  emit('key-down-row', rowPayload(event, row));
  if (keyboardContext(event)) return;
  if ((event.key !== 'Enter' && event.key !== ' ') || event.defaultPrevented) return;
  event.preventDefault();
  const cell = event.target instanceof Element ? event.target.closest<HTMLElement>('td[data-comins-owned-cell]') : null;
  if (cell?.parentElement === event.currentTarget && cell.dataset.cominsColumnId) {
    selection.choose(event, { rowId: row.rowId, columnId: cell.dataset.cominsColumnId });
  } else selectFromEvent(event, row);
}
function copy(event: ClipboardEvent) {
  if (props.clipboard && !props.loading) bridge.clipboard.copy(event);
}
function paste(event: ClipboardEvent) {
  if (!props.clipboardPaste || !props.cellSelection || props.loading || props.loadingMore || event.defaultPrevented) return;
  if (!hasDataWriter()) return;
  const cell = event.target instanceof Element ? event.target.closest<HTMLElement>('td[data-comins-owned-cell]') : null;
  if (!cell || cell.closest('.comins-table__body-viewport') !== viewport.value) return;
  const rowId = bridge.state.value.rowIds[Number(cell.dataset.cominsDataIndex)];
  if (rowId !== undefined && cell.dataset.cominsColumnId !== undefined) bridge.clipboard.paste(event, { rowId, columnId: cell.dataset.cominsColumnId });
}
function fillSource() {
  const current = bridge.state.value.selection;
  return current.range ?? (current.cell && (current.cells?.length ?? 0) <= 1 ? { anchor: current.cell, focus: current.cell } : null);
}
function fillAt(row: RowEntry, index: number) {
  if (!props.fillHandle || props.loading || !props.cellSelection || !hasDataWriter()) return false;
  const range = fillSource(); if (!range) return false;
  const order = bridge.getRows().map(row => row.rowId);
  return row.visibleIndex === Math.max(order.indexOf(range.anchor.rowId), order.indexOf(range.focus.rowId)) && index === Math.max(columns.value.findIndex(column => column.id === range.anchor.columnId), columns.value.findIndex(column => column.id === range.focus.columnId));
}
function addressAtPoint(x:number,y:number) {
  const cell = root.value?.ownerDocument.elementFromPoint(x,y)?.closest<HTMLElement>('td[data-comins-owned-cell]');
  if (!cell || cell.closest('.comins-table__body-viewport') !== viewport.value) return null;
  const rowId = bridge.state.value.rowIds[Number(cell.dataset.cominsDataIndex)];
  return rowId === undefined || cell.dataset.cominsColumnId === undefined ? null : {rowId,columnId:cell.dataset.cominsColumnId};
}
function sortColumn(event: MouseEvent, column: VueRuntimeColumn<TData>) {
  if (props.viewportDatasource || !column.sort || gestures.isPlaceholder(column.id) || event.defaultPrevented || gestures.consumeSortClick(column.id)) return;
  bridge.ref.setSortModel(getNextSortModel(bridge.ref.getSortModel(), column.id, props.multiSort && event.shiftKey));
}
function headerAria(column: VueRuntimeColumn<TData>, key: 'aria-label' | 'aria-labelledby') {
  const value = column.header?.props?.[key];
  return value === undefined ? undefined : String(value);
}
function clickHeader(event: MouseEvent, column: VueRuntimeColumn<TData>) {
  if (gestures.isPlaceholder(column.id)) { event.preventDefault(); return; }
  column.header?.props?.onClick?.(event);
  if (!interactive(event)) sortColumn(event, column);
}
function keyHeader(event: KeyboardEvent, column: VueRuntimeColumn<TData>) {
  if (gestures.isPlaceholder(column.id)) { event.preventDefault(); return; }
  column.header?.props?.onKeydown?.(event);
  if (event.target !== event.currentTarget || event.defaultPrevented || !column.sort || props.viewportDatasource) return;
  if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
    event.preventDefault();
    bridge.ref.setSortModel(getNextSortModel(bridge.ref.getSortModel(), column.id, props.multiSort && event.shiftKey));
  }
}
function columnStyle(column: VueRuntimeColumn<TData>) {
  const width = bridge.state.value.columnState[column.id]?.width ?? column.width;
  return { width: width === undefined ? undefined : `${width}px`,
    minWidth: column.minWidth === undefined ? undefined : `${column.minWidth}px`,
    maxWidth: column.maxWidth === undefined ? undefined : `${column.maxWidth}px` };
}

// Keyed moves preserve component state but browsers may clear focus when a
// focused row/cell is physically moved. Restore only a surviving owned node,
// and do not override a new focus explicitly chosen by user content.
const detailFocusRestorer=createCominsDetailFocusRestorer();
let focused: HTMLElement | null = null;
let textSelection: [number, number, HTMLInputElement['selectionDirection']] | null = null;
onBeforeUpdate(() => {
  const active = root.value?.ownerDocument.activeElement;
  const detail = active instanceof Element ? active.closest<HTMLElement>('[data-comins-detail-owner]') : null;
  if (detail && !bridge.getRows().some(row => row.key === detail.dataset.cominsDetailOwner && features.expanded(row))) {
    const toggleId = detailId(detail.dataset.cominsDetailOwner!, 'toggle');
    // 재배치 뒤에도 오래된 Element 대신 같은 Table 안의 최신 disclosure를 조회한다.
    detailFocusRestorer.restore(detail, () => {
      const toggle = root.value?.ownerDocument.getElementById(toggleId);
      return toggle instanceof HTMLButtonElement && root.value?.contains(toggle) ? toggle : null;
    });
  }

  focused = active instanceof HTMLElement && root.value?.contains(active) ? active : null;
  textSelection = focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement
    ? focused.selectionStart === null || focused.selectionEnd === null ? null
      : [focused.selectionStart, focused.selectionEnd, focused.selectionDirection]
    : null;
});
onUpdated(() => {
  if (focused?.isConnected && root.value?.contains(focused)) {
    const document = focused.ownerDocument;
    if (document.activeElement === document.body || document.activeElement === document.documentElement) {
      focused.focus({ preventScroll: true });
      if (textSelection && (focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement)) {
        focused.setSelectionRange(textSelection[0], textSelection[1], textSelection[2] ?? undefined);
      }
    }
  }
  focused = null;
  textSelection = null;
});
onBeforeUnmount(() => { detailFocusRestorer.dispose(); focused = null; textSelection = null; });
</script>

<template>
  <div v-if="validate()" ref="root" v-bind="getVueNativeAttributes({ ...props, ...attrs })" :class="['comins-table', theme?.className, props.class]"
    :style="[{ '--comins-table-row-height': `${rowHeight ?? 36}px`, fontSize: theme?.density === 'compact' ? '11px' : theme?.density === 'spacious' ? '13px' : 'var(--comins-font-size-base,12px)' }, theme?.style, props.style]"
    :data-comins-table-instance-id="transfer.instanceId" :data-comins-transfer-table-id="options.tableTransfer?.tableId" :data-comins-transfer-scope="options.tableTransfer?.scope" :data-density="theme?.density" :aria-busy="loading" @copy="copy" @paste="paste">
    <div v-if="renderedHeaderVisible" ref="header" class="comins-table__header" :style="{ overflow: 'hidden', width: virtual.containerWidth.value ? `${virtual.containerWidth.value}px` : undefined, maxWidth: '100%' }">
      <table class="comins-table__table" :style="{ width: `${virtual.tableWidth.value}px`, tableLayout: 'fixed' }">
        <colgroup><col v-for="column in columns" :key="column.id" :style="columnStyle(column)" /></colgroup>
        <thead class="comins-table__thead comins-table__header">
          <tr v-for="(headerRow, depth) in headerRows" :key="depth">
            <template v-for="cell in headerRow" :key="cell.kind === 'group' ? `group:${cell.groupId}` : `column:${cell.columnId}`">
            <th v-if="cell.kind === 'group'" class="comins-table__th" scope="colgroup" :colspan="cell.colSpan" :rowspan="cell.rowSpan"
              v-bind="gestures.headerAttrs(cell.groupId, true)" :aria-label="gestures.isPlaceholder(cell.groupId, true) ? gestures.placeholderText(cell.groupId, true) : undefined"
              :data-comins-group-id="cell.groupId" :data-column-position-locked="pinning.locked(cell.groupId, true) ? 'true' : undefined"
              :data-comins-pinned="pinning.pin(cell.groupId, true).pinned" :data-comins-pin-boundary="pinning.pin(cell.groupId, true).boundary ? 'true' : undefined" :style="pinning.style(cell.groupId, true)"
              @pointerdown="!interactive($event) && gestures.beginMove($event, cell.group, false, true)">
              <span aria-hidden="true" class="comins-column-drop-marker" />
              <span class="comins-table__header-content" :inert="gestures.isPlaceholder(cell.groupId, true) || undefined"
                :aria-hidden="gestures.isPlaceholder(cell.groupId, true) ? 'true' : undefined"
                v-bind="gestures.isPlaceholder(cell.groupId, true) ? columnPlaceholderBoundary : {}">
                <span class="comins-table__header-slot" data-comins-header-slot="left">
                  <span v-if="showColumnMoveHandle && !pinning.locked(cell.groupId, true)" class="comins-column-move-handle" aria-hidden="true"
                    :data-testid="`group-move-handle-${cell.groupId}`" @click.stop @pointerdown.stop.prevent="gestures.beginMove($event, cell.group, true, true)"><CominsColumnMoveIcon /></span>
                </span>
                <span class="comins-table__header-label"><GroupContent :payload="{ id: cell.groupId }" :default-render="() => groupLabel(cell.groupId)" /></span>
                <span /><span />
              </span>
              <span v-if="gestures.isPlaceholder(cell.groupId, true)" class="comins-column-placeholder-label" aria-hidden="true">{{ gestures.placeholderText(cell.groupId, true) }}</span>
              <span class="comins-table__resize" aria-hidden="true" :data-testid="`resize-group-${cell.groupId}`"
                @click.stop @pointerdown.stop="gestures.beginResize($event, cell.group, true)"><span class="comins-table__resize-line" /></span>
            </th>
            <template v-else>
            <th v-for="{ column, index } in leafHeader(cell.columnId)" :key="column.id" class="comins-table__th" scope="col"
              v-bind="{ ...getVueHeaderAttributes(column.header?.props, gestures.isPlaceholder(column.id)), ...gestures.headerAttrs(column.id) }"
              :class="column.header?.props?.class"
              :aria-label="gestures.isPlaceholder(column.id) ? gestures.placeholderText(column.id) : headerAria(column, 'aria-label')"
              :aria-labelledby="gestures.isPlaceholder(column.id) ? undefined : headerAria(column, 'aria-labelledby')"
              :colspan="cell.colSpan" :rowspan="cell.rowSpan" :data-comins-column-parent-group-id="cell.groupId"
              :style="[column.header?.props?.style, columnStyle(column), pinning.style(column.id)]" :data-comins-column-id="column.id"
              :data-comins-pinned="pinning.pin(column.id).pinned" :data-comins-pin-boundary="pinning.pin(column.id).boundary ? 'true' : undefined" :data-sortable="column.sort ? 'true' : 'false'"
              :aria-sort="column.sort ? getAriaSortState(bridge.state.value.sortModel, column.id) : undefined"
              :tabindex="column.sort && !gestures.isPlaceholder(column.id) ? 0 : undefined" @keydown="keyHeader($event, column)"
              @pointerdown="!interactive($event) && gestures.beginMove($event, column)"
              :data-column-position-locked="pinning.locked(column.id) ? 'true' : undefined"
              @click="clickHeader($event, column)">
              <span aria-hidden="true" class="comins-column-drop-marker" />
              <span class="comins-table__header-content" :inert="gestures.isPlaceholder(column.id) || undefined"
                :aria-hidden="gestures.isPlaceholder(column.id) ? 'true' : undefined"
                v-bind="gestures.isPlaceholder(column.id) ? columnPlaceholderBoundary : {}">
              <span class="comins-table__header-slot" data-comins-header-slot="left">
              <span v-if="showColumnMoveHandle && !pinning.locked(column.id)" class="comins-column-move-handle"
                aria-hidden="true" :data-testid="`column-move-handle-${column.id}`"
                @click.stop @pointerdown.stop.prevent="gestures.beginMove($event, column, true)"><CominsColumnMoveIcon /></span>
              </span>
              <span class="comins-table__header-label">
                <HeaderContent :payload="headerPayload(column, index)" :render="column.header?.render"
                  :slot="slots.header" :default-render="() => headerDefault(column, index)" />
              </span>
              <span class="comins-sort-meta" data-sort-visible="true">
              <button v-if="column.sort" class="comins-table-icon-button comins-sort-indicator" type="button"
                style="display: inline-flex; opacity: 1; transform: none"
                :data-sort-state="headerPayload(column, index).sort.direction ?? 'none'" data-sort-visible="true"
                :aria-label="`Sort ${typeof column.label === 'string' ? column.label : column.id}`"
                @click.stop="sortColumn($event, column)">
                <CominsSortIcon :direction="headerPayload(column, index).sort.direction" />
              </button>
              <span v-if="headerPayload(column, index).sort.priority !== null && bridge.state.value.sortModel.length > 1"
                class="comins-sort-priority" aria-hidden="true">{{ headerPayload(column, index).sort.priority }}</span>
              </span>
              <span class="comins-table__header-slot" data-comins-header-slot="right"><FilterControl v-if="options.columnFiltering && column.filter && !gestures.isPlaceholder(column.id)" :column-id="column.id" :kind="column.filter.kind" :model="options.columnFiltering.model" :on-change="options.columnFiltering.onChangeModel" :open="openFilterColumnId === column.id" :on-open-change="requestFilterColumn" :owner="root" /></span>
              </span>
              <span v-if="gestures.isPlaceholder(column.id)" class="comins-column-placeholder-label" aria-hidden="true">{{ gestures.placeholderText(column.id) }}</span>
              <span class="comins-table__resize" aria-hidden="true" :data-testid="`resize-${column.id}`"
                :data-resizing="gestures.resizing.value === column.id ? 'true' : undefined"
                @click.stop @pointerdown.stop="gestures.beginResize($event, column)">
                <span class="comins-table__resize-line" />
              </span>
            </th>
            </template>
            </template>
          </tr>
        </thead>
      </table>
    </div>
    <div ref="viewport" class="comins-table__body-viewport" :data-virtualized="virtualized ? 'true' : 'false'"
      :data-horizontal-overflow="horizontalOverflow ? 'true' : undefined" :style="{ overflowX: horizontalOverflow ? 'hidden' : 'auto', overflowY: 'auto', flex: '1 1 auto', height: body?.height ? `${body.height}px` : virtualized ? '360px' : undefined }" @scroll="scrollBody" @wheel="wheelBody">
      <div v-if="virtualized" class="comins-table__body-virtual-sizer" :style="{ height: `${virtual.range.value.physicalScrollHeight}px`, width: `${virtual.tableWidth.value}px` }" />
      <table :class="['comins-table__table', 'comins-table__body-table', { 'comins-table__body-table--virtualized': virtualized }]"
        :aria-rowcount="options.viewportDatasource?.data.rowCount ?? allRows.length" :style="{ width: `${virtual.tableWidth.value}px`, tableLayout: 'fixed',
          transform: virtualized ? `translateY(${virtual.range.value.renderOffset}px)` : undefined }">
        <colgroup><col v-for="column in columns" :key="column.id" :style="columnStyle(column)" /></colgroup>
        <tbody class="comins-table__tbody">
          <tr v-for="skeletonIndex in loading && allRows.length === 0 ? skeletonRows : 0" :key="`loading-skeleton-${skeletonIndex}`" aria-hidden="true"
            class="comins-table__tr comins-table__skeleton-row" data-testid="loading-skeleton-row" :data-comins-row-parity="skeletonIndex % 2 === 1 ? 'even' : 'odd'" :style="{ height: `${rowHeight ?? 36}px` }">
            <td v-for="column in columns" :key="column.id" class="comins-table__td comins-table__skeleton-cell" :data-testid="`loading-skeleton-cell-${skeletonIndex - 1}-${column.id}`"
              :data-comins-pinned="pinning.pin(column.id).pinned" :style="[{ height: `${rowHeight ?? 36}px` }, pinning.style(column.id)]"><span class="comins-table__skeleton-block" /></td>
            <td v-if="columns.length === 0" class="comins-table__td comins-table__skeleton-cell"><span class="comins-table__skeleton-block" /></td>
          </tr>
          <template v-for="row in rows" :key="row.key">
          <tr v-if="row.placeholder" class="comins-table__tr" :style="{height: `${row.height}px`}" data-comins-viewport-placeholder><td class="comins-table__td" :colspan="Math.max(1,columns.length)"><button v-if="options.viewportDatasource?.data.requests.some(request => request.status === 'error' && row.visibleIndex >= request.startIndex && row.visibleIndex < request.endIndex)" type="button" @click="retryViewport(row.visibleIndex)">Retry</button><span v-else role="status">Loading row {{ row.visibleIndex + 1 }}</span></td></tr>
          <tr v-else-if="row.group" :data-comins-group-index="options.rowGrouping?.groups.findIndex(group => options.rowGrouping?.getGroupId(group) === row.group?.id)"
            class="comins-table__tr comins-table__group-row" :class="[row.group.props?.class, { 'comins-table__tr--viewport-end': viewportEndRowKey === row.key }]" :style="{ ...row.group.props?.style, height: `${row.height}px` }">
            <td class="comins-table__td comins-table__group-cell" :colspan="Math.max(1, columns.length)">
              <span class="comins-row-group-cell-content">
                <button v-if="options.rowGrouping?.groupDraggable" type="button" aria-label="Move group" @click.stop @pointerdown.stop="rowDrag.begin($event,row)">⋮</button>
                <button type="button" :aria-expanded="row.group.expanded" :aria-label="`Toggle group ${row.group.id}`"
                  :disabled="options.rowGrouping?.expandedGroupIds !== undefined && !options.rowGrouping.onChangeExpandedGroupIds"
                  @click="bridge.toggleGroup(row.group.id)">{{ row.group.expanded ? '−' : '+' }}</button>
                <span class="comins-row-group-content">
                  <StateContent v-if="row.group.custom" :payload="{}" :default-render="() => row.group?.label" />
                  <template v-else>
                    <span class="comins-row-group-label"><StateContent :payload="{}" :default-render="() => row.group?.label" /></span>
                    <span class="comins-row-group-count">{{ row.group.count }} Rows</span>
                    <template v-for="(value, columnId) in row.group.aggregateValues" :key="columnId">
                      <span v-if="value !== null" class="comins-row-group-aggregate">{{ String(bridge.state.value.columns.find(column => column.id === columnId)?.label ?? columnId) }}: {{ value }}</span>
                    </template>
                  </template>
                </span>
              </span>
            </td>
          </tr>
          <tr v-else :class="['comins-table__tr', features.rowValue('class', row), { 'comins-row-selected': bridge.state.value.selection.rowIds.includes(row.rowId), 'comins-table__tr--viewport-end': viewportEndRowKey === row.key }]"
            :aria-disabled="features.disabled(row) || undefined" :aria-selected="bridge.state.value.selection.rowIds.includes(row.rowId)" :aria-rowindex="row.visibleIndex + 1"
            :data-comins-row-key="row.key" :data-comins-row-auto-height="row.auto ? 'true' : undefined"
            :style="[{ height: row.auto ? undefined : `${row.baseHeight}px` }, features.rowValue('style', row)]"
            :data-comins-row-data-index="row.dataIndex" :data-comins-row-parity="row.visibleIndex % 2 === 0 ? 'even' : 'odd'"
            :data-row-dragging="(row.tree ? treeDrag.source.value : rowDrag.dragging.value) === row.rowId || undefined" :data-row-drop-target="(row.tree ? treeDrag.target.value : rowDrag.target.value) === row.rowId || undefined"
            :data-comins-tree-drop="treeDrag.target.value === row.rowId ? treeDrag.preview.value?.context.position : undefined"
            :data-comins-tree-drop-valid="treeDrag.target.value === row.rowId ? String(treeDrag.preview.value?.valid) : undefined"
            :data-selected-row="bridge.state.value.selection.rowIds.includes(row.rowId) ? 'true' : undefined"
            :tabindex="features.disabled(row) ? -1 : 0" :data-disabled="features.disabled(row) ? 'true' : undefined"
            :data-row-draggable="(row.tree ? treeDrag.available(row) : !features.disabled(row) && features.rowValue('draggable', row)) ? 'true' : 'false'"
            :data-comins-row-custom-background="features.rowValue('style', row)?.background !== undefined || features.rowValue('style', row)?.backgroundColor !== undefined ? 'true' : undefined"
            @click="clickRow($event, row)" @dblclick="doubleRow($event, row)" @contextmenu="contextRow($event, row)" @keydown="keyRow($event, row)">
            <td v-for="{ column, index } in features.cells(row)" :key="column.id" :class="['comins-table__td', features.cellProps(row, column, index).class, { 'comins-cell-range-selected': selection.inRange(viewportDatasource ? row.dataIndex : row.visibleIndex, index), 'comins-cell-fill-preview': fillGesture.isPreview({ rowId: row.rowId, columnId: column.id }) }]" :tabindex="features.cellProps(row, column, index).disabled ? -1 : 0"
              :colspan="features.cellProps(row, column, index).colSpan" :aria-disabled="features.cellProps(row, column, index).disabled || undefined"
              @mouseenter="features.showTooltip($event, row, column, index)" @mouseleave="features.tooltip.value = null"
              data-comins-owned-cell :data-comins-column-id="column.id" :data-comins-data-index="row.dataIndex"
              :data-selected="selection.selected({ rowId: row.rowId, columnId: column.id }) ? 'true' : undefined"
              :data-range-selected="selection.inRange(viewportDatasource ? row.dataIndex : row.visibleIndex, index) ? 'true' : undefined"
              @keydown="keyCell($event, row, column)"
              @pointerdown="!features.cellProps(row, column, index).disabled && !interactive($event) && selection.begin($event, { rowId: row.rowId, columnId: column.id })"
              :data-comins-pinned="pinning.pin(column.id).pinned" :data-comins-pin-boundary="pinning.pin(column.id).boundary ? 'true' : undefined" :style="[columnStyle(column), { position: 'relative', height: row.auto ? 'auto' : `${row.baseHeight}px`, boxSizing: 'border-box',
                whiteSpace: row.auto ? 'normal' : 'nowrap', paddingTop: row.auto ? undefined : '0', paddingBottom: row.auto ? undefined : '0' }, pinning.style(column.id), features.cellProps(row, column, index).style]"
              @click="clickCell($event, row, column, index)" @dblclick="doubleCell($event, row, column, index)" @contextmenu="contextCell($event, row, column, index)">
              <button v-if="index === 0 && row.tree && treeDrag.available(row)" type="button" class="comins-row-drag-handle" aria-label="Move row"
                data-comins-tree-drag-handle :data-comins-tree-drag-key="row.key" :data-testid="`row-drag-handle-${String(row.rowId)}`"
                @click.stop @pointerdown.stop="treeDrag.pointerDown($event, row)" @keydown.stop="treeDrag.keyDown($event, row)">⋮</button>
              <button v-else-if="index === 0 && !row.tree && features.rowValue('draggable', row) && !features.disabled(row)" type="button" class="comins-row-drag-handle" aria-label="Move row" @click.stop @pointerdown.stop="rowDrag.begin($event, row)" @keydown.stop>⋮</button>
              <button v-if="index === 0 && features.expandable(row)" type="button" class="comins-row-detail-expander" :id="detailId(row.key, 'toggle')" :aria-controls="features.expanded(row) ? detailId(row.key, 'content') : undefined" :aria-expanded="!!features.expanded(row)" :disabled="!instance?.vnode.props?.onChangeExpandedRowIds && !instance?.vnode.props?.onChangeExpandedRowIdsOnce" aria-label="Toggle row detail" @click.stop="emit('change-expanded-row-ids', features.expanded(row) ? (expandedRowIds ?? []).filter(id => id !== row.rowId) : [...(expandedRowIds ?? []), row.rowId])" @pointerdown.stop @keydown.stop>{{ features.expanded(row) ? '−' : '+' }}</button>
              <FillHandle v-if="fillAt(row,index) && fillSource()" :source="fillSource()!" :row-ids="bridge.getRows().map(row => row.rowId)" :column-ids="columns.map(column => column.id)" :on-begin="fillGesture.begin" :consume-click="fillGesture.consumeClick" :on-fill="bridge.fill" :on-direction="bridge.ref.fillSelection" />
              <TreeCellContent v-if="index === 0 && row.tree" :entry="row.tree" :default-render="() => resolvedCell(row, column, index)"
                :leading="slots['tree-leading']" :content="slots['tree-content']" :trailing="slots['tree-trailing']" :on-toggle="() => bridge.toggleTree(row.rowId)" />
              <CellContent v-else :payload="cellPayload(row, column, index)" :render="cellRender(row, column, index)"
                :slot="slots.cell" :default-render="() => cellDefault(row, column, index)" />
            </td>
          </tr>
          <tr v-if="!row.group && !row.placeholder && features.expanded(row)" :data-comins-detail-owner="row.key" class="comins-table__tr comins-table__detail-row" :data-comins-detail-key="row.detailAuto ? row.key : undefined">
            <td class="comins-table__td comins-table__detail-cell" :colspan="Math.max(1, columns.length)" :style="{ height: row.detailAuto ? undefined : `${row.detailHeight}px` }"><div class="comins-table__row-detail" :id="detailId(row.key, 'content')" role="region" :aria-labelledby="detailId(row.key, 'toggle')" :style="{ height: row.detailAuto ? undefined : `${row.detailHeight}px`, overflow: 'auto' }"><StateContent :payload="{}" :default-render="() => renderRowDetail?.(features.detail(row))" /></div></td>
          </tr>
          </template>
          <tr v-if="infiniteLoadingRowVisible" class="comins-table__tr comins-table__infinite-loading-row" :style="{ height: `${rowHeight ?? 36}px` }">
            <td class="comins-table__td comins-table__infinite-loading-cell" :colspan="Math.max(1, columns.length)" data-testid="data-table-infinite-loading-row">
              <span class="comins-table__loading-spinner" data-testid="data-table-infinite-loading-spinner" /><span>Loading more</span>
            </td>
          </tr>
          <tr v-if="rows.length === 0 && !loading" class="comins-table__tr comins-table__empty-state-row">
            <td class="comins-table__td comins-table__empty-state-cell" :colspan="Math.max(1, columns.length)">
              <div class="comins-table__empty-state" data-testid="data-table-empty-state">
                <StateContent :payload="{}" :render="emptyContent?.render" :slot="slots.empty" :default-render="() => 'No rows'" />
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-if="summary" ref="footer" aria-label="Table summary" class="comins-table__summary" :style="{ width: virtual.containerWidth.value ? `${virtual.containerWidth.value}px` : undefined, maxWidth: '100%' }">
      <table class="comins-table__table comins-table__summary-table" :style="{ width: `${virtual.tableWidth.value}px`, tableLayout: 'fixed' }">
        <colgroup><col v-for="column in columns" :key="column.id" :style="columnStyle(column)" /></colgroup>
        <tfoot><tr class="comins-table__summary-row" :class="summary.class" :style="summary.style">
          <template v-for="cell in features.summary.value" :key="cell.id">
            <td v-for="(fragment, index) in pinning.fragments(cell.startIndex, cell.colSpan)" :key="fragment.startIndex" class="comins-table__td comins-table__summary-cell" :class="cell.class" :colspan="fragment.colSpan"
              :data-comins-summary-column-id="index === 0 ? cell.id : undefined" :data-testid="index === 0 ? `summary-cell-${cell.id}` : undefined"
              :data-comins-pinned="fragment.pinned" :data-comins-pin-boundary="fragment.boundary ? 'true' : undefined"
              :style="[cell.style, fragment.pinned ? { position: 'sticky', [fragment.pinned]: `${fragment.offset ?? 0}px` } : undefined]">
              <StateContent v-if="index === 0" :payload="{}" :default-render="() => cell.content" />
            </td>
          </template>
        </tr></tfoot>
      </table>
    </div>
    <div v-if="horizontalOverflow" ref="horizontalScrollbar" class="comins-table__horizontal-scrollbar" data-testid="table-horizontal-scrollbar" role="region" aria-label="Table horizontal scroll" tabindex="0"
      :style="{ width: `${virtual.containerWidth.value}px` }" @scroll="syncHorizontal(($event.currentTarget as HTMLElement).scrollLeft)">
      <div class="comins-table__horizontal-scrollbar-content" aria-hidden="true" :style="{ width: `${virtual.tableWidth.value}px` }" />
    </div>
<component :is="features.TooltipContent" />
    <TransferFeedback v-if="transfer.feedback.value" :content="transfer.feedback.value.content"
      :x="transfer.feedback.value.x" :y="transfer.feedback.value.y" />
    <span v-if="tree" class="comins-table__sr-only" aria-live="polite" role="status">{{ treeDrag.announcement.value }}</span>
    <div v-if="gestures.ghost.value" class="comins-column-move-ghost" data-testid="column-move-ghost" aria-hidden="true"
      :style="{ left: `${gestures.ghost.value.x + 12}px`, top: `${gestures.ghost.value.y + 12}px` }">
      <CominsColumnMoveIcon /><span class="comins-column-move-ghost__label">{{ gestures.ghost.value.label }}</span>
    </div>
    <div v-if="loadingState.pending.value && !loading && !loadingMore" role="status">Loading more</div>
    <div v-if="loadingState.error.value" role="alert">{{ loadingState.error.value.message }}<button type="button" @click="loadingState.retry">Retry</button></div>
    <div v-if="loading" class="comins-table__loading-overlay" role="status" data-testid="data-table-loading-overlay">
      <StateContent :payload="{}" :render="loadingContent?.render" :slot="slots.loading"
        :default-render="() => h('span', { class: 'comins-table__loading-spinner', 'data-testid': 'data-table-loading-spinner' })" />
    </div>
  </div>
</template>
