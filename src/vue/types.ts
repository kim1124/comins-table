import type { CominsColumnLayout, CominsComponentRowPayload, CominsRowId } from '../model';
import type { CominsSelectionState, CominsSortModel, CominsSortState, CominsTableDensity } from '../model';
import type { CominsColumnPinned } from '../column-pinning';
import type { CSSProperties, FunctionalComponent, HTMLAttributes, VNodeChild } from 'vue';
import type { VueFieldPath, VueFieldValue } from './field-path';

type ColumnDefinition<TData extends object, TValue> = {
  field: VueFieldPath<TData>;
  id?: string;
  label: VNodeChild;
  width?: number;
  hidden?: boolean;
  lockPosition?: boolean;
  pinned?: CominsColumnPinned;
  minWidth?: number;
  maxWidth?: number;
  filter?: import('../core/model').CominsColumnFilterConfig<TData, TValue>;
  sort?: boolean | ((left: TValue, right: TValue, leftRow: TData, rightRow: TData) => number);
  cell?: {
    components?: readonly import('./component-types').CominsCellComponent<TData, TValue>[];
    props?: import('./feature-types').VueCellProps<TData, TValue> | ((payload: CominsCellRenderPayload<TData, TValue>) => import('./feature-types').VueCellProps<TData, TValue>);
    validateFill?: (payload: Omit<CominsCellRenderPayload<TData,TValue>, 'value'> & { value: unknown }) => boolean | void;
    tooltip?: string | ((payload: CominsCellRenderPayload<TData,TValue>) => VNodeChild);
    parseClipboard?: (payload: CominsCellRenderPayload<TData, TValue> & { text: string }) => TValue;
    format?: (payload: CominsCellRenderPayload<TData, TValue>) => VNodeChild;
    render?: (payload: CominsCellRenderPayload<TData, TValue>) => VNodeChild;
  };
  header?: { props?: NativeHeaderProps; components?: readonly import('./component-types').CominsHeaderComponent<TData, TValue>[]; render?: (payload: CominsHeaderRenderPayload<TData, TValue>) => VNodeChild };
};

/** Each field retains its actual value type in heterogeneous column arrays. */
export type CominsTableColumn<TData extends object, TValue = unknown> = {
  [TField in VueFieldPath<TData>]: VueFieldValue<TData, TField> extends TValue
    ? ColumnDefinition<TData, VueFieldValue<TData, TField>> & { field: TField }
    : never;
}[VueFieldPath<TData>];

export type CominsCellRenderPayload<TData extends object, TValue = unknown> = {
  row: CominsComponentRowPayload<TData>;
  column: {
    definition: CominsTableColumn<TData> & { id: string };
    field: string;
    id: string;
    index: number;
    label: VNodeChild;
  };
  selection: { selectedRowCount: number };
  value: TValue;
};

export type CominsHeaderRenderPayload<TData extends object, TValue = unknown> = {
  column: CominsCellRenderPayload<TData, TValue>['column'];
  layout: { hidden: boolean; width?: number };
  sort: { count: number; direction: 'asc' | 'desc' | null; enabled: boolean; priority: number | null };
};

export type CominsTableColumnGroup = {
  id: string;
  children: string[];
  label: VNodeChild;
  hidden?: boolean;
  lockPosition?: boolean;
  pinned?: CominsColumnPinned;
};

export type CominsTableTheme = {
  className?: string;
  density?: CominsTableDensity;
  style?: CSSProperties;
};

// Finite wrapper-global attributes/events only. Do not inherit innerHTML,
// textContent, element-specific options, or an arbitrary property index.
// Explicit keys let the SFC compiler collect runtime props without resolving
// an external mapped type through TypeScript's classic module-resolution API.
type NativeHeaderProps = Omit<NativeWrapperProps, 'onClick'> & {
  // Programmatic/keyboard clicks may be MouseEvent, pointer clicks are its subtype.
  onClick?: (event: MouseEvent) => void;
  class?: HTMLAttributes['class'];
  style?: CSSProperties;
  colspan?: number | string;
  rowspan?: number | string;
  scope?: string;
  headers?: string;
  abbr?: string;
  [key: `aria-${string}`]: string | number | boolean | undefined;
  [key: `data-${string}`]: string | number | boolean | undefined;
};

type NativeWrapperProps = {
  id?: HTMLAttributes['id'];
  title?: HTMLAttributes['title'];
  role?: HTMLAttributes['role'];
  tabindex?: HTMLAttributes['tabindex'];
  dir?: HTMLAttributes['dir'];
  lang?: HTMLAttributes['lang'];
  hidden?: HTMLAttributes['hidden'];
  inert?: HTMLAttributes['inert'];
  accesskey?: HTMLAttributes['accesskey'];
  draggable?: HTMLAttributes['draggable'];
  spellcheck?: HTMLAttributes['spellcheck'];
  contenteditable?: HTMLAttributes['contenteditable'];
  translate?: HTMLAttributes['translate'];
  autocapitalize?: HTMLAttributes['autocapitalize'];
  enterkeyhint?: 'enter' | 'done' | 'go' | 'next' | 'previous' | 'search' | 'send';
  inputmode?: HTMLAttributes['inputmode'];
  part?: string;
  exportparts?: string;
  itemid?: HTMLAttributes['itemid'];
  itemprop?: HTMLAttributes['itemprop'];
  itemref?: HTMLAttributes['itemref'];
  itemscope?: HTMLAttributes['itemscope'];
  itemtype?: HTMLAttributes['itemtype'];
  onAbort?: HTMLAttributes['onAbort'];
  onAnimationcancel?: (event: AnimationEvent) => void;
  onAnimationend?: HTMLAttributes['onAnimationend'];
  onAnimationiteration?: HTMLAttributes['onAnimationiteration'];
  onAnimationstart?: HTMLAttributes['onAnimationstart'];
  onAuxclick?: HTMLAttributes['onAuxclick'];
  onBeforeinput?: HTMLAttributes['onBeforeinput'];
  onBeforetoggle?: (event: ToggleEvent) => void;
  onBlur?: HTMLAttributes['onBlur'];
  onChange?: HTMLAttributes['onChange'];
  onClick?: HTMLAttributes['onClick'];
  onCompositionend?: HTMLAttributes['onCompositionend'];
  onCompositionstart?: HTMLAttributes['onCompositionstart'];
  onCompositionupdate?: HTMLAttributes['onCompositionupdate'];
  onContextmenu?: HTMLAttributes['onContextmenu'];
  onCopy?: HTMLAttributes['onCopy'];
  onCut?: HTMLAttributes['onCut'];
  onDblclick?: HTMLAttributes['onDblclick'];
  onDrag?: HTMLAttributes['onDrag'];
  onDragend?: HTMLAttributes['onDragend'];
  onDragenter?: HTMLAttributes['onDragenter'];
  onDragleave?: HTMLAttributes['onDragleave'];
  onDragover?: HTMLAttributes['onDragover'];
  onDragstart?: HTMLAttributes['onDragstart'];
  onDrop?: HTMLAttributes['onDrop'];
  onError?: HTMLAttributes['onError'];
  onFocus?: HTMLAttributes['onFocus'];
  onFocusin?: HTMLAttributes['onFocusin'];
  onFocusout?: HTMLAttributes['onFocusout'];
  onInput?: HTMLAttributes['onInput'];
  onKeydown?: HTMLAttributes['onKeydown'];
  onKeypress?: HTMLAttributes['onKeypress'];
  onKeyup?: HTMLAttributes['onKeyup'];
  onLoad?: HTMLAttributes['onLoad'];
  onMousedown?: HTMLAttributes['onMousedown'];
  onMouseenter?: HTMLAttributes['onMouseenter'];
  onMouseleave?: HTMLAttributes['onMouseleave'];
  onMousemove?: HTMLAttributes['onMousemove'];
  onMouseout?: HTMLAttributes['onMouseout'];
  onMouseover?: HTMLAttributes['onMouseover'];
  onMouseup?: HTMLAttributes['onMouseup'];
  onPaste?: HTMLAttributes['onPaste'];
  onPointercancel?: HTMLAttributes['onPointercancel'];
  onPointerdown?: HTMLAttributes['onPointerdown'];
  onPointerenter?: HTMLAttributes['onPointerenter'];
  onPointerleave?: HTMLAttributes['onPointerleave'];
  onPointermove?: HTMLAttributes['onPointermove'];
  onPointerout?: HTMLAttributes['onPointerout'];
  onPointerover?: HTMLAttributes['onPointerover'];
  onPointerup?: HTMLAttributes['onPointerup'];
  onGotpointercapture?: (event: PointerEvent) => void;
  onLostpointercapture?: (event: PointerEvent) => void;
  onReset?: HTMLAttributes['onReset'];
  onScroll?: HTMLAttributes['onScroll'];
  onScrollend?: HTMLAttributes['onScrollend'];
  onSelect?: HTMLAttributes['onSelect'];
  onSubmit?: HTMLAttributes['onSubmit'];
  onToggle?: (event: ToggleEvent) => void;
  onTouchcancel?: HTMLAttributes['onTouchcancel'];
  onTouchend?: HTMLAttributes['onTouchend'];
  onTouchmove?: HTMLAttributes['onTouchmove'];
  onTouchstart?: HTMLAttributes['onTouchstart'];
  onTransitioncancel?: (event: TransitionEvent) => void;
  onTransitionend?: HTMLAttributes['onTransitionend'];
  onTransitionrun?: (event: TransitionEvent) => void;
  onTransitionstart?: HTMLAttributes['onTransitionstart'];
  onWheel?: HTMLAttributes['onWheel'];
  autofocus?: boolean | 'true' | 'false';
  nonce?: string;
  slot?: string;
  onCancel?: (event: Event) => void;
  onClose?: (event: Event) => void;
  onSelectionchange?: (event: Event) => void;
};

/** @internal Read-only adapter view; the public entry exports only CominsTableProps. */
export type VueTableOptions<TData extends object, TGroup = unknown> = NativeWrapperProps & {
  data: readonly TData[];
  columns: readonly CominsTableColumn<TData>[];
  columnGroups?: readonly CominsTableColumnGroup[];
  getRowId: (row: TData, index: number) => CominsRowId;
  showHeader?: boolean;
  persistHeaderWhenEmpty?: boolean;
  skeletonRowCount?: number;
  showColumnMoveHandle?: boolean;
  loading?: boolean;
  loadingMore?: boolean;
  hasMoreRows?: boolean;
  infiniteScroll?: boolean;
  infiniteScrollThreshold?: number;
  lazyLoad?: boolean;
  lazyLoadThreshold?: number;
  lazyLoadBatchSize?: number;
  onLoadMore?: () => void;
  onLazyLoad?: (request: {offset:number;limit:number;reason:'initial'|'scroll'|'refresh';signal:AbortSignal}) => Promise<void> | void;
  multiSort?: boolean;
  rowSelectionOnClick?: boolean;
  cellSelection?: boolean;
  clipboard?: boolean;
  clipboardPaste?: boolean;
  fillHandle?: boolean;
  tableTransfer?: import('./transfer-types').VueTransferConfig<TData, TGroup>;
  viewportDatasource?: import('./viewport').VueViewportConfig<TData>;
  tree?: { nodes: readonly import('../tree').CominsTreeNode<TData>[]; defaultExpandAll?: boolean; rowDrag?: import('../tree').CominsTreeRowDragConfig<TData> };
  rowGrouping?: import('./feature-types').VueGrouping<TData, TGroup>;
  pagination?: Partial<import('../model').CominsPaginationState>;
  columnFiltering?: import('./feature-types').VueColumnFiltering;
  onBeforeRowDrag?: (payload: CominsRowEventPayload<TData, PointerEvent | KeyboardEvent> & Pick<import('./feature-types').VueRowDragPayload<TData>, 'sourceGroupId' | 'sourceTableId'>) => boolean | void;
  rowProps?: import('./feature-types').VueRowProps<TData>;
  summary?: import('./feature-types').VueSummary<TData>;
  expandedRowIds?: readonly CominsRowId[];
  renderRowDetail?: (params: import('./feature-types').VueRowDetail<TData>) => VNodeChild;
  isRowExpandable?: (params: import('./feature-types').VueRowDetail<TData>) => boolean;
  rowDetailHeight?: number | ((params: import('./feature-types').VueRowDetail<TData>) => number | 'auto');
  estimatedRowDetailHeight?: number;
  class?: HTMLAttributes['class'];
  style?: HTMLAttributes['style'];
  theme?: CominsTableTheme;
  virtualized?: boolean;
  body?: { height: number };
  rowHeight?: number;
  bufferSize?: number;
  estimatedRowHeight?: number;
  getRowHeight?: (params: { row: { data: TData; dataIndex: number; id: CominsRowId; index: number } }) => number | 'auto' | undefined;
  loadingContent?: { render?: () => VNodeChild };
  emptyContent?: { render?: () => VNodeChild };
};

// 명시적 속성 목록을 유지해야 SFC compiler가 모든 runtime prop을 수집한다.
// 전체 props에 conditional type이나 keyof 기반 key 추출을 사용하지 않는다.
type VueNoAppend = {
  loadingMore?: never;
  hasMoreRows?: never;
  infiniteScroll?: never;
  infiniteScrollThreshold?: never;
  lazyLoad?: never;
  lazyLoadThreshold?: never;
  lazyLoadBatchSize?: never;
  onLoadMore?: never;
  onLazyLoad?: never;
};
type VueNoDetail = {
  expandedRowIds?: never;
  renderRowDetail?: never;
  isRowExpandable?: never;
  rowDetailHeight?: never;
  estimatedRowDetailHeight?: never;
};
type VueFilteredRows<TData extends object> = {
  columnFiltering: import('./feature-types').VueColumnFiltering;
  rowProps?: Omit<import('./feature-types').VueRowProps<TData>, 'draggable'> & { draggable?: never };
  tableTransfer?: never;
};
type VueFlatModes<TData extends object, TGroup> = {
  tree?: never;
  viewportDatasource?: never;
} & (
  | ({ rowGrouping?: never; columnFiltering?: never; tableTransfer?: never })
  | ({ rowGrouping?: never; columnFiltering?: never; tableTransfer: import('./transfer-types').VueTransferConfig<TData, TGroup> } & VueNoAppend)
  | ({ rowGrouping?: never } & VueFilteredRows<TData> & VueNoAppend)
  | ({ rowGrouping: import('./feature-types').VueGrouping<TData, TGroup>; pagination?: never } & VueNoAppend & (
    | { columnFiltering?: never }
    | VueFilteredRows<TData>
  ))
);
type VueTreeMode<TData extends object> = VueNoAppend & VueNoDetail & {
  tree: { nodes: readonly import('../tree').CominsTreeNode<TData>[]; defaultExpandAll?: boolean; rowDrag?: import('../tree').CominsTreeRowDragConfig<TData> };
  viewportDatasource?: never;
  rowGrouping?: never;
  columnFiltering?: never;
  pagination?: never;
  tableTransfer?: never;
};
type VueViewportMode<TData extends object> = VueNoDetail & {
  viewportDatasource: import('./viewport').VueViewportConfig<TData>;
  tree?: never;
  rowGrouping?: never;
  columnFiltering?: never;
  pagination?: never;
  tableTransfer?: never;
  summary?: never;
  loadingMore?: never;
  hasMoreRows?: never;
  infiniteScroll?: never;
  lazyLoad?: never;
  onLoadMore?: never;
  onLazyLoad?: never;
};

/** Experimental adapter with finite mode combinations; full parity remains under validation. */
export type CominsTableProps<TData extends object, TGroup = unknown> = VueTableOptions<TData, TGroup> & (
  VueFlatModes<TData, TGroup> | VueTreeMode<TData> | VueViewportMode<TData>
);

export type CominsContentSlotPayload = {
  defaultContent: VNodeChild;
  DefaultContent: FunctionalComponent;
};
export type CominsCellSlotPayload<TData extends object> = CominsCellRenderPayload<TData> & CominsContentSlotPayload;
export type CominsHeaderSlotPayload<TData extends object> = CominsHeaderRenderPayload<TData> & CominsContentSlotPayload;
export type CominsTreeSlotPayload<TData extends object> = import('../tree').CominsVisibleTreeRow<TData> & CominsContentSlotPayload;

export type CominsRowEventPayload<TData extends object, TEvent = MouseEvent> = {
  event: TEvent;
  index: number;
  row: { data: TData; dataIndex: number; id: CominsRowId; index: number };
};
export type CominsCellEventPayload<TData extends object, TEvent = MouseEvent> = CominsRowEventPayload<TData, TEvent> & {
  column: CominsCellRenderPayload<TData>['column'];
  value: unknown;
};

export type CominsSelectedCell = import('../model').CominsCellAddress & { value: unknown };

export type CominsTableRef<TData extends object> = {
  expand: (ids?: readonly CominsRowId[]) => void;
  fold: (ids?: readonly CominsRowId[]) => void;
  expandGroups: (ids?: readonly CominsRowId[]) => void;
  foldGroups: (ids?: readonly CominsRowId[]) => void;
  fillSelection: (direction: 'down' | 'right') => boolean;
  setMoveTargetRow: (targetIdx: number, sourceIdx: number) => void;
  getColumnLayout: () => CominsColumnLayout;
  setColumnLayout: (layout: CominsColumnLayout) => void;
  clearSort: () => void;
  getSortModel: () => CominsSortModel;
  getSortState: () => CominsSortState | null;
  setSortModel: (sortModel: CominsSortModel) => void;
  setSortState: (sort: CominsSortState | null) => void;
  getSelectedRows: () => TData[];
  getSelectedCells: () => CominsSelectedCell[];
  copySelection: (target?: import('../core/selection/copy').CominsCopyTarget) => Promise<string | null>;
  getSelection: () => CominsSelectionState;
  setSelectedRow: (index: number) => void;
  setSelectedRows: (indexes: readonly number[]) => void;
};
