import { validateComponents } from './component-validation';
import { validateVueCellProps } from './cell-props';
import type { CominsTableRuntimeColumn } from '../core/model';
import type { CominsComponentRowPayload } from '../model';
import { normalizeColumns } from '../core/layout/columns';
import { getNestedFieldValue } from '../core/state/access';
import type { VueFieldPath, VueFieldValue } from './field-path';
import type { CominsCellRenderPayload, CominsTableColumn, CominsTableProps } from './types';

const optionKeys = new Set([
  'loadingMore', 'hasMoreRows', 'infiniteScroll', 'infiniteScrollThreshold', 'lazyLoad', 'lazyLoadThreshold', 'lazyLoadBatchSize', 'onLoadMore', 'onLazyLoad',
  'data', 'columns', 'columnGroups', 'getRowId', 'showHeader', 'persistHeaderWhenEmpty', 'skeletonRowCount', 'showColumnMoveHandle', 'loading', 'multiSort',
  'rowSelectionOnClick', 'cellSelection', 'clipboard', 'clipboardPaste', 'class', 'style', 'theme', 'virtualized', 'loadingContent', 'emptyContent',
  'tableTransfer', 'viewportDatasource', 'tree', 'rowGrouping', 'fillHandle', 'pagination', 'columnFiltering', 'rowProps', 'onBeforeRowDrag', 'summary', 'expandedRowIds', 'renderRowDetail', 'isRowExpandable', 'rowDetailHeight',
  'body', 'rowHeight', 'bufferSize', 'estimatedRowHeight', 'getRowHeight', 'estimatedRowDetailHeight',
]);
// Wrapper-global HTML attributes and real DOM listeners may fall through in T4.
// Table modes such as onLazyLoad must not be mistaken for arbitrary DOM events.
const nativeKeys = new Set([
  'id', 'title', 'role', 'tabindex', 'tabIndex', 'dir', 'lang', 'hidden', 'inert',
  'accesskey', 'accessKey', 'draggable', 'spellcheck', 'spellCheck',
  'contenteditable', 'contentEditable', 'translate', 'autocapitalize', 'autofocus',
  'enterkeyhint', 'inputmode', 'nonce', 'slot', 'part', 'exportparts',
  'itemid', 'itemprop', 'itemref', 'itemscope', 'itemtype',
]);
const nativeEvents = new Set([
  'abort', 'animationcancel', 'animationend', 'animationiteration', 'animationstart',
  'auxclick', 'beforeinput', 'beforetoggle', 'blur', 'cancel', 'change', 'click', 'close',
  'compositionend', 'compositionstart', 'compositionupdate', 'contextmenu', 'copy', 'cut',
  'dblclick', 'drag', 'dragend', 'dragenter', 'dragleave', 'dragover', 'dragstart', 'drop',
  'error', 'focus', 'focusin', 'focusout', 'input', 'keydown', 'keypress', 'keyup', 'load',
  'mousedown', 'mouseenter', 'mouseleave', 'mousemove', 'mouseout', 'mouseover', 'mouseup',
  'paste', 'pointercancel', 'pointerdown', 'pointerenter', 'pointerleave', 'pointermove',
  'pointerout', 'pointerover', 'pointerup', 'gotpointercapture', 'lostpointercapture',
  'reset', 'scroll', 'scrollend', 'select', 'selectionchange', 'submit', 'toggle',
  'touchcancel', 'touchend', 'touchmove', 'touchstart', 'transitioncancel', 'transitionend',
  'transitionrun', 'transitionstart', 'wheel',
]);
const listenerKeys = new Set([
  'onChangeData', 'onChangeSelection', 'onChangeColumnLayout', 'onChangeSort',
  'onChangeTreeData', 'onChangeExpandedRowIds', 'onChangeSortModel', 'onClipboardError', 'onClickCell', 'onClickRow', 'onContextMenuCell', 'onContextMenuRow',
  'onDoubleClickCell', 'onDoubleClickRow', 'onKeyDownCell', 'onKeyDownRow', 'onRowDrag', 'onAfterDragRow',
]);
const columnKeys = new Set(['field', 'id', 'label', 'width', 'minWidth', 'maxWidth', 'hidden', 'lockPosition', 'pinned', 'sort', 'filter', 'cell', 'header']);

function nativeListener(key: string) {
  return key.startsWith('on') && nativeEvents.has(key.slice(2)
    .replace(/(?:Once|Capture|Passive)+$/u, '').toLowerCase());
}
function supportedListener(key: string) {
  return listenerKeys.has(key.replace(/Once$/u, '')) || nativeListener(key);
}

/** Declared native props are consumed by Vue and must still reach the wrapper.
 * Custom emits and class/style are deliberately handled on their own paths. */
export function getVueNativeAttributes(input: object): Record<string, unknown> {
  const attributes: Record<string, unknown> = {};
  for (const key of Object.keys(input)) {
    if (nativeKeys.has(key) || nativeListener(key) || key.startsWith('data-') || key.startsWith('aria-')) {
      const value: unknown = Reflect.get(input, key);
      if (value !== undefined) attributes[key] = value;
    }
  }
  return attributes;
}

const headerKeys = new Set(['class', 'style', 'colspan', 'colSpan', 'rowspan', 'rowSpan', 'scope', 'headers', 'abbr']);
function validateVueHeaderProps(value: unknown) {
  if (value === undefined) return;
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid Vue Header props');
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== 'string' || !(headerKeys.has(key) || nativeKeys.has(key) || nativeListener(key) || /^(?:aria|data)-[\w-]+$/u.test(key))) throw new Error('Invalid Vue Header prop');
    const property: unknown = Reflect.get(value, key);
    if (nativeListener(key) && property !== undefined && typeof property !== 'function') throw new Error('Invalid Vue Header listener');
    if (key === 'style' && property !== undefined && (!property || typeof property !== 'object' || Array.isArray(property))) throw new Error('Invalid Vue Header style');
  }
}

/** Header children, layout and gesture metadata remain owned by the table. */
export function getVueHeaderAttributes(input: object | undefined, placeholder: boolean): Record<string, unknown> {
  const attributes: Record<string, unknown> = {};
  if (!input) return attributes;
  for (const key of Object.keys(input)) {
    if (headerKeys.has(key) && !['headers', 'abbr'].includes(key) || ['tabindex', 'tabIndex', 'aria-sort', 'aria-label', 'aria-labelledby'].includes(key)
      || /^data-(?:comins-|column-|sort|filter)/u.test(key) || /^on(?:Click|Keydown|Pointerdown)(?:Once|Capture|Passive)*$/u.test(key)) continue;
    const value: unknown = Reflect.get(input, key);
    if (value !== undefined) attributes[key] = nativeListener(key) && typeof value === 'function' ? (event: Event) => { if (!placeholder) value(event); } : value;
  }
  return attributes;
}

function rejectUnsupportedKeys(value: object, allowed: ReadonlySet<string>) {
  if (Object.keys(value).some(key => !allowed.has(key))) {
    throw new Error('Unsupported Vue Table option in the minimum adapter');
  }
}
function validateRenderer(value: unknown, keys: readonly string[]) {
  if (value === undefined) return;
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Invalid Vue Table render configuration');
  }
  rejectUnsupportedKeys(value, new Set(keys));
  for (const key of keys) {
    const callback = Reflect.get(value, key);
    if (callback !== undefined && typeof callback !== 'function') {
      throw new Error('Invalid Vue Table render callback');
    }
  }
}

/** Validate JavaScript consumers too; unsupported modes must not silently do nothing. */
export function validateVueTableInput<TData extends object, TGroup = unknown>(input: CominsTableProps<TData, TGroup>, slotNames: readonly string[] = []) {
  for (const key of Object.keys(input)) {
    if (!optionKeys.has(key) && !nativeKeys.has(key) && !supportedListener(key)
      && !key.startsWith('data-') && !key.startsWith('aria-')) {
      throw new Error('Unsupported Vue Table option in the minimum adapter');
    }
  }
  for (const value of [input.lazyLoad, input.infiniteScroll, input.loadingMore, input.hasMoreRows]) {
    if (value !== undefined && typeof value !== 'boolean') throw new Error('Invalid Vue append loading flag');
  }
  for (const callback of [input.onLoadMore, input.onLazyLoad]) {
    if (callback !== undefined && typeof callback !== 'function') throw new Error('Invalid Vue append loading callback');
  }
  // Vue가 생략한 Boolean prop을 false로 정규화하므로 비활성 false는 허용한다.
  // 명시적 callback 또는 활성 loading 상태는 지원하지 않는 append 계약이다.
  const appendRestricted = input.tree || input.rowGrouping || input.columnFiltering || input.tableTransfer || input.viewportDatasource;
  if (appendRestricted && (input.lazyLoad || input.infiniteScroll || input.loadingMore || input.hasMoreRows
    || input.onLoadMore !== undefined || input.onLazyLoad !== undefined)) throw new Error('Unsupported Vue append loading combination');
  if (input.columnFiltering && input.rowProps?.draggable !== undefined && input.rowProps.draggable !== false) {
    throw new Error('Unsupported Vue Filtered row drag');
  }
  if ((input.tree || input.viewportDatasource) && (input.renderRowDetail !== undefined || input.expandedRowIds !== undefined
    || input.isRowExpandable !== undefined || input.rowDetailHeight !== undefined || input.estimatedRowDetailHeight !== undefined)) throw new Error('Unsupported Vue Detail combination');
  if(input.viewportDatasource){const config=input.viewportDatasource,data=config.data;if(!data || !Number.isSafeInteger(data.rowCount) || data.rowCount<0 || !Number.isSafeInteger(data.blockSize) || data.blockSize<1 || !Number.isSafeInteger(data.cacheSize) || data.cacheSize<1 || config.indices.length!==input.data.length || config.indices.some((value,index)=>!Number.isSafeInteger(value)||value<0||value>=data.rowCount||index>0&&value<=config.indices[index-1]!))throw new Error('Invalid Vue Viewport snapshot');}
  if(input.rowProps)for(const key of ['disabled','draggable'] as const){const value=input.rowProps[key];if(value!==undefined&&typeof value!=='boolean'&&typeof value!=='function')throw new Error('Invalid Vue row flag');}
  if (input.rowDetailHeight !== undefined && typeof input.rowDetailHeight !== 'function' && typeof input.rowDetailHeight !== 'number') throw new Error('Invalid Vue detail height');
  if (input.estimatedRowDetailHeight !== undefined && typeof input.estimatedRowDetailHeight !== 'number') throw new Error('Invalid Vue detail estimate');
  if(input.tableTransfer && (input.tree || input.viewportDatasource || input.columnFiltering || input.lazyLoad || input.infiniteScroll))throw new Error('Unsupported Vue transfer combination');
  if(input.viewportDatasource && (!input.viewportDatasource.data || !Array.isArray(input.viewportDatasource.indices) || typeof input.viewportDatasource.onRequest !== 'function' || typeof input.viewportDatasource.onChangeData !== 'function'))throw new Error('Unsupported Vue Viewport configuration');
  if(input.viewportDatasource && input.rowProps?.draggable!==undefined && input.rowProps.draggable!==false)throw new Error('Unsupported Vue Viewport row drag');
  if(input.viewportDatasource && (input.tree || input.rowGrouping || input.pagination || input.columnFiltering || input.renderRowDetail || input.summary || input.lazyLoad || input.infiniteScroll))throw new Error('Unsupported Vue Viewport combination');
  if (input.tree) { rejectUnsupportedKeys(input.tree, new Set(['nodes','defaultExpandAll','rowDrag'])); if (!Array.isArray(input.tree.nodes)) throw new Error('Invalid Vue tree'); if (input.rowGrouping || input.pagination || input.columnFiltering || input.renderRowDetail) throw new Error('Unsupported Vue tree mode combination'); }
  if (input.rowGrouping) { rejectUnsupportedKeys(input.rowGrouping, new Set(['groupDraggable','onChangeGroups','groups','getGroupId','getGroupLabel','getGroupRowProps','getRowGroupId','expandedGroupIds','onChangeExpandedGroupIds','aggregations','setRowGroupId','renderGroupContent'])); if(!Array.isArray(input.rowGrouping.groups) || typeof input.rowGrouping.getGroupId !== 'function' || typeof input.rowGrouping.getRowGroupId !== 'function') throw new Error('Invalid Vue row grouping'); if(input.pagination)throw new Error('Unsupported Vue grouped pagination'); }
  if (input.pagination) {
    rejectUnsupportedKeys(input.pagination, new Set(['pageIndex', 'pageSize']));
    if ((input.pagination.pageIndex !== undefined && (!Number.isInteger(input.pagination.pageIndex) || input.pagination.pageIndex < 0)) || (input.pagination.pageSize !== undefined && (!Number.isInteger(input.pagination.pageSize) || input.pagination.pageSize < 1))) throw new Error('Invalid Vue pagination');
  }
  if (input.columnFiltering) {
    const filtering = input.columnFiltering;
    rejectUnsupportedKeys(filtering, new Set(['model', 'onChangeModel', 'openColumnId', 'onChangeOpenColumnId']));
    if (!Array.isArray(filtering.model)) throw new Error('Invalid Vue filter model');
    if (filtering.openColumnId !== undefined && filtering.openColumnId !== null && typeof filtering.openColumnId !== 'string') throw new Error('Invalid Vue filter popup ID');
    for (const callback of [filtering.onChangeModel, filtering.onChangeOpenColumnId]) if (callback !== undefined && typeof callback !== 'function') throw new Error('Invalid Vue filter callback');
  }
  if (input.rowProps) rejectUnsupportedKeys(input.rowProps, new Set(['disabled', 'class', 'style', 'draggable']));
  for (const callback of [input.renderRowDetail, input.isRowExpandable]) if (callback !== undefined && typeof callback !== 'function') throw new Error('Invalid Vue detail renderer');
  if (input.expandedRowIds !== undefined && !Array.isArray(input.expandedRowIds)) throw new Error('Invalid Vue expanded rows');
  for (const flag of [input.clipboard, input.clipboardPaste]) if (flag !== undefined && typeof flag !== 'boolean') throw new Error('Invalid Vue clipboard flag');
  if (input.cellSelection !== undefined && typeof input.cellSelection !== 'boolean') throw new Error('Invalid Vue cell selection flag');
  if (input.virtualized !== undefined && typeof input.virtualized !== 'boolean') throw new Error('Invalid Vue virtualization flag');
  if (input.persistHeaderWhenEmpty !== undefined && typeof input.persistHeaderWhenEmpty !== 'boolean') throw new Error('Invalid Vue empty-header flag');
  if (input.skeletonRowCount !== undefined && !Number.isFinite(input.skeletonRowCount)) throw new Error('Invalid Vue skeleton row count');
  for (const value of [input.rowHeight, input.estimatedRowHeight, input.body?.height]) {
    if (value !== undefined && (!Number.isFinite(value) || value <= 0)) throw new Error('Invalid Vue row/viewport height');
  }
  if (input.body !== undefined) {
    if (!input.body || typeof input.body !== 'object' || !Number.isFinite(input.body.height) || input.body.height <= 0) {
      throw new Error('Vue body requires a finite positive height');
    }
    rejectUnsupportedKeys(input.body, new Set(['height']));
  }
  if (input.bufferSize !== undefined && (!Number.isInteger(input.bufferSize) || input.bufferSize < 0)) throw new Error('Invalid Vue buffer size');
  if (input.getRowHeight !== undefined && typeof input.getRowHeight !== 'function') throw new Error('Invalid Vue row height callback');
  if (!Array.isArray(input.data) || !Array.isArray(input.columns) || typeof input.getRowId !== 'function') {
    throw new Error('Vue Table requires data, columns and a getRowId function');
  }
  if (slotNames.some(name => !['cell', 'header', 'loading', 'empty', 'tree-leading', 'tree-content', 'tree-trailing'].includes(name))) {
    throw new Error('Unsupported Vue Table slot in the minimum adapter');
  }
  for (const column of input.columns) {
    rejectUnsupportedKeys(column, columnKeys);
    if (typeof column.field !== 'string' || (column.id !== undefined && typeof column.id !== 'string')
      || (column.sort !== undefined && typeof column.sort !== 'boolean' && typeof column.sort !== 'function')) {
      throw new Error('Invalid Vue Table column configuration');
    }
    if(column.filter && (!['boolean','date','number','text'].includes(column.filter.kind)||column.filter.getValue!==undefined&&typeof column.filter.getValue!=='function'))throw new Error('Invalid Vue column filter');
    validateVuePinned(column.pinned);
    validateRenderer(column.cell && Object.fromEntries(Object.entries(column.cell).filter(([key]) => key !== 'props' && key !== 'components' && key !== 'tooltip')), ['format', 'render', 'parseClipboard', 'validateFill']);
    validateVueCellProps(column.cell?.props);
    if (column.cell?.tooltip !== undefined && typeof column.cell.tooltip !== 'string' && typeof column.cell.tooltip !== 'function') throw new Error('Invalid Vue tooltip');
    validateComponents(column.cell?.components);
    validateRenderer(column.header && Object.fromEntries(Object.entries(column.header).filter(([key]) => key !== 'components' && key !== 'props')), ['render']);
    validateVueHeaderProps(column.header?.props);
    validateComponents(column.header?.components, true);
  }
  if (input.columnGroups !== undefined) {
    if (!Array.isArray(input.columnGroups)) throw new Error('Invalid Vue column groups');
    for (const group of input.columnGroups) {
      if (!group || typeof group !== 'object') throw new Error('Invalid Vue column group');
      rejectUnsupportedKeys(group, new Set(['id', 'children', 'label', 'hidden', 'lockPosition', 'pinned']));
      validateVuePinned(group.pinned);
      if (typeof group.id !== 'string' || !Array.isArray(group.children)
        || group.children.some((id: unknown) => typeof id !== 'string')) throw new Error('Invalid Vue column group');
    }
  }
  if (input.theme) rejectUnsupportedKeys(input.theme, new Set(['className', 'density', 'style']));
  validateRenderer(input.loadingContent, ['render']);
  validateRenderer(input.emptyContent, ['render']);
}

export function normalizeVueColumns<TData extends object>(columns: readonly CominsTableColumn<TData>[]) {
  return normalizeColumns(columns);
}
export type VueRuntimeColumn<TData extends object> = ReturnType<typeof normalizeVueColumns<TData>>[number];

/** The original callbacks and VNodes stay in adapter metadata, never Core state. */
export function projectVueColumn<TData extends object>(column: VueRuntimeColumn<TData>): CominsTableRuntimeColumn<TData> {
  const sort = column.sort;
  return {
    id: column.id,
    field: column.field,
    label: typeof column.label === 'string' ? column.label : column.id,
    ...(column.hidden !== undefined ? { hidden: column.hidden } : {}),
    ...(column.lockPosition !== undefined ? { lockPosition: column.lockPosition } : {}),
    ...(column.pinned !== undefined ? { pinned: column.pinned } : {}),
    filter: column.filter ? { ...column.filter, getValue: column.filter.getValue ? params => column.filter!.getValue!(params as Parameters<NonNullable<NonNullable<typeof column.filter>['getValue']>>[0]) : undefined } : undefined,
    width: column.width,
    minWidth: column.minWidth,
    maxWidth: column.maxWidth,
    sort: typeof sort === 'function'
      ? (_left, _right, leftRow, rightRow) => sort.call(column,
        getNestedFieldValue(leftRow, column.field) as VueFieldValue<TData, VueFieldPath<TData>>,
        getNestedFieldValue(rightRow, column.field) as VueFieldValue<TData, VueFieldPath<TData>>, leftRow, rightRow)
      : sort,
  };
}

export function createVueCellPayload<TData extends object>(
  column: VueRuntimeColumn<TData>, columnIndex: number,
  row: CominsComponentRowPayload<TData>, selectedRowCount: number,
) {
  return {
    column: { definition: column, field: column.field, id: column.id, index: columnIndex, label: column.label },
    row,
    selection: { selectedRowCount },
    // Core와 동일한 경로를 읽어 표시·clipboard 콜백이 서로 다른 값을 받지 않게 한다.
    value: getNestedFieldValue(row.data, column.field) as VueFieldValue<TData, VueFieldPath<TData>>,
  };
}

/** Like React cell.format, callbacks receive component row/column/selection metadata. */
export function formatVueCell<TData extends object>(column: VueRuntimeColumn<TData>,
  payload: ReturnType<typeof createVueCellPayload<TData>>) {
  return column.cell?.format ? column.cell.format(payload) : String(payload.value ?? '');
}

export type VueCellPayload<TData extends object> = CominsCellRenderPayload<TData, VueFieldValue<TData, VueFieldPath<TData>>>;

/** Labels remain Vue metadata; Core receives only the neutral group contract. */
export function projectVueColumnGroups(groups: CominsTableProps<object>['columnGroups']) {
  return groups?.map(group => ({ ...group, children: [...group.children], label: typeof group.label === 'string' ? group.label : group.id }));
}

export function validateVuePinned(value: unknown) {
  if (value !== undefined && value !== 'left' && value !== 'right') throw new Error('Invalid Vue column pin');
}
