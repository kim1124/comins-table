import { useCominsLayoutEffect } from "./react/layout-effect";
import { useCominsRowDetailToggleOwner } from "./row-detail";
import { normalizeColumns } from "./core/layout/columns";
import { getCellRangeMembership } from "./core/selection/state";
import { createCrossTableAutoScroll, isCominsNativeEditor as isNativeEditor } from "./browser/pointer";
import { createMeasurementObserver, hasCominsResizeObserver, measureCominsElement, observeCominsViewport, observeCominsFontChanges, getCominsElementRect } from "./browser/measurements";
import { setCominsScrollTop, setCominsScrollLeft, scrollCominsRowIntoView, focusCominsElement, createCominsDetailFocusRestorer } from "./browser/scroll";
import { writeCominsClipboardText, readCominsClipboardEvent, writeCominsClipboardEvent } from "./browser/clipboard";
import { getCrossTableTransferHit as getBrowserTransferHit } from "./browser/table-transfer";
import { settleRequestCompletion } from "./browser/viewport-requests";
import {
  getEffectiveColumnMinWidth,
  getEffectiveColumnMaxWidth,
  setColumnWidthInsideParentGroup,
} from "./column-layout";
import { setCominsNestedInputValue } from "./row-value";
import {
  getNextSortModel,
  type getSortRule,
  reconcileColumnOrderHistory,
} from "./table-state";
import { reconcileReactState, notifyReactInputChanges, notifyReactStateChanges } from "./react/state";
import { CominsCellTooltip, useCominsCellTooltip } from "./react/cell-tooltip";
import { createCominsRowFontChangeHandler } from "./react/row-font";
import { renderCominsHeaderRows, renderCominsColumnSizing, type CominsColumnResizeActions } from "./react/header-renderer";
import { deferredDefaultCellValue, renderCominsBodyRows, type CominsBodyRenderOutput, type CominsTreeToggleOwner } from "./react/body-renderer";
import { createCominsDetailElementRegistrar, disconnectDetailObserverIfIdle, type CominsDetailElementIndex, type CominsDetailElementRegister, type CominsDetailElementRelease } from "./react/detail-registry";
import { getSortedReactTree, projectCoreViewportWindow, getCorePageProjection } from "./react/rows";
import type { CominsEventRow } from "./model";
export type { CominsEventRow } from "./model";
import type React from "react";
import {
  Fragment,
  forwardRef,
  isValidElement,
  useEffect,
  useId,
  useImperativeHandle,
  useInsertionEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  applyCominsColumnLayout,
  clearCominsSortState,
  copyCominsCell,
  copyCominsCellRange,
  copyCominsRow,
  createCominsTableState,
  fillCominsCellRange,
  parseCominsClipboardText,
  pasteCominsText,
  getCominsCellValue,
  getCominsHeaderRows,
  getCominsSortedRowIndexes,
  getCominsVisibleColumns,
  getReactColumnLayoutProjection,
  initializeCominsTableAndLayout,
  isCominsCellInSelectedRange,
  isCominsCellSelected,
  moveCominsColumn,
  moveCominsColumnGroup,
  moveCominsRow,
  moveCominsRowToGroup,
  pasteCominsCell,
  pasteCominsCellRange,
  pasteCominsRow,
  selectCell,
  selectCellRange,
  selectRow,
  selectRows,
  serializeCominsColumnLayout,
  setCominsColumnWidth,
  setCominsColumnGroupWidth,
  setCominsSortModel,
  setCominsSortState,
  updateCominsRows,
} from "./react/core-compat";
import { copySelectionData, selectedCellValues, selectedRowData, type CominsCopyTarget, type CominsSelectedCell } from "./selection-data";
export type { CominsCopyTarget, CominsSelectedCell, CominsSelectionCopy } from "./selection-data";
import { getCominsColumnMouseIntent } from "./column-pointer";
import { CominsColumnFilterControl } from "./column-filter";
import {
  getCominsPinnedBlockResizeMaxWidth,
  getCominsColumnPinningSpanFragments,
  resolveCominsColumnPinning,
  type CominsResolvedColumnPinning,
} from "./column-pinning";
import { CominsRowsRevisionContext, renderCominsBuiltInComponent, type CominsBuiltInComponentInteraction } from "./component-renderer";
import {
  getCominsDragAutoScrollTop,
  getCominsDragAutoScrollVelocity,
} from "./drag-autoscroll";
import { CominsRowDetailRow, CominsRowDetailToggle } from "./row-detail";
import { CominsTableIcon, CominsTableIconButton } from "./table-icons";
import { useCominsCellFill } from "./cell-fill";
import {
  createCominsGroupModel,
  getCominsAggregateValue,
  moveCominsRowGroup,
  normalizeCominsRowGrouping,
  orderCominsGroupModel,
  projectCominsGroups,
  type CominsOrderedGroupModel,
} from "./grouping";
import {
  getCominsFilteredRowIndexes,
  normalizeCominsColumnFilterModel,
} from "./filtering";
import {
  emitCominsTableTransfer,
  emitCominsTableTransferRejected,
  getRegisteredTransferSnapshot as getReactTransferSnapshot,
  isCominsTableTransferCoordinator,
  CominsTableTransferRegistrationEffects,
  transferCominsGroupBetweenTables,
  transferCominsRowBetweenTables,
  watchCominsTableTransfer,
} from "./table-transfer";
import { CominsPointerTooltip } from "./tooltip";
import { createCominsViewportData, reduceCominsViewportData, normalizeCominsViewportInteger, type CominsViewportData, type CominsViewportRequest } from "./viewport-data";
import { CominsViewportHeightIndex } from "./viewport-layout";
import { useCominsViewportRequests } from "./react/viewport";
import type { CominsViewportDatasource } from "./use-viewport";
import { normalizeCominsRowHeight, reconcileCominsRowMeasurements, resolveCominsRowHeight, type CominsRowHeight, type CominsRowHeightParams, type CominsRowMeasurement } from "./row-height";
import { useCominsTreeDrag, type CominsBeforeTreeRowDragPayload, type CominsTreeRowDragPayload, type CominsAfterTreeRowDragPayload } from "./tree-drag";
import { resolveCominsSummaryValues } from "./summary";
import {
  flattenCominsTree,
  getCominsTreeItems,
  getCominsTreeLeafItems,
  toggleCominsTreeNode,
  updateCominsTreeItem,
} from "./tree";
import {
  CominsHeightIndex,
  captureCominsScrollAnchor,
  createCominsDataVirtualSlot,
  getCominsDataSlotKey,
  getCominsMixedVirtualRange,
  getCominsPhysicalScrollTop,
  getCominsScrollScale,
  getCominsSlotHeight,
  normalizeCominsDetailEstimate,
  normalizeCominsDetailHeight,
  reconcileCominsDetailMeasurements,
  resolveCominsAnchorTarget,
  resolveCominsMeasuredDetailHeight,
  type CominsDataVirtualSlot,
  type CominsDetailMeasurement,
  type CominsScrollAnchor,
  type CominsVirtualSlot,
} from "./virtual-layout";

export {
  setCominsColumnWidth,
  setCominsColumnHidden,
  setCominsColumnGroupHidden,
  setCominsColumnGroupWidth,
  moveCominsColumn,
  moveCominsColumnGroup,
  serializeCominsColumnLayout,
  applyCominsColumnLayout,
  getCominsVisibleColumns,
  getCominsHeaderRows,
  selectRow,
  selectRows,
  selectCell,
  selectCellRange,
  clearCominsCellRange,
  clearCominsSelection,
  isCominsRowSelected,
  isCominsCellSelected,
  getCominsSelectedCellRange,
  isCominsCellInSelectedRange,
  createCominsTableState,
  queryCominsRows,
  replaceCominsRows,
  addCominsRows,
  updateCominsRows,
  deleteCominsRows,
  setCominsHeaderVisible,
  setCominsPagination,
  setCominsSortState,
  setCominsSortModel,
  clearCominsSortState,
  getCominsSortedRowIndexes,
  sortCominsRows,
  getCominsPageRows,
  getCominsVirtualRows,
  moveCominsRow,
  moveCominsRowToGroup,
  getCominsCellValue,
} from "./react/core-compat";

export {
  parseCominsClipboardText,
} from "./clipboard-text";

export type { CominsColumnPinned } from "./column-pinning";

export type {
  CominsRowId,
  CominsTableDensity,
  CominsSortDirection,
  CominsSortState,
  CominsSortModel,
  CominsComponentPrimitiveValue,
  CominsComponentAlign,
  CominsComponentDirection,
  CominsComponentPlacement,
  CominsComponentRowPayload,
  CominsColumnRuntimeState,
  CominsColumnGroupRuntimeState,
  CominsColumnLayout,
  CominsPaginationState,
  CominsSelectionState,
  CominsRowUpdate,
  CominsVirtualRowsOptions,
  CominsVirtualRows,
  CominsCopiedRow,
  CominsCopiedCell,
  CominsCopiedCellRangeCell,
  CominsCopiedCellRange,
  CominsExportFormat,
  CominsExportValueSource,
  CominsExportColumn,
  CominsExportRowsOptions,
  CominsExportMetadata,
  CominsExportTreeOptions,
  CominsExportGroupedOptions,
  CominsCellAddress,
  CominsCellRange,
  CominsPasteRowOptions,
  CominsRowSelectionOptions,
  CominsCellSelectionOptions,
  CominsFillCellRangeOptions,
} from "./model";

export type {
  CominsTableTheme,
  CominsCellFormatParams,
  CominsColumnValueResolver,
  CominsTableComponentOption,
  CominsVirtualListItem,
  CominsTableMenuItem,
  CominsComponentColumnPayload,
  CominsCellComponentPayload,
  CominsHeaderComponentPayload,
  CominsClipboardGuard,
  CominsColumnProps,
  CominsTableComponentProps,
  CominsTableOptions,
  CominsTableMenuItems,
  CominsVirtualListItems,
  CominsButtonComponentConfig,
  CominsInputCommitEvent,
  CominsInputComponentConfig,
  CominsCheckboxComponentConfig,
  CominsRadioComponentConfig,
  CominsSelectComponentConfig,
  CominsToggleComponentConfig,
  CominsProgressComponentConfig,
  CominsMenuComponentConfig,
  CominsVirtualListSearchFilterPayload,
  CominsVirtualListComponentConfig,
  CominsHeaderComponentConfig,
  CominsCellComponentConfig,
  CominsHeaderComponent,
  CominsCellComponent,
  CominsTableCellConfig,
  CominsTableHeaderConfig,
  CominsTableColumn,
  CominsTableColumnGroup,
  CominsTableRuntimeColumn,
  CominsTableRuntimeColumnGroup,
  CominsEventColumn,
  CominsTableState,
  CominsTableStateInput,
  CominsHeaderColumnCell,
  CominsHeaderGroupCell,
  CominsHeaderCell,
} from "./react-types";

export type { CominsRowGroupMoveOptions } from "./core/state/table";

export {
  setCominsTableTheme,
  formatCominsCellValue,
  isCominsCellDisabled,
  getCominsCellClassName,
  getCominsCellStyle,
  copyCominsRow,
  pasteCominsRow,
  copyCominsCell,
  pasteCominsCell,
  copyCominsCellRange,
  pasteCominsCellRange,
  pasteCominsText,
  fillCominsCellRange,
} from "./react/core-compat";
export { exportCominsRowsToCsv, exportCominsRowsToJson } from "./core/editing/export";
export { createCominsTreeExportOptions, createCominsGroupedExportOptions } from "./core/editing/export-structure";
export { importCominsRowsFromCsv } from "./core/editing/import";
export type { CominsCsvImportOptions, CominsCsvImportRow } from "./model";
export { getCominsSummaryValues } from "./summary";
export type { CominsSummaryBuiltin, CominsSummaryAggregator, CominsSummaryFormatPayload, CominsSummaryRenderPayload, CominsSummaryColumnConfig, CominsSummaryColumn, CominsTableSummaryConfig } from "./summary";
export {
  flattenCominsTree,
  getCominsTreeLeafItems,
  moveCominsTreeNode,
  sortCominsTreeSiblings,
  toggleCominsTreeNode,
  updateCominsTreeItem,
  type CominsTreeDropContext,
  type CominsTreeDropPosition,
  type CominsTreeExpansionOptions,
  type CominsTreeMoveDestination,
  type CominsTreeNode,
  type CominsTreeRowDragConfig,
  type CominsVisibleTreeRow,
} from "./tree";
export { createCominsViewportData, reduceCominsViewportData } from "./viewport-data";
export type { CominsViewportData, CominsViewportDataOptions, CominsViewportDataEvent, CominsViewportBlock, CominsViewportRange, CominsViewportRequest, CominsViewportRequestState, CominsViewportRevision, CominsViewportPatch } from "./viewport-data";
export { useCominsViewport } from "./use-viewport";
export type { CominsViewportOptions, CominsViewportDatasource } from "./use-viewport";
export type { CominsRowHeight, CominsRowHeightParams } from "./row-height";
export type { CominsBeforeTreeRowDragPayload, CominsTreeRowDragPayload, CominsAfterTreeRowDragPayload } from "./tree-drag";
export type {
  CominsColumnFilterConfig,
  CominsColumnFilterKind,
  CominsColumnFilterModel,
  CominsColumnFilterOperator,
  CominsColumnFilterRule,
  CominsColumnFilteringConfig,
} from "./filtering";
export { moveCominsRowGroup } from "./grouping";
export type {
  CominsRowGroupAggregation,
  CominsRowGroupDropPosition,
  CominsRowGroupMoveDetails,
  CominsRowGroupProps,
  CominsRowGroupRenderParams,
  CominsRowGroupingConfig,
  CominsRowGroupingSourceRow,
  CominsSetRowGroupIdParams,
} from "./grouping";
export {
  createCominsTableTransferCoordinator,
  transferCominsGroupBetweenTables,
  transferCominsRowBetweenTables,
} from "./table-transfer";
export type {
  CominsGroupBetweenTablesInput,
  CominsRowBetweenTablesInput,
  CominsTableGroupTransferDetails,
  CominsTableRowTransferDetails,
  CominsTableTransferConfig,
  CominsTableTransferConflict,
  CominsTableTransferConflictPolicy,
  CominsTableTransferConflictResolver,
  CominsTableTransferCoordinator,
  CominsTableTransferCoordinatorOptions,
  CominsTableTransferDetails,
  CominsTableTransferDropPosition,
  CominsTableTransferEndpoint,
  CominsTableTransferGroupEndpoint,
  CominsTableTransferIntent,
  CominsTableTransferResolvedConflict,
  CominsTableTransferRejection,
  CominsTableTransferRejectionFeedback,
  CominsTableTransferResult,
  CominsTableTransferRowEndpoint,
} from "./table-transfer";

import type { CominsTableSummaryConfig } from "./summary";
import type { CominsTreeNode, CominsVisibleTreeRow, CominsTreeRowDragConfig, CominsTreeMoveDestination, CominsTreeDropPosition } from "./tree";
import type {
  CominsRowGroupingConfig,
} from "./grouping";
import type {
  CominsColumnFilterKind,
  CominsColumnFilterRule,
  CominsColumnFilteringConfig,
} from "./filtering";
import type {
  CominsTableTransferConfig,
  CominsTableTransferConflict,
  CominsTableTransferCoordinator,
  CominsTableTransferEndpoint,
  CominsTableTransferIntent,
  CominsTableTransferRejection,
  CominsTableTransferRegistrationSnapshot,
  CominsTableTransferResult,
} from "./table-transfer";

import type {
  CominsCellAddress,
  CominsCellRange,
  CominsCellComponent,
  CominsCellComponentPayload,
  CominsClipboardGuard,
  CominsColumnLayout,
  CominsColumnProps,
  CominsCopiedCell,
  CominsCopiedCellRange,
  CominsCopiedRow,
  CominsTableColumn,
  CominsTableColumnGroup,
  CominsTableRuntimeColumn,
  CominsTableRuntimeColumnGroup,
  CominsHeaderCell,
  CominsTableState,
  CominsTableTheme,
  CominsEventColumn,
  CominsHeaderComponent,
  CominsHeaderComponentPayload,
  CominsPaginationState,
  CominsRowId,
  CominsSelectionState,
  CominsSortModel,
  CominsSortState,
} from "./react/core-compat";

type CominsClassValue = string | Record<string, boolean> | undefined;
type CominsRowPropValue<TData, TValue> = TValue | ((row: TData, index: number) => TValue);
type CominsColumnPointerInteraction = {
  active: boolean;
  blocked: boolean;
  cancelSort: boolean;
  cleanup: () => void;
  id: string;
  kind: "column" | "group";
  pointerId: number;
  pointerType: string;
  startX: number;
  startY: number;
  timer: number | null;
};
type CominsColumnDropStatus = "invalid" | "neutral" | "valid";
type CominsColumnMoveHeader = {
  depth: 0 | 1;
  id: string;
  kind: "column" | "group";
  parentGroupId?: string;
};
type CominsColumnMoveTarget = CominsColumnMoveHeader & {
  status: CominsColumnDropStatus;
};
type CominsColumnPointerOptions = {
  activateImmediately: boolean;
  event: React.PointerEvent<HTMLElement>;
  source: CominsColumnMoveHeader;
};
/** 열 이동이 시작할 때 고정하는 값. 열 정의와 렌더 클로저를 넣지 않는다. */
type CominsColumnMoveGesture = {
  source: CominsColumnMoveHeader;
};
type CominsSuppressedSortClick = {
  cleanup: () => void;
  columnId: string;
  pendingPointerId?: number;
  timer: number | null;
};
type CominsRowMoveState = {
  sourceRowId: CominsRowId;
  targetDataIndex?: number;
  targetGroupId?: CominsRowId;
  /** 대상을 정할 때 targetDataIndex에 보이던 행. */
  targetRowId?: CominsRowId;
  targetTableId?: string;
  valid: boolean;
};
type CominsRowGroupMoveState = {
  position: "after" | "append" | "before";
  sourceGroupId: CominsRowId;
  targetGroupId?: CominsRowId;
  targetTableId?: string;
};
type CominsTransferTableHit<TData, TGroup> = {
  element: HTMLElement;
  root: HTMLElement;
  snapshot: CominsTableTransferRegistrationSnapshot<TData, TGroup>;
};
type CominsCrossTableDropTarget = {
  marker: HTMLElement;
  tableId: string;
  instanceId: string;
  viewport: HTMLElement | null;
  valid: boolean;
};
type CominsCrossTableRowTarget = CominsCrossTableDropTarget & {
  targetGroupId?: CominsRowId;
  targetRowId?: CominsRowId;
};
type CominsCrossTableGroupTarget = CominsCrossTableDropTarget & {
  position: "after" | "append" | "before";
  targetGroupId?: CominsRowId;
};
type CominsTransferRejectionFeedbackState = {
  content: React.ReactNode;
  x: number;
  y: number;
};

function isCominsGroupedTransferEndpoint<TData, TGroup>(
  endpoint: CominsTableTransferEndpoint<TData, TGroup>,
): endpoint is CominsTableTransferEndpoint<TData, TGroup> & {
  getGroupId: (group: TGroup) => CominsRowId;
  getRowGroupId: (row: TData, dataIndex: number) => CominsRowId;
  groups: readonly TGroup[];
} {
  return (
    Array.isArray(endpoint.groups) &&
    typeof endpoint.getGroupId === "function" &&
    typeof endpoint.getRowGroupId === "function"
  );
}

function getCominsTransferIdentity(id: CominsRowId) {
  return `${typeof id}:${String(id)}`;
}

function areCominsRowDragTargetsEqual(
  left: CominsRowDragTarget | null,
  right: CominsRowDragTarget,
) {
  return Boolean(
    left &&
    left.dataIndex === right.dataIndex &&
    left.groupId === right.groupId &&
    left.rowId === right.rowId &&
    left.tableId === right.tableId &&
    left.valid === right.valid,
  );
}

function getCominsColumnDropStatus(
  source: CominsColumnMoveHeader,
  target: CominsColumnMoveHeader,
  orderChanged: boolean,
): CominsColumnDropStatus {
  if (source.id === target.id && source.kind === target.kind) {
    return "neutral";
  }

  if (source.depth !== target.depth || source.parentGroupId !== target.parentGroupId) {
    return "invalid";
  }

  return orderChanged ? "valid" : "invalid";
}

function selectRowForContextMenu<TData>(state: CominsTableState<TData>, rowId: CominsRowId) {
  return state.selection.rowIds.includes(rowId) ? state : selectRow(state, rowId);
}

export type CominsTableRowProps<TData> = {
  className?: CominsRowPropValue<TData, CominsClassValue>;
  disabled?: CominsRowPropValue<TData, boolean | undefined>;
  /** Row dragging is opt-in. False or undefined hides the drag handle. */
  draggable?: CominsRowPropValue<TData, boolean | undefined>;
  style?: CominsRowPropValue<TData, React.CSSProperties | undefined>;
};

export type CominsRowDragTarget = {
  tree?: CominsTreeMoveDestination & { position: CominsTreeDropPosition };
  dataIndex?: number;
  groupId?: CominsRowId;
  rowId?: CominsRowId;
  tableId?: string;
  valid: boolean;
};

export type CominsBeforeRowDragPayload<TData> = {
  event: React.PointerEvent<HTMLElement>;
  row: CominsEventRow<TData>;
  sourceGroupId?: CominsRowId;
  sourceTableId?: string;
};

export type CominsRowDragPayload<TData> = Omit<CominsBeforeRowDragPayload<TData>, "event"> & {
  event: PointerEvent;
  target: CominsRowDragTarget;
};

export type CominsRowDragResult = "cancelled" | "moved" | "rejected";
export type CominsRowDragReason =
  | "blur"
  | "drop"
  | "duplicate-id"
  | "escape"
  | "invalid-target"
  | "pointer-cancel"
  | "stale-target"
  | "unchanged";

export type CominsAfterDragRowPayload<TData> = Omit<CominsBeforeRowDragPayload<TData>, "event"> & {
  event: PointerEvent | null;
  reason: CominsRowDragReason;
  result: CominsRowDragResult;
  target?: CominsRowDragTarget;
};

export type CominsRowEventPayload<TData, TEvent = React.MouseEvent<HTMLTableRowElement>> = {
  event: TEvent;
  index: number;
  row: CominsEventRow<TData>;
};

export type CominsCellEventPayload<TData, TValue = unknown, TEvent = React.MouseEvent<HTMLTableCellElement>> = {
  column: CominsEventColumn<TData, TValue>;
  event: TEvent;
  index: number;
  row: CominsEventRow<TData>;
  value: TValue;
};

export type CominsRowKeyboardEventPayload<TData> = CominsRowEventPayload<
  TData,
  React.KeyboardEvent<HTMLTableRowElement>
>;

export type CominsCellKeyboardEventPayload<TData, TValue = unknown> = CominsCellEventPayload<
  TData,
  TValue,
  React.KeyboardEvent<HTMLTableCellElement>
>;

export type CominsRowDetailParams<TData> = {
  row: CominsEventRow<TData>;
};

export type CominsRowDetailHeight = number | "auto";

export type CominsRowDetailProps<TData> = {
  estimatedRowDetailHeight?: number;
  expandedRowIds?: readonly CominsRowId[];
  getRowDetailHeight?: (params: CominsRowDetailParams<TData>) => CominsRowDetailHeight;
  isRowExpandable?: (params: CominsRowDetailParams<TData>) => boolean;
  onChangeExpandedRowIds?: (rowIds: CominsRowId[]) => void;
  rowDetail?: { render?: (params: CominsRowDetailParams<TData>) => React.ReactNode };
  /** @deprecated Use rowDetail.render. Retained throughout 0.x; removal target: 1.0.0. */
  renderRowDetail?: (params: CominsRowDetailParams<TData>) => React.ReactNode;
};

export type CominsTableRef<TData = unknown> = {
  /** Explicitly blur the focused element inside this table before consumer-driven removal. */
  releaseFocus: () => boolean;
  copySelection: (target?: CominsCopyTarget) => Promise<string | null>;
  fillSelection: (direction: "down" | "right") => boolean;
  getSelectedRows: () => TData[];
  getSelectedCells: () => CominsSelectedCell[];
  getSelection: () => CominsSelectionState;
  clearSort: () => void;
  expand: (nodeIds?: readonly CominsRowId[]) => void;
  expandGroups: (groupIds?: readonly CominsRowId[]) => void;
  fold: (nodeIds?: readonly CominsRowId[]) => void;
  foldGroups: (groupIds?: readonly CominsRowId[]) => void;
  getColumnLayout: () => CominsColumnLayout;
  getSortModel: () => CominsSortModel;
  getSortState: () => CominsSortState | null;
  setColumnLayout: (layout: CominsColumnLayout) => void;
  setMoveTargetRow: (targetIdx: number, sourceIdx: number) => void;
  setSelectedRow: (index: number) => void;
  setSelectedRows: (indexes: number[]) => void;
  setSortModel: (sortModel: CominsSortModel) => void;
  setSortState: (sort: CominsSortState | null) => void;
};

type CominsHandleImplementation<TData> = Omit<CominsTableRef<TData>, keyof CominsExpansionActions | keyof CominsRowActions>;
type CominsRowActions = Pick<CominsTableRef<unknown>, "copySelection" | "getSelectedCells" | "setMoveTargetRow" | "setSelectedRow" | "setSelectedRows">;

type CominsHandleOwner<TData> = {
  /** 앱이 handle을 받은 적이 있는지. ref를 제거한 뒤에도 꺼내 둔 메서드는 동작해야 한다. */
  exposed: boolean;
  current: {
    /** Methods of the latest handle, used by every handle taken earlier. */
    latest: CominsHandleImplementation<TData>;
    /** Row methods of the latest commit, used by every handle. */
    rowActions: CominsRowActions;
  } | null;
};

type CominsExpansionActions = Pick<CominsTableRef<unknown>, "expand" | "expandGroups" | "fold" | "foldGroups">;

/** Publishes the expansion methods of the latest commit. The app controls the tree and the expanded ids, so copied methods must not send back older ones. */
function createCominsExpansionOwnerEffect<TData, TGroup>(
  expansionOwner: TableLifecycleRef<CominsExpansionActions | null>,
  treeContext: CominsTreeRenderContext<TData> | undefined,
  rowGrouping: CominsRowGroupingConfig<TData, TGroup> | undefined,
  orderedGroupModel: CominsOrderedGroupModel<TGroup> | null,
  normalizedExpandedGroupIds: readonly CominsRowId[],
): React.EffectCallback {
  return () => {
    expansionOwner.current = {
      expand: (nodeIds) => treeContext?.onExpand(nodeIds),
      expandGroups: (groupIds) => {
        const onChangeExpandedGroupIds = rowGrouping?.onChangeExpandedGroupIds;

        if (!orderedGroupModel || typeof onChangeExpandedGroupIds !== "function") {
          return;
        }

        const requestedIds = groupIds === undefined
          ? orderedGroupModel.groupIds
          : groupIds.filter((groupId) => orderedGroupModel.groupsById.has(groupId));

        if (requestedIds.length === 0) {
          return;
        }

        const nextGroupIds = [...normalizedExpandedGroupIds];
        const nextGroupIdSet = new Set(nextGroupIds);

        for (const groupId of requestedIds) {
          if (!nextGroupIdSet.has(groupId)) {
            nextGroupIdSet.add(groupId);
            nextGroupIds.push(groupId);
          }
        }

        if (nextGroupIds.length !== normalizedExpandedGroupIds.length) {
          onChangeExpandedGroupIds(nextGroupIds);
        }
      },
      fold: (nodeIds) => treeContext?.onFold(nodeIds),
      foldGroups: (groupIds) => {
        const onChangeExpandedGroupIds = rowGrouping?.onChangeExpandedGroupIds;

        if (!orderedGroupModel || typeof onChangeExpandedGroupIds !== "function") {
          return;
        }

        if (groupIds === undefined) {
          if (normalizedExpandedGroupIds.length > 0) {
            onChangeExpandedGroupIds([]);
          }
          return;
        }

        if (groupIds.length === 0) {
          return;
        }

        const groupIdSet = new Set(
          groupIds.filter((groupId) => orderedGroupModel.groupsById.has(groupId)),
        );
        const nextGroupIds = normalizedExpandedGroupIds.filter(
          (groupId) => !groupIdSet.has(groupId),
        );

        if (nextGroupIds.length !== normalizedExpandedGroupIds.length) {
          onChangeExpandedGroupIds(nextGroupIds);
        }
      },
    };
    return () => { expansionOwner.current = null; };
  };
}

/** 같은 행 객체인지 비교한다. Tree에서 행을 옮기는 것은 행의 값을 바꾸지 않으므로 순서를 무시한다. */
function hasSameCominsRows<TData>(previous: readonly TData[] | null, next: readonly TData[], ignoreOrder: boolean) {
  if (previous === null || previous.length !== next.length) return false;
  if (next.every((row, index) => row === previous[index])) return true;
  if (!ignoreOrder) return false;
  const counts = new Map<TData, number>();
  for (const row of previous) counts.set(row, (counts.get(row) ?? 0) + 1);
  return next.every((row) => {
    const count = counts.get(row) ?? 0;
    counts.set(row, count - 1);
    return count > 0;
  });
}

/** 행 배열이 같아도 앱이 행의 ID나 소속 그룹을 읽는 함수를 바꿨으면 결과를 비교한다. */
function hasSameCominsTransferIdentities<TData, TGroup>(
  previous: CominsTableTransferEndpoint<TData, TGroup>,
  next: CominsTableTransferEndpoint<TData, TGroup>,
) {
  if (previous.getRowId !== next.getRowId &&
      !next.data.every((row, index) => Object.is(previous.getRowId(row, index), next.getRowId(row, index)))) return false;
  if (!isCominsGroupedTransferEndpoint(previous) || !isCominsGroupedTransferEndpoint(next)) return true;
  if (previous.getGroupId !== next.getGroupId &&
      !next.groups.every((group) => Object.is(previous.getGroupId(group), next.getGroupId(group)))) return false;
  return previous.getRowGroupId === next.getRowGroupId ||
    next.data.every((row, index) => Object.is(previous.getRowGroupId(row, index), next.getRowGroupId(row, index)));
}

function exposeCominsHandle<TData>(
  owner: CominsHandleOwner<TData>,
  expansionOwner: TableLifecycleRef<CominsExpansionActions | null>,
  rowActions: CominsRowActions,
  implementation: CominsHandleImplementation<TData>,
): CominsTableRef<TData> {
  // Copied methods capture only the owner and use its latest implementation, so they never retain replaced rows.
  owner.exposed = true;
  owner.current = { latest: implementation, rowActions };
  const get = () => owner.current?.latest;
  const getRowActions = () => owner.current?.rowActions;
  // The owner is empty while the Table is unmounted or hidden.
  const getExpansion = () => owner.current ? expansionOwner.current : null;
  return {
    releaseFocus: () => get()?.releaseFocus() ?? false,
    copySelection: (target) => getRowActions()?.copySelection(target) ?? Promise.resolve(null),
    fillSelection: (direction) => get()?.fillSelection(direction) ?? false,
    getSelectedRows: () => get()?.getSelectedRows() ?? [],
    getSelectedCells: () => getRowActions()?.getSelectedCells() ?? [],
    getSelection: () => get()?.getSelection() ?? { cell: null, range: null, rowIds: [] },
    clearSort: () => get()?.clearSort(),
    expand: (ids) => getExpansion()?.expand(ids),
    expandGroups: (ids) => getExpansion()?.expandGroups(ids),
    fold: (ids) => getExpansion()?.fold(ids),
    foldGroups: (ids) => getExpansion()?.foldGroups(ids),
    getColumnLayout: () => get()?.getColumnLayout() ?? { columns: {}, order: [] },
    getSortModel: () => get()?.getSortModel() ?? [],
    getSortState: () => get()?.getSortState() ?? null,
    setColumnLayout: (layout) => get()?.setColumnLayout(layout),
    setMoveTargetRow: (target, source) => getRowActions()?.setMoveTargetRow(target, source),
    setSelectedRow: (index) => getRowActions()?.setSelectedRow(index),
    setSelectedRows: (indexes) => getRowActions()?.setSelectedRows(indexes),
    setSortModel: (sort) => get()?.setSortModel(sort),
    setSortState: (sort) => get()?.setSortState(sort),
  };
}

export type CominsLazyLoadReason = "initial" | "scroll" | "refresh";

export type CominsLazyLoadRequest = {
  limit: number;
  offset: number;
  reason: CominsLazyLoadReason;
  signal: AbortSignal;
};

type CominsFlatTableBaseProps<TData> = {
  viewportDatasource?: never;
  "buffer-size"?: number;
  cellSelection?: boolean;
  rowSelectionOnClick?: boolean;
  clipboard?: boolean;
  clipboardPaste?: boolean;
  fillHandle?: boolean;
  onClipboardError?: (error: Error) => void;
  className?: string;
  columnGroups?: Array<CominsTableColumnGroup>;
  columns: Array<CominsTableColumn<TData>>;
  data: readonly TData[];
  "data-testid"?: string;
  emptyContent?: { render?: () => React.ReactNode };
  /** @deprecated Use emptyContent.render. Retained throughout 0.x; removal target: 1.0.0. */
  emptyComponent?: React.ReactNode;
  getRowId?: (row: TData, index: number) => CominsRowId;
  hasMoreRows?: boolean;
  infiniteScroll?: boolean;
  infiniteScrollThreshold?: number;
  lazyLoad?: boolean;
  lazyLoadBatchSize?: number;
  lazyLoadMode?: "append";
  lazyLoadThreshold?: number;
  loading?: boolean;
  loadingContent?: { render?: () => React.ReactNode };
  /** @deprecated Use loadingContent.render. Retained throughout 0.x; removal target: 1.0.0. */
  loadingComponent?: React.ReactNode;
  loadingMore?: boolean;
  multiSort?: boolean;
  onChangeColumnLayout?: (layout: CominsColumnLayout) => void;
  onChangeData?: (data: TData[]) => void;
  onChangeSelection?: (selection: CominsSelectionState) => void;
  onChangeSort?: (sort: CominsSortState | null) => void;
  onChangeSortModel?: (sortModel: CominsSortModel) => void;
  onClickCell?: (payload: CominsCellEventPayload<TData>) => void;
  onClickRow?: (payload: CominsRowEventPayload<TData>) => void;
  onContextMenuCell?: (payload: CominsCellEventPayload<TData>) => void;
  onContextMenuRow?: (payload: CominsRowEventPayload<TData>) => void;
  onDoubleClickCell?: (payload: CominsCellEventPayload<TData>) => void;
  onDoubleClickRow?: (payload: CominsRowEventPayload<TData>) => void;
  onKeyDownCell?: (payload: CominsCellKeyboardEventPayload<TData>) => void;
  onKeyDownRow?: (payload: CominsRowKeyboardEventPayload<TData>) => void;
  onLazyLoad?: (request: CominsLazyLoadRequest) => Promise<void> | void;
  onLoadMore?: () => void;
  onAfterDragRow?: (payload: CominsAfterDragRowPayload<TData>) => void;
  onBeforeRowDrag?: (payload: CominsBeforeRowDragPayload<TData>) => boolean | void;
  onRowDrag?: (payload: CominsRowDragPayload<TData>) => void;
  pagination?: Partial<CominsPaginationState>;
  persistHeaderWhenEmpty?: boolean;
  rowHeight?: number;
  getRowHeight?: (params: CominsRowHeightParams<TData>) => CominsRowHeight | undefined;
  estimatedRowHeight?: number;
  rowProps?: CominsTableRowProps<TData>;
  showColumnMoveHandle?: boolean;
  showHeader?: boolean;
  skeletonRowCount?: number;
  style?: React.CSSProperties;
  summary?: CominsTableSummaryConfig<TData>;
  theme?: CominsTableTheme;
  tree?: false;
  treeSlots?: never;
  virtualized?: boolean;
};

type CominsUngroupedTableWithoutTransferProps<TData> = CominsFlatTableBaseProps<TData> & {
  columnFiltering?: undefined;
  rowGrouping?: undefined;
  tableTransfer?: undefined;
};

type CominsTransferableUngroupedTableProps<TData> = Omit<
  CominsFlatTableBaseProps<TData>,
  | "hasMoreRows"
  | "infiniteScroll"
  | "infiniteScrollThreshold"
  | "lazyLoad"
  | "lazyLoadBatchSize"
  | "lazyLoadMode"
  | "lazyLoadThreshold"
  | "loadingMore"
  | "onLazyLoad"
  | "onLoadMore"
> & {
  columnFiltering?: undefined;
  hasMoreRows?: never;
  infiniteScroll?: never;
  infiniteScrollThreshold?: never;
  lazyLoad?: never;
  lazyLoadBatchSize?: never;
  lazyLoadMode?: never;
  lazyLoadThreshold?: never;
  loadingMore?: never;
  onLazyLoad?: never;
  onLoadMore?: never;
  rowGrouping?: undefined;
  tableTransfer: CominsTableTransferConfig<TData>;
};

type CominsUngroupedTableProps<TData> =
  | CominsTransferableUngroupedTableProps<TData>
  | CominsUngroupedTableWithoutTransferProps<TData>;

type CominsNonDraggableRowProps<TData> = Omit<CominsTableRowProps<TData>, "draggable"> & {
  draggable?: never;
};

type CominsFilteredTableProps<TData> = Omit<
  CominsFlatTableBaseProps<TData>,
  | "hasMoreRows"
  | "infiniteScroll"
  | "infiniteScrollThreshold"
  | "lazyLoad"
  | "lazyLoadBatchSize"
  | "lazyLoadMode"
  | "lazyLoadThreshold"
  | "loadingMore"
  | "onLazyLoad"
  | "onLoadMore"
  | "rowProps"
> & {
  columnFiltering: CominsColumnFilteringConfig;
  hasMoreRows?: never;
  infiniteScroll?: never;
  infiniteScrollThreshold?: never;
  lazyLoad?: never;
  lazyLoadBatchSize?: never;
  lazyLoadMode?: never;
  lazyLoadThreshold?: never;
  loadingMore?: never;
  onLazyLoad?: never;
  onLoadMore?: never;
  rowGrouping?: undefined;
  rowProps?: CominsNonDraggableRowProps<TData>;
  tableTransfer?: never;
};

type CominsGroupedTableBaseProps<TData, TGroup> = Omit<
  CominsFlatTableBaseProps<TData>,
  | "hasMoreRows"
  | "infiniteScroll"
  | "infiniteScrollThreshold"
  | "lazyLoad"
  | "lazyLoadBatchSize"
  | "lazyLoadMode"
  | "lazyLoadThreshold"
  | "loadingMore"
  | "onLazyLoad"
  | "onLoadMore"
  | "pagination"
> & {
  hasMoreRows?: never;
  infiniteScroll?: never;
  infiniteScrollThreshold?: never;
  lazyLoad?: never;
  lazyLoadBatchSize?: never;
  lazyLoadMode?: never;
  lazyLoadThreshold?: never;
  loadingMore?: never;
  onLazyLoad?: never;
  onLoadMore?: never;
  pagination?: never;
  rowGrouping: CominsRowGroupingConfig<TData, TGroup>;
  tableTransfer?: CominsTableTransferConfig<TData, TGroup>;
};

type CominsGroupedTableProps<TData, TGroup> = CominsGroupedTableBaseProps<TData, TGroup> & {
  columnFiltering?: undefined;
};

type CominsFilteredGroupedTableProps<TData, TGroup> = Omit<
  CominsGroupedTableBaseProps<TData, TGroup>,
  "rowProps"
> & {
  columnFiltering: CominsColumnFilteringConfig;
  rowProps?: CominsNonDraggableRowProps<TData>;
  tableTransfer?: never;
};

export type CominsTableProps<TData, TGroup = unknown> = (
  | CominsFilteredGroupedTableProps<TData, TGroup>
  | CominsFilteredTableProps<TData>
  | CominsGroupedTableProps<TData, TGroup>
  | CominsUngroupedTableProps<TData>
) & CominsRowDetailProps<TData>;

export type CominsTreeSlotParams<TData> = CominsVisibleTreeRow<TData> & {
  defaultContent: React.ReactNode;
};

export type CominsTreeSlots<TData> = {
  /** Prefer { render }. Direct callbacks remain in 0.x; removal target: 1.0.0. */
  leading?: ((params: CominsTreeSlotParams<TData>) => React.ReactNode) | { render?: (params: CominsTreeSlotParams<TData>) => React.ReactNode };
  /** Prefer { render }. Direct callbacks remain in 0.x; removal target: 1.0.0. */
  content?: ((params: CominsTreeSlotParams<TData>) => React.ReactNode) | { render?: (params: CominsTreeSlotParams<TData>) => React.ReactNode };
  /** Prefer { render }. Direct callbacks remain in 0.x; removal target: 1.0.0. */
  trailing?: ((params: CominsTreeSlotParams<TData>) => React.ReactNode) | { render?: (params: CominsTreeSlotParams<TData>) => React.ReactNode };
};

export type CominsTreeTableProps<TData> = Omit<
  CominsFlatTableBaseProps<TData>,
  | "data"
  | "columnFiltering"
  | "getRowId"
  | "hasMoreRows"
  | "infiniteScroll"
  | "infiniteScrollThreshold"
  | "lazyLoad"
  | "lazyLoadBatchSize"
  | "lazyLoadMode"
  | "lazyLoadThreshold"
  | "loadingMore"
  | "onChangeData"
  | "onLazyLoad"
  | "onLoadMore"
  | "onAfterDragRow"
  | "onBeforeRowDrag"
  | "onRowDrag"
  | "pagination"
  | "rowProps"
  | "rowGrouping"
  | "tableTransfer"
  | "estimatedRowDetailHeight"
  | "expandedRowIds"
  | "getRowDetailHeight"
  | "isRowExpandable"
  | "onChangeExpandedRowIds"
  | "renderRowDetail"
  | "rowDetail"
  | "tree"
  | "treeSlots"
> & {
  data: readonly CominsTreeNode<TData>[];
  columnFiltering?: never;
  defaultExpandAll?: boolean;
  getRowId: (item: TData, index: number) => CominsRowId;
  hasMoreRows?: never;
  infiniteScroll?: never;
  infiniteScrollThreshold?: never;
  lazyLoad?: never;
  lazyLoadBatchSize?: never;
  lazyLoadMode?: never;
  lazyLoadThreshold?: never;
  loadingMore?: never;
  onChangeData?: (data: CominsTreeNode<TData>[]) => void;
  onLazyLoad?: never;
  onLoadMore?: never;
  onAfterDragRow?: (payload: CominsAfterTreeRowDragPayload<TData>) => void;
  onBeforeRowDrag?: (payload: CominsBeforeTreeRowDragPayload<TData>) => boolean | void;
  onRowDrag?: (payload: CominsTreeRowDragPayload<TData>) => void;
  pagination?: never;
  rowProps?: CominsTableRowProps<TData>;
  treeRowDrag?: CominsTreeRowDragConfig<TData>;
  treeSlots?: CominsTreeSlots<TData>;
  estimatedRowDetailHeight?: never;
  expandedRowIds?: never;
  getRowDetailHeight?: never;
  isRowExpandable?: never;
  onChangeExpandedRowIds?: never;
  renderRowDetail?: never;
  rowDetail?: never;
  rowGrouping?: never;
  tableTransfer?: never;
  tree: true;
};

type VisibleRowEntry<TData> = {
  absoluteIndex?: number;
  dataIndex: number;
  row: TData;
  rowId: CominsRowId;
  visibleIndex: number;
};

type CominsVirtualWindow<TData> = {
  mixed: boolean;
  renderOffset: number;
  scrollHeight: number;
  slots: Array<CominsVirtualSlot<TData>>;
};

type CominsMixedVirtualProjection<TData> = {
  heightIndex: CominsHeightIndex;
  keys: string[];
  slotIndexByRowId: Map<CominsRowId, number>;
  slots: Array<CominsVirtualSlot<TData>>;
};

type CominsCommittedDetailObserverSnapshot<TData> = Readonly<{
  rowLayoutKey: string;
  rowContentRevision: object;
  rowSlots: ReadonlyMap<CominsRowId, CominsDataVirtualSlot<TData>>;
  contentWidth: number;
  projection: CominsMixedVirtualProjection<TData> | null;
  viewportHeight: number;
  viewportRetainRange: { startIndex: number; endIndex: number } | null;
}>;

type CominsVirtualProjection = {
  keys: readonly string[] | null;
  fixedIds?: readonly CominsRowId[];
  mixed: false;
  rowHeight: number;
  visibleRowCount: number;
} | {
  heightIndex: CominsHeightIndex;
  keys: readonly string[];
  mixed: true;
};

type CominsPendingVirtualAnchor = {
  anchor: CominsScrollAnchor;
  previousKeys: readonly string[] | null;
  previousIds?: readonly CominsRowId[];
  previousLogicalScrollTop: number;
  previousPhysicalScrollTop: number;
  previousViewportHeight: number;
};

type CominsPendingDetailAnchor = CominsPendingVirtualAnchor & {
  revision: number;
  status: "cancelled" | "pending";
};

type CominsLogicalAnchorTransaction = {
  actualPhysical: number;
  requestedPhysical: number;
  revision: number;
  targetLogical: number;
};

type CominsObservedDetail = {
  element: HTMLElement;
  rowId: CominsRowId;
  kind?: "row";
};

type CominsTreeRenderContext<TData> = {
  drag: ReturnType<typeof useCominsTreeDrag<TData>>;
  entriesByRowId: Map<CominsRowId, CominsVisibleTreeRow<TData>>;
  onExpand: (nodeIds?: readonly CominsRowId[]) => void;
  onFold: (nodeIds?: readonly CominsRowId[]) => void;
  toggleOwner: CominsTreeToggleOwner;
  summaryRows: readonly TData[] | undefined;
  /** 접힌 행까지 포함한 모든 행. */
  items: readonly TData[];
  treeColumnId: string | null;
  slots?: CominsTreeSlots<TData>;
};

type CominsTableInnerProps<TData, TGroup = unknown> = CominsFlatTableBaseProps<TData> & CominsRowDetailProps<TData> & {
  viewportContext?: {
    data: CominsViewportData<TData>;
    indices: readonly number[];
    config: CominsViewportDatasource;
    onRequest: (request: CominsViewportRequest) => void | Promise<void>;
    onChangeData?: (data: CominsViewportData<TData>) => void;
  };
  columnFiltering?: CominsColumnFilteringConfig;
  rowGrouping?: CominsRowGroupingConfig<TData, TGroup>;
  tableTransfer?:
    | CominsTableTransferConfig<TData, TGroup>
    | CominsTableTransferConfig<TData, never>;
  treeContext?: CominsTreeRenderContext<TData>;
};

// A fixed-height table can restore its anchor from the existing ID projection.
// Only deletion fallback or a switch to mixed heights needs every encoded key.
function resolveVirtualAnchorTarget(
  pending: CominsPendingVirtualAnchor,
  projection: CominsVirtualProjection,
) {
  const { anchor, previousIds, previousKeys } = pending;
  if (previousIds && !projection.mixed && projection.fixedIds) {
    const id = previousIds[anchor.previousIndex]!;
    const index = Number.isNaN(id)
      ? projection.fixedIds.findIndex(value => Number.isNaN(value))
      : projection.fixedIds.indexOf(id);
    if (index !== -1) {
      return { index, offsetWithinSlot: Math.min(Math.max(0, anchor.offsetWithinSlot), projection.rowHeight) };
    }
  }
  return resolveCominsAnchorTarget({
    anchor,
    getNextHeight: index => projection.mixed ? projection.heightIndex.getHeight(index) : projection.rowHeight,
    nextKeys: projection.mixed ? projection.keys : projection.keys ?? projection.fixedIds!.map(getCominsDataSlotKey),
    previousKeys: previousKeys ?? previousIds!.map(getCominsDataSlotKey),
  });
}

function captureCominsVirtualAnchor(input: {
  logicalScrollTop?: number;
  physicalScrollTop: number;
  projection: CominsVirtualProjection;
  viewportHeight: number;
}): CominsPendingVirtualAnchor | undefined {
  const previousIds = input.projection.mixed ? undefined : input.projection.fixedIds;
  const previousLogicalScrollTop =
    input.logicalScrollTop ??
    (input.projection.mixed
      ? getCominsMixedVirtualRange({
          heightIndex: input.projection.heightIndex,
          overscan: 0,
          physicalScrollTop: input.physicalScrollTop,
          viewportHeight: input.viewportHeight,
        }).logicalScrollTop
      : (() => {
          const metrics = getCominsScrollScale(
            input.projection.visibleRowCount * input.projection.rowHeight,
            input.viewportHeight,
          );

          return Math.min(
            metrics.logicalScrollableHeight,
            Math.max(0, input.physicalScrollTop) * metrics.scrollScale,
          );
        })());
  const anchor = input.projection.mixed
    ? captureCominsScrollAnchor({
        heightIndex: input.projection.heightIndex,
        keys: input.projection.keys,
        logicalScrollTop: previousLogicalScrollTop,
      })
    : (() => {
        if (input.projection.visibleRowCount === 0) {
          return undefined;
        }

        const previousIndex = Math.min(
          input.projection.visibleRowCount - 1,
          Math.floor(previousLogicalScrollTop / input.projection.rowHeight),
        );
        const key = previousIds
          ? getCominsDataSlotKey(previousIds[previousIndex]!)
          : input.projection.keys?.[previousIndex];

        return key === undefined
          ? undefined
          : {
              key,
              offsetWithinSlot:
                previousLogicalScrollTop - previousIndex * input.projection.rowHeight,
              previousIndex,
            };
      })();

  return anchor
    ? {
        anchor,
        previousKeys: input.projection.keys,
        previousIds,
        previousLogicalScrollTop,
        previousPhysicalScrollTop: input.physicalScrollTop,
        previousViewportHeight: input.viewportHeight,
      }
    : undefined;
}

function toClassName(value: CominsClassValue) {
  if (!value || typeof value === "string") {
    return value;
  }

  return Object.entries(value)
    .filter(([, enabled]) => enabled)
    .map(([className]) => className)
    .join(" ");
}

function resolveRowProp<TData, TValue>(
  value: CominsRowPropValue<TData, TValue> | undefined,
  row: TData,
  index: number,
) {
  return typeof value === "function" ? (value as (row: TData, index: number) => TValue)(row, index) : value;
}

function resolveRowProps<TData>(
  rowProps: CominsTableRowProps<TData> | undefined,
  row: TData,
  index: number,
) {
  const disabled = resolveRowProp(rowProps?.disabled, row, index) === true;

  return {
    className: toClassName(resolveRowProp(rowProps?.className, row, index)),
    disabled,
    draggable: !disabled && resolveRowProp(rowProps?.draggable, row, index) === true,
    style: resolveRowProp(rowProps?.style, row, index),
  };
}

function getRowCustomBackground(style: React.CSSProperties | undefined) {
  const background = style?.background ?? style?.backgroundColor;

  return typeof background === "string" || typeof background === "number" ? background : undefined;
}

function getResolvedRowStyle(
  rowHeight: number,
  style: React.CSSProperties | undefined,
  customBackground: string | number | undefined,
) {
  const resolvedStyle = { height: rowHeight, ...style };

  if (customBackground === undefined) {
    return resolvedStyle;
  }

  return {
    ...resolvedStyle,
    "--comins-table-row-custom-background": customBackground,
  } as React.CSSProperties;
}

function createEventRow<TData>(entry: VisibleRowEntry<TData>): CominsEventRow<TData> {
  return {
    data: entry.row,
    dataIndex: entry.absoluteIndex ?? entry.dataIndex,
    id: entry.rowId,
    index: entry.visibleIndex,
  };
}

function createEventColumn<TData>(
  column: CominsTableRuntimeColumn<TData>,
  index: number,
): CominsEventColumn<TData> {
  return {
    definition: column,
    field: column.field,
    id: column.id,
    index,
    label: column.label,
  };
}

function createRowPayload<TData, TEvent>(
  event: TEvent,
  entry: VisibleRowEntry<TData>,
): CominsRowEventPayload<TData, TEvent> {
  return {
    event,
    index: entry.visibleIndex,
    row: createEventRow(entry),
  };
}

function createCellPayload<TData, TEvent>(
  event: TEvent,
  entry: VisibleRowEntry<TData>,
  column: CominsTableRuntimeColumn<TData>,
  columnIndex: number,
  value: unknown,
): CominsCellEventPayload<TData, unknown, TEvent> {
  return {
    column: createEventColumn(column, columnIndex),
    event,
    index: entry.visibleIndex,
    row: createEventRow(entry),
    value,
  };
}

function createComponentColumnPayload<TData>(
  column: CominsTableRuntimeColumn<TData>,
  columnIndex: number,
): CominsCellComponentPayload<TData>["column"] {
  return {
    definition: column,
    field: column.field,
    id: column.id,
    index: columnIndex,
    label: column.label,
  };
}

function createCellComponentPayload<TData>(
  entry: VisibleRowEntry<TData>,
  rowDisabled: boolean,
  rowSelected: boolean,
  selectedRowCount: number,
  column: CominsTableRuntimeColumn<TData>,
  columnIndex: number,
  value: unknown,
): CominsCellComponentPayload<TData> {
  return {
    column: createComponentColumnPayload(column, columnIndex),
    row: {
      data: entry.row,
      dataIndex: entry.absoluteIndex ?? entry.dataIndex,
      disabled: rowDisabled,
      id: entry.rowId,
      index: entry.visibleIndex,
      selected: rowSelected,
    },
    selection: {
      selectedRowCount,
    },
    value,
  };
}

function resolveRenderableCellProps<TData>(
  column: CominsTableRuntimeColumn<TData>,
  payload: CominsCellComponentPayload<TData>,
): CominsColumnProps<TData> | undefined {
  const props = column.cell?.props;

  return typeof props === "function" ? props(payload) : props;
}

function stopTreeSlotControlEvent(event: React.SyntheticEvent<HTMLElement>) {
  const target = event.target instanceof Element ? event.target : null;
  const label = target?.closest("label");
  const control = (label?.control ? label : null)
    ?? target?.closest('input, textarea, select, button, a[href], [contenteditable]:not([contenteditable="false"]), [tabindex], [role="button"], [role="checkbox"], [role="switch"], [role="menuitem"]');
  if (target && control && (event.currentTarget.contains(control) || !event.currentTarget.contains(target))) {
    event.stopPropagation();
  }
}

function resolveDefaultRender(content: React.ReactNode, defaultContent: React.ReactNode): React.ReactNode {
  return content === undefined ? defaultContent : content;
}

function resolveTreeSlotContent<TData>(slot: NonNullable<CominsTreeSlots<TData>["content"]>, params: CominsTreeSlotParams<TData>, defaultContent?: React.ReactNode): React.ReactNode {
  return typeof slot === "function" ? slot(params) : resolveDefaultRender(slot.render?.(params), defaultContent);
}

function renderTreeSlot(name: "leading" | "content" | "trailing", content: React.ReactNode) {
  if (content == null || typeof content === "boolean") return null;
  return (
    <span className={`comins-tree-slot comins-tree-slot--${name}`} data-comins-tree-slot={name}
      onClick={stopTreeSlotControlEvent} onDoubleClick={stopTreeSlotControlEvent}
      onContextMenu={stopTreeSlotControlEvent} onMouseDown={stopTreeSlotControlEvent}
      onPointerDown={stopTreeSlotControlEvent} onKeyDown={stopTreeSlotControlEvent}
      onKeyUp={stopTreeSlotControlEvent} onCopy={stopTreeSlotControlEvent}
      onPaste={stopTreeSlotControlEvent}>
      {content}
    </span>
  );
}

function resolveRenderableCellGuard<TData>(
  guard: CominsClipboardGuard<TData> | undefined,
  payload: CominsCellComponentPayload<TData>,
) {
  if (guard === undefined) {
    return true;
  }

  return typeof guard === "boolean" ? guard : guard(payload);
}

function isRenderableCellDisabled<TData>(
  props: CominsColumnProps<TData> | undefined,
  payload: CominsCellComponentPayload<TData>,
) {
  return props?.disabled !== undefined && resolveRenderableCellGuard(props.disabled, payload) === true;
}

function getRenderableCellClassName<TData>(
  props: CominsColumnProps<TData> | undefined,
  payload: CominsCellComponentPayload<TData>,
) {
  const className = props?.className;

  return typeof className === "function" ? className(payload) : className;
}

function getRenderableCellStyle<TData>(
  props: CominsColumnProps<TData> | undefined,
  payload: CominsCellComponentPayload<TData>,
) {
  const style = props?.style;

  return typeof style === "function" ? style(payload) : style;
}

function formatRenderableCellValue<TData>(
  column: CominsTableRuntimeColumn<TData>,
  payload: CominsCellComponentPayload<TData>,
) {
  if (column.cell?.format) {
    return column.cell.format(payload);
  }

  return deferredDefaultCellValue;
}

function createHeaderComponentPayload<TData>(
  state: Pick<CominsTableState<TData>, "columns" | "columnState" | "columnGroupState" | "sortModel">,
  column: CominsTableRuntimeColumn<TData>,
  columnIndex: number,
  sortRule: ReturnType<typeof getSortRule>,
): CominsHeaderComponentPayload<TData> {
  const columnState = state.columnState[column.id];

  return {
    column: createComponentColumnPayload(column, columnIndex),
    layout: {
      hidden: columnState?.hidden === true || column.hidden === true,
      width: columnState?.width ?? column.width,
    },
    sort: {
      count: state.sortModel.length,
      direction: sortRule?.rule.direction ?? null,
      enabled: Boolean(column.sort),
      priority: sortRule?.priority ?? null,
    },
  };
}

type CominsRenderableComponent<TData> = CominsCellComponent<TData> | CominsHeaderComponent<TData>;
type CominsRenderablePayload<TData> = CominsCellComponentPayload<TData> | CominsHeaderComponentPayload<TData>;

function isCominsCellComponentPayload<TData>(
  payload: CominsRenderablePayload<TData>,
): payload is CominsCellComponentPayload<TData> {
  return "row" in payload && "selection" in payload;
}

function shouldRenderCominsComponent<TData>(
  component: CominsRenderableComponent<TData>,
  payload: CominsRenderablePayload<TData>,
) {
  if (!isCominsCellComponentPayload(payload) || (component.type !== "input" && component.type !== "select")) {
    return true;
  }

  return payload.selection.selectedRowCount === 1 && payload.row.selected;
}

function getRenderableCominsComponents<TData>(
  components: ReadonlyArray<CominsRenderableComponent<TData>> | undefined,
  payload: CominsRenderablePayload<TData>,
) {
  return (components ?? []).filter((component) => shouldRenderCominsComponent(component, payload));
}

function renderCominsComponentSlots<TData>(
  components: ReadonlyArray<CominsRenderableComponent<TData>> | undefined,
  payload: CominsRenderablePayload<TData>,
  direction: "left" | "right",
  interaction?: CominsBuiltInComponentInteraction,
) {
  if (components === undefined || components === null) {
    return [];
  }

  const placedComponents = getRenderableCominsComponents(components, payload)
    .map((component, index) => ({ component, index }))
    .filter(({ component }) => (component.direction ?? "left") === direction);
  const slots: React.ReactNode[] = [];
  for (const { component, index } of placedComponents) {
    const stateful = component.type === "checkbox" || component.type === "toggle" ||
      component.type === "input" || component.type === "virtual-list";
    const slotId = component.id ?? `${component.type}-${index}`;
    const key = stateful && isCominsCellComponentPayload(payload)
      ? JSON.stringify([slotId, payload.row.id])
      : slotId;
    slots.push(
      <span
        className="comins-table__component-slot"
        data-comins-component-align={component.align ?? "center"}
        data-comins-component-direction={direction}
        data-comins-component-id={slotId}
        key={key}
      >
        {renderCominsBuiltInComponent(component as never, payload as never, interaction)}
      </span>,
    );
  }
  return slots;
}

// 종료된 disclosure ref가 slot과 렌더 컨텍스트를 함께 보유하지 않게 한다.
function createDisclosureElementRef(elementsRef: TableLifecycleRef<Map<CominsRowId, HTMLButtonElement>>, rowId: CominsRowId) {
  return (element: HTMLButtonElement | null) => {
    if (element) elementsRef.current.set(rowId, element);
    else elementsRef.current.delete(rowId);
  };
}

// 종료된 자동 높이 행의 ref도 행 데이터와 렌더 컨텍스트를 보유하지 않게 한다.
// DOM 대신 자기 등록의 해제 함수만 보관해 늦은 null 호출이 새 등록을 지우지 않게 한다.
function createAutoHeightRowRef(
  registerDetailElement: CominsDetailElementRegister,
  rowId: CominsRowId,
) {
  let release: CominsDetailElementRelease | null = null;
  return (element: HTMLTableRowElement | null) => {
    release?.();
    release = element ? registerDetailElement(rowId, "auto", element, "row") : null;
  };
}

function blockCominsColumnPlaceholderInteraction(event: React.SyntheticEvent<HTMLElement>) {
  event.preventDefault();
  event.stopPropagation();
}

function blurCominsColumnPlaceholderFocus(event: React.FocusEvent<HTMLElement>) {
  event.stopPropagation();

  if (event.target instanceof HTMLElement) {
    event.target.blur();
  }
}

const EMPTY_COMINS_COLUMN_PINNING: CominsResolvedColumnPinning = {
  columns: new Map(),
  orderedColumnIds: [],
};

const COMINS_COLUMN_PLACEHOLDER_NATIVE_BOUNDARY = Symbol("comins-column-placeholder-native-boundary");

type ColumnPlaceholderBoundary = HTMLTableSectionElement & { [COMINS_COLUMN_PLACEHOLDER_NATIVE_BOUNDARY]?: true };

function blockNativeColumnPlaceholderInput(event: Event) {
  const target = event.target as Node | null;
  const element = target?.nodeType === 1 ? target as Element : target?.parentElement;
  const placeholder = element?.closest('[data-comins-header-body][inert][aria-hidden="true"]');
  const header = event.currentTarget as HTMLTableSectionElement;

  if (placeholder && header.contains(placeholder)) {
    event.preventDefault();
    event.stopPropagation();
  }
}

function bindCominsColumnPlaceholderNativeBoundary(header: ColumnPlaceholderBoundary | null) {
  if (!header || header[COMINS_COLUMN_PLACEHOLDER_NATIVE_BOUNDARY]) {
    return;
  }

  header.addEventListener("change", blockNativeColumnPlaceholderInput, true);
  header.addEventListener("input", blockNativeColumnPlaceholderInput, true);
  Object.defineProperty(header, COMINS_COLUMN_PLACEHOLDER_NATIVE_BOUNDARY, { value: true });
}

const COMINS_COLUMN_PLACEHOLDER_INTERACTION_PROPS = {
  onBeforeInputCapture: blockCominsColumnPlaceholderInteraction,
  onBlurCapture: blockCominsColumnPlaceholderInteraction,
  onChangeCapture: blockCominsColumnPlaceholderInteraction,
  onClickCapture: blockCominsColumnPlaceholderInteraction,
  onContextMenuCapture: blockCominsColumnPlaceholderInteraction,
  onDoubleClickCapture: blockCominsColumnPlaceholderInteraction,
  onFocusCapture: blurCominsColumnPlaceholderFocus,
  onInputCapture: blockCominsColumnPlaceholderInteraction,
  onKeyDownCapture: blockCominsColumnPlaceholderInteraction,
  onKeyPressCapture: blockCominsColumnPlaceholderInteraction,
  onKeyUpCapture: blockCominsColumnPlaceholderInteraction,
  onMouseDownCapture: blockCominsColumnPlaceholderInteraction,
  onMouseMoveCapture: blockCominsColumnPlaceholderInteraction,
  onMouseOutCapture: blockCominsColumnPlaceholderInteraction,
  onMouseOverCapture: blockCominsColumnPlaceholderInteraction,
  onMouseUpCapture: blockCominsColumnPlaceholderInteraction,
  onPointerCancelCapture: blockCominsColumnPlaceholderInteraction,
  onPointerDownCapture: blockCominsColumnPlaceholderInteraction,
  onPointerMoveCapture: blockCominsColumnPlaceholderInteraction,
  onPointerOutCapture: blockCominsColumnPlaceholderInteraction,
  onPointerOverCapture: blockCominsColumnPlaceholderInteraction,
  onPointerUpCapture: blockCominsColumnPlaceholderInteraction,
  onResetCapture: blockCominsColumnPlaceholderInteraction,
  onScrollCapture: blockCominsColumnPlaceholderInteraction,
  onSubmitCapture: blockCominsColumnPlaceholderInteraction,
  onTouchCancelCapture: blockCominsColumnPlaceholderInteraction,
  onTouchEndCapture: blockCominsColumnPlaceholderInteraction,
  onTouchMoveCapture: blockCominsColumnPlaceholderInteraction,
  onTouchStartCapture: blockCominsColumnPlaceholderInteraction,
  onWheelCapture: blockCominsColumnPlaceholderInteraction,
} satisfies React.HTMLAttributes<HTMLElement>;

function getCominsColumnPlaceholderText(label: React.ReactNode, fallback: string): string {
  const collectPlainText = (node: React.ReactNode): string => {
    if (typeof node === "string" || typeof node === "number") {
      return String(node);
    }

    if (Array.isArray(node)) {
      return node.map(collectPlainText).join("");
    }

    if (isValidElement<{ children?: React.ReactNode }>(node) && typeof node.type === "string") {
      return collectPlainText(node.props.children);
    }

    return "";
  };
  const plainText = collectPlainText(label).trim();

  return plainText || fallback;
}

function renderCominsContentWithComponents<TData>(
  content: React.ReactNode,
  components: ReadonlyArray<CominsRenderableComponent<TData>> | undefined,
  payload: CominsRenderablePayload<TData>,
  options: {
    interaction?: CominsBuiltInComponentInteraction;
    showContent?: boolean;
  } = {},
) {
  if (!components?.length) {
    return content;
  }

  const showContent = options.showContent ?? true;
  const renderableComponents = getRenderableCominsComponents(components, payload);

  if (!renderableComponents.length) {
    return content;
  }

  const leftSlots = renderCominsComponentSlots(renderableComponents, payload, "left", options.interaction);
  const rightSlots = renderCominsComponentSlots(renderableComponents, payload, "right", options.interaction);

  if (!showContent) {
    return (
      <span className="comins-table__component-layout" data-comins-component-only="true">
        <span className="comins-table__component-group" data-comins-component-direction="all">
          {leftSlots}
          {rightSlots}
        </span>
      </span>
    );
  }

  return (
    <span className="comins-table__component-layout">
      <span className="comins-table__component-group" data-comins-component-direction="left">
        {leftSlots}
      </span>
      <span className="comins-table__component-content">{content}</span>
      <span className="comins-table__component-group" data-comins-component-direction="right">
        {rightSlots}
      </span>
    </span>
  );
}


function setCominsTreeExpansion<TData>(
  data: readonly CominsTreeNode<TData>[],
  nodeIds: readonly CominsRowId[] | undefined,
  expanded: boolean,
  getRowId: (item: TData, index: number) => CominsRowId,
  defaultExpandAll: boolean,
): readonly CominsTreeNode<TData>[] {
  if (nodeIds?.length === 0) {
    return data;
  }

  type ExpansionEntry = {
    ancestorIds: readonly CominsRowId[];
    hasChildren: boolean;
    node: CominsTreeNode<TData>;
    rowId: CominsRowId;
  };

  const entries: ExpansionEntry[] = [];
  const idByNode = new Map<CominsTreeNode<TData>, CominsRowId>();
  let itemIndex = 0;

  const visit = (nodes: readonly CominsTreeNode<TData>[], ancestorIds: readonly CominsRowId[]) => {
    nodes.forEach((node) => {
      const rowId = getRowId(node.item, itemIndex);
      const hasChildren = Boolean(node.children?.length);
      itemIndex += 1;
      entries.push({ ancestorIds, hasChildren, node, rowId });
      idByNode.set(node, rowId);

      if (node.children?.length) {
        visit(node.children, [...ancestorIds, rowId]);
      }
    });
  };

  visit(data, []);

  const requestedIds = nodeIds ? new Set(nodeIds) : null;
  const targets = entries.filter((entry) => entry.hasChildren && (!requestedIds || requestedIds.has(entry.rowId)));
  const requestedBranchIds = new Set(targets.map((entry) => entry.rowId));
  const expandedById = new Map(
    entries.map((entry) => [entry.rowId, entry.node.expand ?? defaultExpandAll] as const),
  );
  const changes = new Map<CominsRowId, boolean>();

  targets.forEach((entry) => {
    const ancestorsAllowExpand =
      !expanded ||
      !requestedIds ||
      entry.ancestorIds.every((ancestorId) => expandedById.get(ancestorId) === true || requestedBranchIds.has(ancestorId));
    const currentExpanded = entry.node.expand ?? defaultExpandAll;

    if (ancestorsAllowExpand && currentExpanded !== expanded) {
      changes.set(entry.rowId, expanded);
    }
  });

  if (changes.size === 0) {
    return data;
  }

  const applyChanges = (nodes: readonly CominsTreeNode<TData>[]): readonly CominsTreeNode<TData>[] => {
    let changed = false;
    const nextNodes = nodes.map((node) => {
      const rowId = idByNode.get(node);
      const nextExpanded = rowId === undefined ? undefined : changes.get(rowId);
      const nextChildren = node.children ? applyChanges(node.children) : node.children;

      if (nextExpanded === undefined && nextChildren === node.children) {
        return node;
      }

      changed = true;
      return {
        ...node,
        children: nextChildren,
        ...(nextExpanded === undefined ? {} : { expand: nextExpanded }),
      };
    });

    return changed ? nextNodes : nodes;
  };

  return applyChanges(data);
}

type TableLifecycleRef<T> = { current: T };

type TablePointerGestureCleanup = (unmounting?: boolean) => void;

/** 여러 렌더에 걸친 포인터 제스처가 부르는 최신 커밋의 동작. 제스처는 이 값을 ref로만 읽는다. */
type CominsGestureActions<TData> = {
  // 셀 범위 드래그
  getCellAddressFromPoint: (clientX: number, clientY: number) => CominsCellAddress | null;
  updateCellRangeDrag: (address: CominsCellAddress) => void;
  // 열과 열 그룹 이동
  activateColumnMove: (source: CominsColumnMoveHeader, x: number, y: number) => void;
  updateColumnMove: (gesture: CominsColumnMoveGesture, x: number, y: number) => void;
  dropColumnMove: (gesture: CominsColumnMoveGesture, x: number, y: number) => void;
  clearColumnPointerInteraction: () => void;
  // 행과 행 그룹 드래그
  onRowDrag: ((payload: CominsRowDragPayload<TData>) => void) | undefined;
  onAfterDragRow: ((payload: CominsAfterDragRowPayload<TData>) => void) | undefined;
  refreshRowDragSource: (gesture: CominsRowDragGesture<TData>) => boolean;
  updateRowDragTarget: (gesture: CominsRowDragGesture<TData>, x: number, y: number, event?: PointerEvent) => void;
  dropDraggedRow: (
    gesture: CominsRowDragGesture<TData>, moveState: CominsRowMoveState | null,
    crossTarget: CominsCrossTableRowTarget | null, event: PointerEvent,
  ) => [CominsRowDragResult, CominsRowDragReason];
  hasRowGroup: (groupId: CominsRowId) => boolean;
  keepsRowGroups: (getRowGroupId: (row: TData, dataIndex: number) => CominsRowId, rows: readonly TData[]) => boolean;
  canDragRowGroup: (groupId: CominsRowId) => boolean;
  updateRowGroupDragTarget: (gesture: CominsRowGroupDragGesture, x: number, y: number) => void;
  dropRowGroup: (
    sourceGroupId: CominsRowId, moveState: CominsRowGroupMoveState | null,
    crossTarget: CominsCrossTableGroupTarget | null, event: PointerEvent,
  ) => void;
  watchCrossTableDropTarget: (tableId: string, onInvalidate: () => void) => (() => void) | null;
  clearExternalDropMarker: () => void;
} & CominsColumnResizeActions<TData>;

type HorizontalViewportMeasurement = {
  scrollWidth: number;
  outerWidth: number;
  viewportWidth: number;
};

type ViewportGeometryState = HorizontalViewportMeasurement & {
  height: number;
  width: number | undefined;
};

const INITIAL_VIEWPORT_GEOMETRY: ViewportGeometryState = {
  height: 0,
  width: undefined,
  scrollWidth: 0,
  outerWidth: 0,
  viewportWidth: 0,
};

type MeasuredViewportGeometry = ViewportGeometryState & { width: number };
type MeasuredViewportEnd = {
  geometry: MeasuredViewportGeometry;
  clientHeight: number;
  scrollHeight: number;
};
type NativeViewportFit = { columnWidthTotal: number; renderedRowsHeight: number };

function viewportFitsNativeLayout(
  element: HTMLElement,
  header: HTMLElement | null,
  fit: NativeViewportFit | null,
  measurement: MeasuredViewportGeometry,
): boolean {
  if (!fit || measurement.width <= 0 || measurement.height <= 0 ||
      measurement.width < fit.columnWidthTotal || measurement.height > fit.renderedRowsHeight ||
      measurement.viewportWidth !== measurement.outerWidth ||
      measurement.scrollWidth !== measurement.viewportWidth ||
      measurement.width !== measurement.viewportWidth) return false;
  return element.firstElementChild?.getBoundingClientRect().width === measurement.width &&
    (!header || (header.getBoundingClientRect().width === measurement.width &&
      header.firstElementChild?.getBoundingClientRect().width === measurement.width));
}

type ViewportMeasurementResources = {
  containerRef: TableLifecycleRef<HTMLElement | null>;
  observedHorizontalGeometry: TableLifecycleRef<HorizontalViewportMeasurement | null>;
  setViewportGeometry: React.Dispatch<React.SetStateAction<ViewportGeometryState>>;
  viewportFit: TableLifecycleRef<NativeViewportFit | null>;
  measurements: TableLifecycleRef<MeasuredViewportGeometry | null | undefined>;
  measuredEnd: TableLifecycleRef<MeasuredViewportEnd | null>;
  headerRef: TableLifecycleRef<HTMLDivElement | null>;
};

type TableUnmountResources = {
  detailFocusRestorer: ReturnType<typeof createCominsDetailFocusRestorer>;
  externalDropMarkerRef: TableLifecycleRef<HTMLElement | null>;
  transferRejectionTimerRef: TableLifecycleRef<number | null>;
  transferRejectionTargetRef: TableLifecycleRef<HTMLElement | null>;
  pendingTransferFocusRef: TableLifecycleRef<CominsTransferFocusRequest | null>;
  scrollCommitTimeoutRef: TableLifecycleRef<number | null>;
};

type CominsDetailMeasurementUpdate = { height: number; rowId: CominsRowId; width: number; kind?: "row" };

type DetailObserverResources<TData> = {
  applyDetailMeasurementUpdatesRef: TableLifecycleRef<((updates: ReadonlyArray<CominsDetailMeasurementUpdate>) => void) | null>;
  detailObserverRef: TableLifecycleRef<ReturnType<typeof createMeasurementObserver> | null>;
  detailElementsRef: TableLifecycleRef<Map<Element, CominsObservedDetail>>;
  detailElementIndexRef: TableLifecycleRef<CominsDetailElementIndex>;
  fallbackMeasuredDetailElementsRef: TableLifecycleRef<Set<Element>>;
  committedDetailObserverSnapshotRef: TableLifecycleRef<CominsCommittedDetailObserverSnapshot<TData> | null>;
  committedDetailRegistrationRef: TableLifecycleRef<object | null>;
};

type ColumnInteractionResources = {
  columnPointerInteractionRef: TableLifecycleRef<CominsColumnPointerInteraction | null>;
  suppressedSortClickRef: TableLifecycleRef<CominsSuppressedSortClick | null>;
  columnMoveAnimationCleanupRef: TableLifecycleRef<(() => void) | null>;
  setMovingColumnId: React.Dispatch<React.SetStateAction<string | null>>;
  setMovingGroupId: React.Dispatch<React.SetStateAction<string | null>>;
  setColumnMovePointer: React.Dispatch<React.SetStateAction<{ x: number; y: number } | null>>;
  setColumnMoveTarget: React.Dispatch<React.SetStateAction<CominsColumnMoveTarget | null>>;
  resetPendingRef: TableLifecycleRef<boolean>;
};

// Create both effect closures outside render to avoid retaining its initial data context.
function createViewportMeasurementEffect(resources: ViewportMeasurementResources): React.EffectCallback {
  return () => {
    const element = resources.containerRef.current;

    if (!element) {
      return undefined;
    }

    // Undefined means there is no observation. Null means the initial delivery is pending.
    resources.measurements.current = null;
    const stop = CominsLifetime.observeCominsViewport(element, measurement => {
      resources.observedHorizontalGeometry.current = measurement;
      resources.measurements.current = measurement;
      resources.measuredEnd.current = null;
      if (viewportFitsNativeLayout(element, resources.headerRef.current, resources.viewportFit.current, measurement)) return;
      if (measurement.scrollWidth > measurement.viewportWidth &&
          element.dataset.virtualized !== "true" && element.dataset.horizontalOverflow !== "true") {
        const { clientHeight, scrollHeight } = element;
        if (scrollHeight > clientHeight) {
          resources.measuredEnd.current = { geometry: measurement, clientHeight, scrollHeight };
        }
      }
      resources.setViewportGeometry(current =>
        current.height === measurement.height &&
        current.width === measurement.width &&
        current.scrollWidth === measurement.scrollWidth &&
        current.outerWidth === measurement.outerWidth &&
        current.viewportWidth === measurement.viewportWidth ? current : measurement,
      );
    });
    if (!stop) {
      resources.measurements.current = undefined;
      return undefined;
    }
    return () => {
      stop();
      resources.measurements.current = undefined;
      resources.measuredEnd.current = null;
    };
  };
}

/** viewportIndexes는 rowIds와 짝인 배열이거나 행 ID별 인덱스다. 새 블록을 조정하고 다시 그리기 전에는 화면의 행이 새 배열과 어긋난다. */
function isCominsLoadedCellRange(
  rowIds: readonly CominsRowId[],
  viewportIndexes: ReadonlyMap<CominsRowId, number> | readonly number[] | null | undefined,
  anchorId: CominsRowId,
  focusId: CominsRowId,
) {
  if (!viewportIndexes) return true;
  const indexAt = (position: number) =>
    "get" in viewportIndexes ? viewportIndexes.get(rowIds[position]!) : viewportIndexes[position];

  const anchor = rowIds.indexOf(anchorId);
  const focus = rowIds.indexOf(focusId);
  if (anchor < 0 || focus < 0) return false;

  const start = Math.min(anchor, focus);
  const end = Math.max(anchor, focus);
  if (indexAt(start) === undefined) return false;
  for (let index = start; index < end; index++) {
    if (indexAt(index + 1) !== indexAt(index)! + 1) return false;
  }
  return true;
}

function createTablePointerGestureCleanupEffect<TData>(
  handleOwner: CominsHandleOwner<TData>,
  activePointerGestureCleanupRef: TableLifecycleRef<TablePointerGestureCleanup | null>,
  rangeDragAnchorRef: TableLifecycleRef<CominsCellAddress | null>,
  rangeDragMovedRef: TableLifecycleRef<boolean>,
  gestureOwnerRef: TableLifecycleRef<CominsGestureActions<TData> | null>,
  dropIndicator: {
    resetPendingRef: TableLifecycleRef<boolean>;
    rowMoveStateRef: TableLifecycleRef<CominsRowMoveState | null>;
    rowGroupMoveStateRef: TableLifecycleRef<CominsRowGroupMoveState | null>;
    setRowMoveState: (next: null) => void;
    setRowGroupMoveState: (next: null) => void;
  },
  feedback: {
    resetPendingRef: TableLifecycleRef<boolean>;
    transferRejectionTimerRef: TableLifecycleRef<number | null>;
    setResizingColumnId: (next: null) => void;
    setTransferRejectionFeedback: (next: null) => void;
  },
): React.EffectCallback {
  return () => {
    // 드래그 중에 숨겼던 표를 다시 보이면, 그리기 전에 드롭 표시를 지운다.
    if (dropIndicator.resetPendingRef.current) {
      dropIndicator.resetPendingRef.current = false;
      dropIndicator.setRowMoveState(null);
      dropIndicator.setRowGroupMoveState(null);
    }
    // 크기 조절이나 이동 거절 알림 중에 숨긴 표도 같다.
    if (feedback.resetPendingRef.current) {
      feedback.resetPendingRef.current = false;
      feedback.setResizingColumnId(null);
      feedback.setTransferRejectionFeedback(null);
    }

    return () => {
      handleOwner.current = null;
      rangeDragAnchorRef.current = null;
      rangeDragMovedRef.current = false;
      const cleanup = activePointerGestureCleanupRef.current;
      // 실제 언마운트에서는 state를 갱신하지 않고 재연결을 위한 표시만 남긴다.
      const dropping = dropIndicator.rowMoveStateRef.current || dropIndicator.rowGroupMoveStateRef.current;
      if (dropping) dropIndicator.resetPendingRef.current = true;
      if ((cleanup && !dropping) || feedback.transferRejectionTimerRef.current !== null) feedback.resetPendingRef.current = true;

      activePointerGestureCleanupRef.current = null;
      cleanup?.(true);
      dropIndicator.rowMoveStateRef.current = null;
      dropIndicator.rowGroupMoveStateRef.current = null;
      // 언마운트 취소도 최신 동작을 쓰므로 정리한 뒤에만 비운다.
      gestureOwnerRef.current = null;
    };
  };
}

/**
 * 표 루트의 첫 자식으로 두어 앞선 형제와 다른 자식의 effect도 최신 동작을 쓰게 한다.
 * 숨기면 비우고 다시 보일 때는 layout effect만 실행되므로 양쪽에서 게시한다.
 */
function CominsGestureOwnerPublisher<TData>({ actions, changeCallbacks, changeCallbacksRef, domUpdatingRef, ownerRef }: {
  actions: CominsGestureActions<TData>;
  changeCallbacks: CominsTableChangeCallbacks<TData>;
  /** Tree와 Viewport의 콜백은 자기 렌더의 data로 다음 모델을 만들므로 셀의 cleanup보다 먼저 바꾼다. */
  changeCallbacksRef: { current: CominsTableChangeCallbacks<TData> };
  domUpdatingRef: { current: boolean };
  ownerRef: TableLifecycleRef<CominsGestureActions<TData> | null>;
}) {
  const publish = () => { ownerRef.current = actions; };
  useInsertionEffect(() => {
    domUpdatingRef.current = true;
    changeCallbacksRef.current = changeCallbacks;
    publish();
  });
  useCominsLayoutEffect(publish);
  return null;
}

function createCominsCellRangePointerGesture<TData>({ ownerRef, activePointerGestureCleanupRef, rangeDragPointerCleanupRef, rangeDragAnchorRef }: {
  ownerRef: TableLifecycleRef<CominsGestureActions<TData> | null>;
  activePointerGestureCleanupRef: TableLifecycleRef<TablePointerGestureCleanup | null>;
  rangeDragPointerCleanupRef: TableLifecycleRef<(() => void) | null>;
  rangeDragAnchorRef: TableLifecycleRef<CominsCellAddress | null>;
}) {
  const handlePointerMove = (moveEvent: PointerEvent) => {
    if (moveEvent.buttons !== 1) {
      return;
    }

    const owner = ownerRef.current;
    const nextAddress = owner?.getCellAddressFromPoint(moveEvent.clientX, moveEvent.clientY);

    if (nextAddress) {
      owner?.updateCellRangeDrag(nextAddress);
    }
  };
  const cleanup = () => {
    window.removeEventListener("pointermove", handlePointerMove);
    window.removeEventListener("pointerup", handlePointerEnd);
    window.removeEventListener("pointercancel", handlePointerEnd);
    window.removeEventListener("blur", handlePointerEnd);

    if (activePointerGestureCleanupRef.current === cleanup) {
      activePointerGestureCleanupRef.current = null;
    }
    if (rangeDragPointerCleanupRef.current === cleanup) {
      rangeDragPointerCleanupRef.current = null;
    }
  };
  const handlePointerEnd = () => {
    cleanup();
    rangeDragAnchorRef.current = null;
  };
  const attach = () => {
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerEnd);
    window.addEventListener("pointercancel", handlePointerEnd);
    window.addEventListener("blur", handlePointerEnd);
  };

  return { attach, cleanup };
}

/** 행 드래그가 끝날 때까지 유지하는 값. 렌더 클로저와 분리될 수 있는 DOM을 넣지 않는다. */
type CominsRowDragSource<TData> = {
  /** 커밋마다 현재 행으로 바뀐다. */
  row: CominsEventRow<TData>;
  sourceGroupId: CominsRowId | undefined;
  readonly sourceRowId: CominsRowId;
  readonly sourceTableId: string | undefined;
};
type CominsRowDragGesture<TData> = CominsRowDragSource<TData> & {
  readonly autoScroll: ReturnType<typeof createCrossTableAutoScroll>;
  readonly crossTableDropTarget: ReturnType<typeof createCominsCrossTableDropTarget<CominsCrossTableRowTarget>>;
  finished: boolean;
  lastPointerEvent: PointerEvent | null;
  readonly notifyTarget: (pointerEvent: PointerEvent, target: CominsRowDragTarget) => void;
  readonly setMoveState: (next: CominsRowMoveState | null) => void;
};

function createCominsRowDragGesture<TData>({
  ownerRef, commitRef, activePointerGestureCleanupRef, rowMoveStateRef, setRowMoveState, source,
}: {
  ownerRef: TableLifecycleRef<CominsGestureActions<TData> | null>;
  commitRef: TableLifecycleRef<(() => void) | null>;
  activePointerGestureCleanupRef: TableLifecycleRef<TablePointerGestureCleanup | null>;
  rowMoveStateRef: TableLifecycleRef<CominsRowMoveState | null>;
  setRowMoveState: (next: CominsRowMoveState | null) => void;
  source: CominsRowDragSource<TData>;
}) {
  let lastTarget: CominsRowDragTarget | null = null;
  const setMoveState = (next: CominsRowMoveState | null) => {
    rowMoveStateRef.current = next;
    setRowMoveState(next);
  };
  const autoScroll = createCrossTableAutoScroll((clientX, clientY) => {
    ownerRef.current?.updateRowDragTarget(gesture, clientX, clientY);
  });
  const crossTableDropTarget = CominsLifetime.createCominsCrossTableDropTarget<CominsCrossTableRowTarget>(
    (tableId, onInvalidate) => ownerRef.current?.watchCrossTableDropTarget(tableId, onInvalidate) ?? null,
    () => {
      ownerRef.current?.clearExternalDropMarker();
      autoScroll.stop();
      gesture.lastPointerEvent = null;
      lastTarget = null;
      setMoveState({ sourceRowId: gesture.sourceRowId, valid: false });
    },
  );
  const gesture: CominsRowDragGesture<TData> = {
    ...source,
    autoScroll,
    crossTableDropTarget,
    finished: false,
    lastPointerEvent: null,
    notifyTarget: (event, target) => {
      if (areCominsRowDragTargetsEqual(lastTarget, target)) {
        return;
      }

      lastTarget = target;
      const { row, sourceGroupId, sourceTableId } = gesture;
      const onRowDrag = ownerRef.current?.onRowDrag;
      onRowDrag?.({ event, row, sourceGroupId, sourceTableId, target });
    },
    setMoveState,
  };
  const finish = (
    owner: CominsGestureActions<TData> | null,
    event: PointerEvent | null,
    result: CominsRowDragResult,
    reason: CominsRowDragReason,
  ) => {
    if (gesture.finished) {
      return;
    }

    gesture.finished = true;
    const { row, sourceGroupId, sourceTableId } = gesture;
    // 드롭 콜백이 표를 제거했으면 시작할 때의 owner로 끝났음을 알린다.
    const onAfterDragRow = (ownerRef.current ?? owner)?.onAfterDragRow;
    onAfterDragRow?.({
      event,
      reason,
      result,
      row,
      sourceGroupId,
      sourceTableId,
      ...(lastTarget ? { target: lastTarget } : {}),
    });
  };
  const release = () => {
    window.removeEventListener("pointermove", handlePointerMove);
    window.removeEventListener("pointerup", handlePointerUp);
    window.removeEventListener("pointercancel", handlePointerCancel);
    window.removeEventListener("blur", handleWindowBlur);
    window.removeEventListener("keydown", handleKeyDown);
    autoScroll.stop();
    crossTableDropTarget.clear();
    gesture.lastPointerEvent = null;

    if (commitRef.current === validateSource) {
      commitRef.current = null;
    }
    if (activePointerGestureCleanupRef.current === cleanup) {
      activePointerGestureCleanupRef.current = null;
    }
  };
  const cancel = (
    event: PointerEvent | null,
    reason: Extract<CominsRowDragReason, "blur" | "escape" | "pointer-cancel" | "stale-target">,
    resetRenderState = true,
  ) => {
    const owner = ownerRef.current;

    // 표의 layout effect보다 먼저 취소해도 이 커밋의 행을 알린다.
    owner?.refreshRowDragSource(gesture);
    release();
    owner?.clearExternalDropMarker();
    if (resetRenderState) {
      setMoveState(null);
    } else {
      // unmount 정리에서는 렌더링을 예약하지 않고 드래그 참조만 비운다.
      rowMoveStateRef.current = null;
    }
    finish(owner, event, "cancelled", reason);
  };
  const cleanup: TablePointerGestureCleanup = (unmounting = false) => cancel(null, "pointer-cancel", !unmounting);
  const validateSource = () => {
    if (ownerRef.current?.refreshRowDragSource(gesture) === false) {
      cancel(null, "stale-target");
    }
  };
  const handlePointerMove = (moveEvent: PointerEvent) => {
    if (moveEvent.buttons !== 1) {
      return;
    }

    // 앞선 형제나 셀의 layout effect는 표보다 먼저 실행되므로 이벤트마다 현재 행을 다시 읽는다.
    ownerRef.current?.refreshRowDragSource(gesture);
    ownerRef.current?.updateRowDragTarget(gesture, moveEvent.clientX, moveEvent.clientY, moveEvent);
  };
  const handlePointerUp = (upEvent: PointerEvent) => {
    ownerRef.current?.refreshRowDragSource(gesture);
    ownerRef.current?.updateRowDragTarget(gesture, upEvent.clientX, upEvent.clientY, upEvent);
    // 마지막 콜백이 표를 다시 렌더링했을 수 있다.
    const owner = ownerRef.current;
    if (!owner || gesture.finished) return;

    owner.refreshRowDragSource(gesture);
    const moveState = rowMoveStateRef.current;
    const crossTarget = crossTableDropTarget.current;

    release();
    owner.clearExternalDropMarker();
    setMoveState(null);
    const [result, reason] = owner.dropDraggedRow(gesture, moveState, crossTarget, upEvent);
    // 드롭 콜백이 행을 바꿔 거절했으면 현재 행을 알린다.
    if (result === "rejected") ownerRef.current?.refreshRowDragSource(gesture);

    finish(owner, upEvent, result, reason);
  };
  const handlePointerCancel = (cancelEvent: PointerEvent) => {
    cancel(cancelEvent, "pointer-cancel");
  };
  const handleWindowBlur = () => {
    cancel(null, "blur");
  };
  const handleKeyDown = (keyEvent: KeyboardEvent) => {
    if (keyEvent.key === "Escape") {
      keyEvent.preventDefault();
      cancel(null, "escape");
    }
  };
  const attach = (startEvent: PointerEvent) => {
    commitRef.current = validateSource;
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerCancel);
    window.addEventListener("blur", handleWindowBlur);
    window.addEventListener("keydown", handleKeyDown);
    // onBeforeRowDrag가 행을 바꾸거나 옮겼으면 현재 행으로 시작한다.
    validateSource();
    ownerRef.current?.updateRowDragTarget(gesture, startEvent.clientX, startEvent.clientY, startEvent);
  };

  return { attach, cleanup };
}

type CominsRowGroupDragGesture = {
  readonly autoScroll: ReturnType<typeof createCrossTableAutoScroll>;
  readonly crossTableDropTarget: ReturnType<typeof createCominsCrossTableDropTarget<CominsCrossTableGroupTarget>>;
  finished: boolean;
  readonly setMoveState: (next: CominsRowGroupMoveState | null) => void;
  readonly sourceGroupId: CominsRowId;
};

function createCominsRowGroupDragGesture<TData>({
  ownerRef, commitRef, activePointerGestureCleanupRef, rowGroupMoveStateRef, setRowGroupMoveState, sourceGroupId,
}: {
  ownerRef: TableLifecycleRef<CominsGestureActions<TData> | null>;
  commitRef: TableLifecycleRef<(() => void) | null>;
  activePointerGestureCleanupRef: TableLifecycleRef<TablePointerGestureCleanup | null>;
  rowGroupMoveStateRef: TableLifecycleRef<CominsRowGroupMoveState | null>;
  setRowGroupMoveState: (next: CominsRowGroupMoveState | null) => void;
  sourceGroupId: CominsRowId;
}) {
  const setMoveState = (next: CominsRowGroupMoveState | null) => {
    rowGroupMoveStateRef.current = next;
    setRowGroupMoveState(next);
  };
  const autoScroll = createCrossTableAutoScroll((clientX, clientY) => {
    ownerRef.current?.updateRowGroupDragTarget(gesture, clientX, clientY);
  });
  const crossTableDropTarget = CominsLifetime.createCominsCrossTableDropTarget<CominsCrossTableGroupTarget>(
    (tableId, onInvalidate) => ownerRef.current?.watchCrossTableDropTarget(tableId, onInvalidate) ?? null,
    () => {
      ownerRef.current?.clearExternalDropMarker();
      autoScroll.stop();
      setMoveState(null);
    },
  );
  const gesture: CominsRowGroupDragGesture = { autoScroll, crossTableDropTarget, finished: false, setMoveState, sourceGroupId };
  const cleanup: TablePointerGestureCleanup = (unmounting = false) => {
    gesture.finished = true;
    window.removeEventListener("pointermove", handlePointerMove);
    window.removeEventListener("pointerup", handlePointerUp);
    window.removeEventListener("pointercancel", handlePointerCancel);
    window.removeEventListener("blur", handlePointerCancel);
    window.removeEventListener("keydown", handleKeyDown);
    autoScroll.stop();
    crossTableDropTarget.clear();
    ownerRef.current?.clearExternalDropMarker();

    if (commitRef.current === validateSource) {
      commitRef.current = null;
    }
    if (activePointerGestureCleanupRef.current === cleanup) {
      activePointerGestureCleanupRef.current = null;
    }
    // unmount 정리에서는 렌더링을 예약하지 않는다.
    if (!unmounting) setMoveState(null);
  };
  const handlePointerCancel = () => cleanup();
  const validateSource = () => {
    if (ownerRef.current?.hasRowGroup(sourceGroupId) === false) {
      handlePointerCancel();
    }
  };
  const handlePointerMove = (moveEvent: PointerEvent) => {
    if (moveEvent.buttons === 1) {
      ownerRef.current?.updateRowGroupDragTarget(gesture, moveEvent.clientX, moveEvent.clientY);
    }
  };
  const handlePointerUp = (upEvent: PointerEvent) => {
    ownerRef.current?.updateRowGroupDragTarget(gesture, upEvent.clientX, upEvent.clientY);
    const owner = ownerRef.current;
    if (!owner || gesture.finished) return;

    const moveState = rowGroupMoveStateRef.current;
    const crossTarget = crossTableDropTarget.current;

    handlePointerCancel();
    owner.dropRowGroup(sourceGroupId, moveState, crossTarget, upEvent);
  };
  const handleKeyDown = (keyEvent: KeyboardEvent) => {
    if (keyEvent.key === "Escape") {
      handlePointerCancel();
    }
  };
  const attach = () => {
    setMoveState({ position: "before", sourceGroupId, targetGroupId: sourceGroupId });
    commitRef.current = validateSource;
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerCancel);
    window.addEventListener("blur", handlePointerCancel);
    window.addEventListener("keydown", handleKeyDown);
  };

  return { attach, cleanup };
}

function doNothing() {}

function clearCominsSuppressedSortClick(suppressedRef: TableLifecycleRef<CominsSuppressedSortClick | null>) {
  const suppressed = suppressedRef.current;

  if (!suppressed) {
    return;
  }

  suppressed.cleanup();

  if (suppressed.timer !== null) {
    window.clearTimeout(suppressed.timer);
  }

  suppressedRef.current = null;
}

function suppressCominsNextSortClick(suppressedRef: TableLifecycleRef<CominsSuppressedSortClick | null>, columnId: string) {
  if (suppressedRef.current?.columnId === columnId) {
    return;
  }

  CominsLifetime.clearCominsSuppressedSortClick(suppressedRef);
  suppressedRef.current = { cleanup: doNothing, columnId, timer: null };
}

function scheduleCominsSuppressedSortClickClear(suppressedRef: TableLifecycleRef<CominsSuppressedSortClick | null>) {
  const suppressed = suppressedRef.current;

  if (!suppressed) {
    return;
  }

  suppressed.cleanup();
  suppressed.cleanup = doNothing;
  delete suppressed.pendingPointerId;
  suppressed.timer = window.setTimeout(() => {
    if (suppressedRef.current === suppressed) {
      suppressedRef.current = null;
    }
  }, 0);
}

function keepCominsSuppressedSortClickUntilPointerEnd(
  suppressedRef: TableLifecycleRef<CominsSuppressedSortClick | null>,
  pointerId: number,
) {
  const suppressed = suppressedRef.current;

  if (!suppressed) {
    return;
  }

  const handlePointerUp = (event: PointerEvent) => {
    if (event.pointerId === pointerId) CominsLifetime.scheduleCominsSuppressedSortClickClear(suppressedRef);
  };
  const handlePointerCancel = (event: PointerEvent) => {
    if (event.pointerId === pointerId) CominsLifetime.clearCominsSuppressedSortClick(suppressedRef);
  };
  const handleWindowBlur = () => CominsLifetime.clearCominsSuppressedSortClick(suppressedRef);

  suppressed.cleanup();
  suppressed.pendingPointerId = pointerId;
  suppressed.cleanup = () => {
    window.removeEventListener("pointerup", handlePointerUp);
    window.removeEventListener("pointercancel", handlePointerCancel);
    window.removeEventListener("blur", handleWindowBlur);
  };
  window.addEventListener("pointerup", handlePointerUp);
  window.addEventListener("pointercancel", handlePointerCancel);
  window.addEventListener("blur", handleWindowBlur, { once: true });
}

function startCominsColumnPointerGesture<TData>({
  ownerRef, interactionRef, suppressedRef, gesture, pointerId, pointerType, isMousePointer, startX, startY, activateImmediately,
}: {
  ownerRef: TableLifecycleRef<CominsGestureActions<TData> | null>;
  interactionRef: TableLifecycleRef<CominsColumnPointerInteraction | null>;
  suppressedRef: TableLifecycleRef<CominsSuppressedSortClick | null>;
  gesture: CominsColumnMoveGesture;
  pointerId: number;
  pointerType: string;
  isMousePointer: boolean;
  startX: number;
  startY: number;
  activateImmediately: boolean;
}) {
  const { source } = gesture;
  const suppressPendingSort = () => {
    if (source.kind === "column") {
      CominsLifetime.suppressCominsNextSortClick(suppressedRef, source.id);
    }
  };
  const activateCurrent = (x: number, y: number) => {
    const current = interactionRef.current;

    if (!current || current !== interaction || current.active || current.blocked) {
      return;
    }

    current.active = true;
    current.cancelSort = true;
    suppressPendingSort();
    ownerRef.current?.activateColumnMove(source, x, y);
  };
  const handlePointerMove = (moveEvent: PointerEvent) => {
    const current = interactionRef.current;

    if (current !== interaction || moveEvent.pointerId !== pointerId) {
      return;
    }

    if (!current.active && !current.blocked && isMousePointer) {
      const intent = getCominsColumnMouseIntent({
        clientX: moveEvent.clientX,
        clientY: moveEvent.clientY,
        startX: current.startX,
        startY: current.startY,
      });

      if (intent === "activate") {
        activateCurrent(moveEvent.clientX, moveEvent.clientY);
      } else if (intent === "cancel") {
        current.blocked = true;
        current.cancelSort = true;
        suppressPendingSort();
      }
    }

    if (!current.active && !current.blocked && !isMousePointer) {
      const distance = Math.hypot(moveEvent.clientX - current.startX, moveEvent.clientY - current.startY);

      if (distance > 4) {
        current.blocked = true;
        current.cancelSort = true;
        window.clearTimeout(current.timer ?? undefined);
        suppressPendingSort();
      }
    }

    if (current.active) {
      moveEvent.preventDefault();
      ownerRef.current?.updateColumnMove(gesture, moveEvent.clientX, moveEvent.clientY);
    }
  };
  const handlePointerUp = (upEvent: PointerEvent) => {
    const current = interactionRef.current;

    if (current !== interaction || upEvent.pointerId !== pointerId) return;

    const owner = ownerRef.current;

    try {
      if (current.active) {
        owner?.dropColumnMove(gesture, upEvent.clientX, upEvent.clientY);
      }
    } finally {
      // A throwing layout callback must not leave the gesture's listeners and preview behind.
      if (interactionRef.current === interaction) {
        if (current.cancelSort) {
          CominsLifetime.scheduleCominsSuppressedSortClickClear(suppressedRef);
        }

        owner?.clearColumnPointerInteraction();
      }
    }
  };
  const handlePointerCancel = (cancelEvent: PointerEvent) => {
    if (interactionRef.current !== interaction || cancelEvent.pointerId !== pointerId) return;
    CominsLifetime.clearCominsSuppressedSortClick(suppressedRef);
    ownerRef.current?.clearColumnPointerInteraction();
  };
  const handleKeyDown = (keyEvent: KeyboardEvent) => {
    if (keyEvent.key === "Escape") {
      keyEvent.preventDefault();

      if (interactionRef.current === interaction && interaction.cancelSort) {
        CominsLifetime.keepCominsSuppressedSortClickUntilPointerEnd(suppressedRef, pointerId);
      }

      ownerRef.current?.clearColumnPointerInteraction();
    }
  };
  const handleWindowBlur = () => {
    CominsLifetime.clearCominsSuppressedSortClick(suppressedRef);
    ownerRef.current?.clearColumnPointerInteraction();
  };
  const interaction: CominsColumnPointerInteraction = {
    active: false,
    blocked: false,
    cancelSort: false,
    cleanup: () => {
      window.removeEventListener("pointermove", handlePointerMove, true);
      window.removeEventListener("pointerup", handlePointerUp, true);
      window.removeEventListener("pointercancel", handlePointerCancel, true);
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("blur", handleWindowBlur);
    },
    id: source.id,
    kind: source.kind,
    pointerId,
    pointerType,
    startX,
    startY,
    timer: null,
  };

  if (!isMousePointer) {
    interaction.timer = window.setTimeout(() => {
      const current = interactionRef.current;

      if (current === interaction && !current.active && !current.blocked) {
        activateCurrent(current.startX, current.startY);
      }
    }, 1000);
  }

  interactionRef.current = interaction;
  window.addEventListener("pointermove", handlePointerMove, true);
  window.addEventListener("pointerup", handlePointerUp, true);
  window.addEventListener("pointercancel", handlePointerCancel, true);
  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("blur", handleWindowBlur);

  if (activateImmediately) {
    activateCurrent(interaction.startX, interaction.startY);
  }
}

function createTableScrollCleanupEffect(scrollFrameRef: TableLifecycleRef<number | null>): React.EffectCallback {
  return () => () => {
    const frame = scrollFrameRef.current;
    scrollFrameRef.current = null;
    if (frame !== null) window.cancelAnimationFrame(frame);
  };
}

function clearCominsTransferRejection(
  timer: TableLifecycleRef<number | null>,
  target: TableLifecycleRef<HTMLElement | null>,
) {
  if (timer.current !== null) {
    window.clearTimeout(timer.current);
    timer.current = null;
  }

  target.current?.removeAttribute("data-comins-transfer-rejected");
  target.current = null;
}

function createCominsTransferRejectionTimeout(
  timer: TableLifecycleRef<number | null>,
  target: TableLifecycleRef<HTMLElement | null>,
  setFeedback: (feedback: null) => void,
) {
  return () => {
    clearCominsTransferRejection(timer, target);
    setFeedback(null);
  };
}

function createCominsCrossTableDropTarget<TTarget extends CominsCrossTableDropTarget>(
  watch: (tableId: string, onInvalidate: () => void) => (() => void) | null,
  onInvalidate: () => void,
) {
  let current: TTarget | null = null;
  let release: (() => void) | null = null;
  const clear = () => {
    current = null;
    release?.();
    release = null;
  };
  return {
    clear,
    get current() { return current; },
    set(next: TTarget | null) {
      if (!next) {
        clear();
        return null;
      }
      if (current?.instanceId !== next.instanceId || current.tableId !== next.tableId) {
        clear();
        release = watch(next.tableId, () => {
          clear();
          onInvalidate();
        });
        if (!release) return null;
      }
      current = next;
      return current;
    },
  };
}

type CominsTransferFocusRequest = {
  attempts: number;
  frame: number | null;
  getTargetRoot: () => HTMLElement | null;
  identity: string;
  kind: "group" | "row";
};

function clearCominsTransferFocus(pending: TableLifecycleRef<CominsTransferFocusRequest | null>) {
  const frame = pending.current?.frame;
  pending.current = null;
  if (frame != null) window.cancelAnimationFrame(frame);
}

function createCominsTransferFocusLookup<TData, TGroup>(
  coordinator: CominsTableTransferCoordinator<TData, TGroup>,
  scope: string,
  sourceTableId: string,
  sourceInstanceId: string,
  targetTableId: string,
  targetInstanceId: string,
) {
  return () => {
    const source = getReactTransferSnapshot(coordinator, scope, sourceTableId);
    if (source?.instanceId !== sourceInstanceId || !source.root?.isConnected) return null;

    const target = getReactTransferSnapshot(coordinator, scope, targetTableId);
    return target?.instanceId === targetInstanceId && target.root?.isConnected ? target.root : null;
  };
}

function scheduleCominsTransferFocus(pending: TableLifecycleRef<CominsTransferFocusRequest | null>) {
  // This frame only retains the ref. Cleanup also releases its current lookup.
  const frame = window.requestAnimationFrame(function attemptFocus() {
    const request = pending.current;
    if (request?.frame !== frame) return;

    const root = request.getTargetRoot();
    if (!root) {
      pending.current = null;
      return;
    }

    const row = [...root.querySelectorAll<HTMLElement>(
      request.kind === "row" ? "[data-comins-transfer-row-id]" : "[data-comins-transfer-group-id]",
    )].find((candidate) =>
      (request.kind === "row" ? candidate.dataset.cominsTransferRowId : candidate.dataset.cominsTransferGroupId)
        === request.identity,
    );
    const focusTarget = request.kind === "group"
      ? row?.querySelector<HTMLElement>(".comins-row-group-drag-handle, .comins-row-group-expander")
      : row;

    request.attempts -= 1;
    if (!focusTarget && request.attempts > 0) {
      scheduleCominsTransferFocus(pending);
      return;
    }

    pending.current = null;
    focusCominsElement(focusTarget ?? root, { preventScroll: true });
  });
  pending.current!.frame = frame;
}

function createTableUnmountEffect(resources: TableUnmountResources): React.EffectCallback {
  return () => () => {
    resources.detailFocusRestorer.dispose();

    const marker = resources.externalDropMarkerRef.current;

    if (marker) {
      marker.removeAttribute("data-comins-cross-row-drop-position");
      marker.removeAttribute("data-comins-group-drop-position");
      marker.removeAttribute("data-comins-group-drop-valid");
      marker.removeAttribute("data-comins-row-drop-valid");
      resources.externalDropMarkerRef.current = null;
    }

    clearCominsTransferRejection(resources.transferRejectionTimerRef, resources.transferRejectionTargetRef);

    clearCominsTransferFocus(resources.pendingTransferFocusRef);

    if (resources.scrollCommitTimeoutRef.current !== null) {
      window.clearTimeout(resources.scrollCommitTimeoutRef.current);
    }
  };
}

/** 관찰자는 상세가 열려 있는 동안 유지되므로 만든 시점의 렌더 데이터를 잡지 않도록 ref로만 최신 값을 읽는다. */
function createDetailObserver({ detailObserverRef, detailElementsRef, applyDetailMeasurementUpdatesRef }: Pick<
  DetailObserverResources<unknown>, "detailObserverRef" | "detailElementsRef" | "applyDetailMeasurementUpdatesRef"
>) {
  const updates: CominsDetailMeasurementUpdate[] = [];
  const observer = createMeasurementObserver({
    onMeasure: measurement => {
      const observed = detailElementsRef.current.get(measurement.element);
      if (!observed) return;
      const height = observed.kind === "row" ? measurement.rectHeight : measurement.height;
      const width = measurement.width;
      if (Number.isFinite(height) && height > 0) {
        updates.push({ height, rowId: observed.rowId, width, kind: observed.kind });
      }
    },
    onBatchComplete: () => {
      // 처리 함수가 없어도 버퍼는 비워 다음 묶음에 오래된 측정이 섞이지 않게 한다.
      const batch = updates.splice(0);
      applyDetailMeasurementUpdatesRef.current?.(batch);
    },
  });

  detailObserverRef.current = observer;

  for (const observed of detailElementsRef.current.values()) {
    observer.observe(observed.element);
  }

  return observer;
}

// 자동 높이 행의 ref가 이 함수를 잡으므로 렌더의 data 대신 refs와 이번 렌더의 token만 보유한다.
function createDetailElementRegistrar(
  resources: Omit<DetailObserverResources<unknown>, "committedDetailObserverSnapshotRef">,
  registrationToken: object,
) {
  const { detailObserverRef, detailElementsRef, applyDetailMeasurementUpdatesRef } = resources;
  return CominsLifetime.createCominsDetailElementRegistrar(resources, registrationToken, () => {
    CominsLifetime.createDetailObserver({ detailObserverRef, detailElementsRef, applyDetailMeasurementUpdatesRef });
  });
}

function createDetailObserverCleanupEffect<TData>(resources: DetailObserverResources<TData>): React.EffectCallback {
  return () => () => {
    resources.detailObserverRef.current?.dispose();
    resources.detailObserverRef.current = null;
    resources.applyDetailMeasurementUpdatesRef.current = null;
    // 등록은 각 요소의 ref와 effect가 해제한다. React 18 StrictMode는 effect만 다시 실행하고 ref는 다시 부르지 않으므로,
    // 여기서 비우면 자동 높이 행을 다음 렌더까지 관찰하지 못한다.
    resources.fallbackMeasuredDetailElementsRef.current.clear();
    resources.committedDetailObserverSnapshotRef.current = null;
    resources.committedDetailRegistrationRef.current = null;
  };
}

function createColumnInteractionCleanupEffect(resources: ColumnInteractionResources): React.EffectCallback {
  return () => {
    // Activity 등 상태를 보존한 effect 재연결은 DOM이 복구된 뒤, 그리기 전에 초기화한다.
    if (resources.resetPendingRef.current) {
      resources.resetPendingRef.current = false;
      resources.setMovingColumnId(null);
      resources.setMovingGroupId(null);
      resources.setColumnMovePointer(null);
      resources.setColumnMoveTarget(null);
    }

    return () => {
      // 실제 언마운트에서는 state를 갱신하지 않고 재연결을 위한 표시만 남긴다.
      resources.resetPendingRef.current = true;
      const interaction = resources.columnPointerInteractionRef.current;

      if (interaction) {
        interaction.cleanup();

        if (interaction.timer !== null) {
          window.clearTimeout(interaction.timer);
        }
      }

      resources.columnPointerInteractionRef.current = null;

      const suppressed = resources.suppressedSortClickRef.current;

      if (suppressed) {
        suppressed.cleanup();

        if (suppressed.timer !== null) {
          window.clearTimeout(suppressed.timer);
        }

        resources.suppressedSortClickRef.current = null;
      }

      resources.columnMoveAnimationCleanupRef.current?.();
    };
  };
}

/** 응답을 기다리는 동안 유지되는 콜백이 요청 시점의 렌더 데이터를 잡지 않게 한다. */
function createCominsLazyLoadSettledHandler(
  requestId: number,
  lazyRequestIdRef: { current: number },
  lazyLoadingReasonRef: { current: CominsLazyLoadReason | null },
  lazyAbortControllerRef: { current: AbortController | null },
) {
  return () => {
    if (lazyRequestIdRef.current !== requestId) return;
    lazyLoadingReasonRef.current = null;
    lazyAbortControllerRef.current = null;
  };
}

function createCominsLazyLoadCleanup(
  lazyRequestIdRef: { current: number },
  lazyLoadingReasonRef: { current: CominsLazyLoadReason | null },
  lazyAbortControllerRef: { current: AbortController | null },
) {
  return () => {
    lazyRequestIdRef.current += 1;
    const controller = lazyAbortControllerRef.current;
    lazyAbortControllerRef.current = null;
    // Keep the request busy while synchronous abort listeners can dispatch scroll.
    try {
      controller?.abort();
    } finally {
      lazyLoadingReasonRef.current = null;
    }
  };
}

const bodyRenderHelpers = Object.freeze({
  getCominsTransferIdentity,
  createDisclosureElementRef,
  createAutoHeightRowRef,
  resolveRowProps,
  getRowCustomBackground,
  createEventRow,
  createRowPayload,
  selectRowForContextMenu,
  getResolvedRowStyle,
  createCellComponentPayload,
  resolveRenderableCellProps,
  isRenderableCellDisabled,
  toClassName,
  getRenderableCellClassName,
  getRenderableCellStyle,
  formatRenderableCellValue,
  getRenderableCominsComponents,
  renderCominsContentWithComponents,
  renderTreeSlot,
  resolveTreeSlotContent,
  createCellPayload,
});

type CominsTableChangeCallbacks<TData> = Parameters<typeof notifyReactStateChanges<TData>>[2];

/**
 * `source` is the grouped table's last reconciled data when rows were edited since, otherwise null.
 * It stays paired with its table so a render between updates compares values of one generation.
 */
type CominsTableBox<TData> = { source: readonly TData[] | null; table: CominsTableState<TData> };

/** Reads the source from a ref because retained callbacks can outlive a grouping change. */
function boxCominsTable<TData>(
  boxRef: { current: CominsTableBox<TData> },
  sourceDataRef: { readonly current: readonly TData[] | null },
  table: CominsTableState<TData>,
) {
  const data = sourceDataRef.current;
  const source = data !== null && table.rows !== data ? data : null;
  // Reusing the box keeps React's bail-out for updates that change nothing.
  if (boxRef.current.table !== table || boxRef.current.source !== source) boxRef.current = { source, table };
  return boxRef.current;
}

/**
 * Groups come straight from props, but rows are reconciled one passive effect later.
 * Until then a grouped table renders rows and columns derived from its current input.
 */
function useCominsRenderTable<TData>(
  { source, table }: CominsTableBox<TData>,
  grouped: boolean,
  input: Parameters<typeof reconcileReactState<TData>>[0]["nextInput"],
) {
  const pending = grouped && input.rows !== table.rows && input.rows !== (source ?? table.rows);
  const { columnGroups, columns, getRowId, pagination, rows, showHeader } = input;
  const pendingTable = useMemo(
    () => pending
      ? reconcileReactState({
          columnOrderHistory: table.columnOrder, current: table, dataChanged: true, getRowIdChanged: false, nextInput: input,
        }).state
      : null,
    // Settled renders keep no input in the memo.
    pending
      ? [table, columnGroups, columns, getRowId, pagination, rows, showHeader]
      : [null, null, null, null, null, null, null],
  );
  return { pending, table: pendingTable ?? table };
}

/** Rendered first so earlier handles are blocked before sibling cleanups, refs, and layout effects run. */
function CominsRowsPending<TData>({ data, grouped, pagination, pendingRef, projected, reconciledRef, tableRef }: {
  data: readonly TData[];
  grouped: boolean;
  /** 그룹 표가 조정 전에 새 입력을 투영한 렌더. */
  projected: boolean;
  pagination: unknown;
  pendingRef: { current: boolean };
  reconciledRef: { readonly current: { data: readonly TData[]; pagination: unknown } };
  tableRef: { readonly current: { rows: readonly TData[] } };
}) {
  useInsertionEffect(() => {
    // An urgent render can precede the reconciled update. Its effect has already run and will not unblock again.
    if (grouped) {
      const dataPending = reconciledRef.current.data !== data;
      if (projected ? dataPending || reconciledRef.current.pagination !== pagination : dataPending && tableRef.current.rows !== data) {
        pendingRef.current = true;
      }
      return;
    }
    // Rows the table already has are not new. Tree and Viewport tables pass them back in a new array.
    const { rows } = tableRef.current;
    if (reconciledRef.current.data !== data && (rows.length !== data.length || rows.some((row, index) => row !== data[index]))) {
      pendingRef.current = true;
    }
  });
  return null;
}

function CominsTableInner<TData, TGroup>(
  {
    "buffer-size": bufferSize,
    cellSelection = true,
    rowSelectionOnClick = true,
    clipboard = false,
    clipboardPaste = false,
    fillHandle = false,
    onClipboardError,
    className,
    columnFiltering,
    columnGroups,
    columns,
    data,
    "data-testid": dataTestId,
    emptyComponent,
    emptyContent,
    estimatedRowDetailHeight,
    estimatedRowHeight,
    getRowHeight,
    expandedRowIds,
    getRowDetailHeight,
    getRowId,
    hasMoreRows = false,
    infiniteScroll = false,
    infiniteScrollThreshold = 160,
    lazyLoad = false,
    lazyLoadBatchSize = 30,
    lazyLoadMode = "append",
    lazyLoadThreshold,
    loading = false,
    loadingComponent,
    loadingContent,
    loadingMore = false,
    multiSort = false,
    onChangeColumnLayout,
    onChangeData,
    onChangeSelection,
    onChangeSort,
    onChangeSortModel,
    onClickCell,
    onClickRow,
    onContextMenuCell,
    onContextMenuRow,
    onChangeExpandedRowIds,
    onDoubleClickCell,
    onDoubleClickRow,
    onKeyDownCell,
    onKeyDownRow,
    onLazyLoad,
    onLoadMore,
    onAfterDragRow,
    onBeforeRowDrag,
    onRowDrag,
    pagination,
    persistHeaderWhenEmpty = true,
    rowHeight: providedRowHeight = 36,
    rowGrouping,
    rowProps,
    isRowExpandable,
    renderRowDetail,
    rowDetail,
    showColumnMoveHandle = true,
    showHeader = true,
    skeletonRowCount,
    style,
    summary,
    tableRef,
    tableTransfer,
    theme,
    treeContext,
    viewportContext,
    virtualized = false,
  }: CominsTableInnerProps<TData, TGroup> & { tableRef: React.ForwardedRef<CominsTableRef<TData>> },
) {
  const rowHeight = normalizeCominsRowHeight(providedRowHeight);
  const [detailFocusRestorer] = useState(CominsLifetime.createCominsDetailFocusRestorer);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const footerRef = useRef<HTMLDivElement | null>(null);
  const headerRef = useRef<HTMLDivElement | null>(null);
  const horizontalScrollbarRef = useRef<HTMLDivElement | null>(null);
  const synchronizedScrollLeftRef = useRef(0);
  const tableRootRef = useRef<HTMLDivElement | null>(null);
  const handleOwner = useRef<CominsHandleOwner<TData>>({ current: null, exposed: false }).current;
  const expansionOwner = useRef<CominsExpansionActions | null>(null);
  const changeCallbacks: CominsTableChangeCallbacks<TData> = {
    onChangeColumnLayout,
    onChangeData,
    onChangeSelection,
    onChangeSort,
    onChangeSortModel,
  };
  const changeCallbacksRef = useRef(changeCallbacks);
  const bodyRenderOutput: CominsBodyRenderOutput = { activeCellTooltipContent: undefined };
  const copiedCellRef = useRef<CominsCopiedCell | null>(null);
  const copiedRangeRef = useRef<CominsCopiedCellRange | null>(null);
  const copiedRowRef = useRef<CominsCopiedRow<TData> | null>(null);
  const detailMeasurementsRef = useRef(
    new Map<CominsRowId, CominsDetailMeasurement>(),
  );
  const rowMeasurementsRef = useRef(new Map<CominsRowId, CominsRowMeasurement<TData>>());
  const committedViewportIndexRef = useRef<{ key: object; index: CominsViewportHeightIndex } | null>(null);
  const viewportMeasurementAnchorRef = useRef<{ index: number; offset: number; previousPhysicalScrollTop: number } | null>(null);
  const detailElementsRef = useRef(
    new Map<Element, CominsObservedDetail>(),
  );
  const detailElementIndexRef = useRef<CominsDetailElementIndex>(new Map());
  const fallbackMeasuredDetailElementsRef = useRef(new Set<Element>());
  const detailObserverRef = useRef<ReturnType<typeof createMeasurementObserver> | null>(null);
  const applyDetailMeasurementUpdatesRef = useRef<((updates: ReadonlyArray<CominsDetailMeasurementUpdate>) => void) | null>(null);
  const committedDetailObserverSnapshotRef = useRef<
    CominsCommittedDetailObserverSnapshot<TData> | null
  >(null);
  const committedDetailRegistrationRef = useRef<object | null>(null);
  const detailRegistrationToken = {};
  const rowDetailToggleElementsRef = useRef(new Map<CominsRowId, HTMLButtonElement>());
  const activePointerGestureCleanupRef = useRef<TablePointerGestureCleanup | null>(null);
  const gestureOwnerRef = useRef<CominsGestureActions<TData> | null>(null);
  const gestureCommitRef = useRef<(() => void) | null>(null);
  const columnPointerInteractionRef = useRef<CominsColumnPointerInteraction | null>(null);
  const columnInteractionResetPendingRef = useRef(false);
  const columnMoveAnimationCleanupRef = useRef<(() => void) | null>(null);
  const columnMoveAnimationSnapshotRef = useRef<Map<HTMLElement, number> | null>(null);
  const headerRendererBodyRef = useRef<Map<string, { body: React.ReactNode; renderer: unknown; kind: "render" | "legacy" }> | null>(null);
  const lastCellAnchorRef = useRef<CominsCellAddress | null>(null);
  const lazyAbortControllerRef = useRef<AbortController | null>(null);
  const lazyLoadingReasonRef = useRef<CominsLazyLoadReason | null>(null);
  const onLazyLoadRef = useRef(onLazyLoad);
  const columnsRef = useRef(columns);
  const lazyRequestIdRef = useRef(0);
  const lastLoadMoreRowCountRef = useRef<number | null>(null);
  const lastRowAnchorRef = useRef<CominsRowId | null>(null);
  const rangeDragAnchorRef = useRef<CominsCellAddress | null>(null);
  const rangeDragInputRef = useRef<{
    rowIds: readonly CominsRowId[];
    viewportIndexById: ReadonlyMap<CominsRowId, number> | null;
  } | null>(null);
  const rangeDragPointerCleanupRef = useRef<(() => void) | null>(null);
  const rangeDragMovedRef = useRef(false);
  const rowMoveStateRef = useRef<CominsRowMoveState | null>(null);
  const pendingRowMoveScrollTopRef = useRef<number | null>(null);
  const rowGroupMoveStateRef = useRef<CominsRowGroupMoveState | null>(null);
  const dropIndicatorResetPendingRef = useRef(false);
  const feedbackResetPendingRef = useRef(false);
  const externalDropMarkerRef = useRef<HTMLElement | null>(null);
  const transferRejectionTargetRef = useRef<HTMLElement | null>(null);
  const transferRejectionTimerRef = useRef<number | null>(null);
  const pendingTransferFocusRef = useRef<CominsTransferFocusRequest | null>(null);
  const groupDisclosureElementsRef = useRef(new Map<CominsRowId, HTMLButtonElement>());
  const pendingGroupDisclosureFocusRef = useRef<CominsRowId | null>(null);
  const focusedLeafRowIdRef = useRef<CominsRowId | null>(null);
  const previousGroupedRowIdsRef = useRef<ReadonlySet<CominsRowId> | null>(null);
  const anchorRevisionRef = useRef(0);
  const logicalAnchorTransactionRef = useRef<CominsLogicalAnchorTransaction | null>(null);
  const pendingDetailAnchorRef = useRef<CominsPendingDetailAnchor | null>(null);
  const requestedScrollTopRef = useRef(0);
  const previousVirtualProjectionRef = useRef<CominsVirtualProjection | null>(null);
  const scrollCommitTimeoutRef = useRef<number | null>(null);
  const scrollFrameRef = useRef<number | null>(null);
  const suppressedSortClickRef = useRef<CominsSuppressedSortClick | null>(null);
  const [viewportGeometry, setViewportGeometry] = useState(INITIAL_VIEWPORT_GEOMETRY);
  const {
    height: containerHeight,
    width: measuredContainerWidth,
    scrollWidth: horizontalScrollContentWidth,
    outerWidth: horizontalViewportOuterWidth,
    viewportWidth: horizontalViewportWidth,
  } = viewportGeometry;
  const containerWidth = measuredContainerWidth ?? 0;
  const observedHorizontalGeometry = useRef<HorizontalViewportMeasurement | null>(null);
  const hadHorizontalOverflow = useRef(false);
  const measuredViewportEnd = useRef<MeasuredViewportEnd | null>(null);
  const viewportFit = useRef<NativeViewportFit | null>(null);
  const viewportMeasurements = useRef<MeasuredViewportGeometry | null | undefined>(undefined);
  const [detailLayoutVersion, setDetailLayoutVersion] = useState(0);
  const [rowFontRevision, setRowFontRevision] = useState(0);
  const [movingColumnId, setMovingColumnId] = useState<string | null>(null);
  const [movingGroupId, setMovingGroupId] = useState<string | null>(null);
  const [columnMovePointer, setColumnMovePointer] = useState<{ x: number; y: number } | null>(null);
  const [columnMoveTarget, setColumnMoveTarget] = useState<CominsColumnMoveTarget | null>(null);
  const [logicalAnchorTransaction, setLogicalAnchorTransaction] =
    useState<CominsLogicalAnchorTransaction | null>(null);
  const [resizingColumnId, setResizingColumnId] = useState<string | null>(null);
  const [rowMoveState, setRowMoveState] = useState<CominsRowMoveState | null>(null);
  const [rowGroupMoveState, setRowGroupMoveState] = useState<CominsRowGroupMoveState | null>(null);
  const [transferRejectionFeedback, setTransferRejectionFeedback] =
    useState<CominsTransferRejectionFeedbackState | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const requestScrollTop = (next: number) => {
    // Track queued updates as well as rendered state so back-to-back frames can reverse direction.
    if (requestedScrollTopRef.current === next && scrollTop === next) return;
    requestedScrollTopRef.current = next;
    setScrollTop(next);
  };
  const tableInstanceId = useId();
  const cellTooltip = CominsLifetime.useCominsCellTooltip(tableInstanceId);
  const effectiveData = data;
  const groupingRequested =
    !treeContext &&
    rowGrouping !== null &&
    typeof rowGrouping === "object" &&
    rowGrouping !== undefined &&
    Array.isArray(rowGrouping.groups) &&
    typeof rowGrouping.getGroupId === "function" &&
    typeof rowGrouping.getRowGroupId === "function";
  const filteringRequested =
    !treeContext &&
    columnFiltering !== null &&
    typeof columnFiltering === "object" &&
    columnFiltering !== undefined &&
    Array.isArray(columnFiltering.model);
  const normalizedTableTransfer =
    !treeContext &&
    !filteringRequested &&
    !infiniteScroll &&
    !lazyLoad &&
    tableTransfer !== null &&
    typeof tableTransfer === "object" &&
    typeof tableTransfer.scope === "string" &&
    tableTransfer.scope.length > 0 &&
    typeof tableTransfer.tableId === "string" &&
    tableTransfer.tableId.length > 0 &&
    isCominsTableTransferCoordinator<TData, TGroup>(tableTransfer.coordinator)
      ? tableTransfer as CominsTableTransferConfig<TData, TGroup>
      : undefined;
  const effectivePagination = useMemo(
    () => groupingRequested
      ? { pageIndex: 0, pageSize: Math.max(1, effectiveData.length) }
      : pagination,
    [effectiveData.length, groupingRequested, pagination],
  );
  const effectiveRowProps = filteringRequested
    ? { ...rowProps, draggable: false }
    : rowProps;
  // Reuse the projection only in the render that actually initialized this state.
  let initial: ReturnType<typeof initializeCominsTableAndLayout<TData>> | undefined;
  const [box, setBox] = useState<CominsTableBox<TData>>(() => {
    initial = initializeCominsTableAndLayout({
      columnGroups,
      columns,
      getRowId,
      pagination: effectivePagination,
      rows: effectiveData,
      showHeader,
      theme,
    });
    return { source: null, table: initial.state };
  });
  const committedTable = box.table;
  const { pending: rowsPending, table: state } = CominsLifetime.useCominsRenderTable(box, groupingRequested, {
    columnGroups, columns, getRowId, pagination: effectivePagination, rows: effectiveData, showHeader,
  });
  const boxRef = useRef(box);
  const sourceDataRef = useRef<readonly TData[] | null>(groupingRequested ? effectiveData : null);
  const rowsPendingRef = useRef(false);
  /** 새 동작은 게시했지만 행의 DOM은 아직 이전 인덱스를 가진 동안 참이다. */
  const domUpdatingRef = useRef(false);
  // 자식의 DOM을 모두 바꾸고 cleanup까지 실행한 뒤에 끝난다.
  useInsertionEffect(() => { domUpdatingRef.current = false; });
  const rowDisabledRef = useRef(effectiveRowProps?.disabled);
  const stateRef = useRef(committedTable);
  const rowsRevisionRef = useRef<{ revision: object; rows: readonly TData[] | null }>({ revision: {}, rows: null });
  const columnOrderHistoryRef = useRef(committedTable.columnOrder);
  const retiredColumnIdsRef = useRef<readonly string[]>([]);
  const stateInputRef = useRef({
    columnGroups, columns, data: effectiveData, getRowId, pagination: effectivePagination, showHeader, viewportIndices: viewportContext?.indices,
  });
  const virtualBufferSize = Math.max(0, Math.floor(Number.isFinite(bufferSize) ? Number(bufferSize) : 10));
  const resolvedLazyLoadBatchSize = Math.max(1, Math.floor(lazyLoadBatchSize));
  const resolvedLazyLoadThreshold = Math.max(0, Math.floor(lazyLoadThreshold ?? infiniteScrollThreshold));
  const hasLazyLoadHandler = typeof onLazyLoad === "function";
  const resolvedRowDetailRender = rowDetail?.render ?? renderRowDetail;
  const rowDetailEnabled = typeof resolvedRowDetailRender === "function" && !treeContext && !viewportContext;
  const normalizedExpandedRowIds = useMemo(() => {
    const seen = new Set<CominsRowId>();

    return (expandedRowIds ?? []).filter((rowId) => {
      if (seen.has(rowId)) {
        return false;
      }

      seen.add(rowId);
      return true;
    });
  }, [expandedRowIds]);
  const expandedRowIdSet = useMemo(
    () => new Set(normalizedExpandedRowIds),
    [normalizedExpandedRowIds],
  );
  const rowDetailToggleOwner = CominsLifetime.useCominsRowDetailToggleOwner(
    normalizedExpandedRowIds,
    expandedRowIdSet,
    rowDetailEnabled ? onChangeExpandedRowIds : undefined,
  );
  const clearActivePointerGesture = () => {
    const cleanup = activePointerGestureCleanupRef.current;

    activePointerGestureCleanupRef.current = null;
    cleanup?.();
  };
  const registerActivePointerGesture = (cleanup: TablePointerGestureCleanup) => {
    const tableRoot = tableRootRef.current;
    if (!tableRoot) return false;

    clearActivePointerGesture();
    // The previous gesture's cancellation callback can unmount or claim a new gesture.
    if (tableRootRef.current !== tableRoot || activePointerGestureCleanupRef.current) return false;

    activePointerGestureCleanupRef.current = cleanup;
    return true;
  };
  const releaseActivePointerGesture = (cleanup: TablePointerGestureCleanup) => {
    if (activePointerGestureCleanupRef.current === cleanup) {
      activePointerGestureCleanupRef.current = null;
    }
  };
  const clearExternalDropMarker = () => {
    const marker = externalDropMarkerRef.current;

    if (!marker) {
      return;
    }

    marker.removeAttribute("data-comins-cross-row-drop-position");
    marker.removeAttribute("data-comins-group-drop-position");
    marker.removeAttribute("data-comins-group-drop-valid");
    marker.removeAttribute("data-comins-row-drop-valid");
    externalDropMarkerRef.current = null;
  };
  const showTransferRejectionFeedback = (
    rejection: CominsTableTransferRejection<TData, TGroup>,
    targetSnapshot: CominsTableTransferRegistrationSnapshot<TData, TGroup>,
    clientX: number,
    clientY: number,
  ) => {
    const feedback = targetSnapshot.config.rejectionFeedback;
    const sourceRoot = tableRootRef.current;
    const targetRoot = targetSnapshot.root;

    if (feedback === false) {
      return;
    }

    clearCominsTransferRejection(transferRejectionTimerRef, transferRejectionTargetRef);
    setTransferRejectionFeedback(null);
    const duplicateId = rejection.conflict.kind === "group"
      ? rejection.conflict.groupId
      : rejection.conflict.rowId;
    const defaultContent = (
      <>
        <strong>Duplicate ID</strong>
        <span>{`The ID "${String(duplicateId)}" already exists.`}</span>
      </>
    );
    const render = feedback?.tooltip?.render;
    const renderedContent = render ? render(rejection) : feedback?.renderTooltip?.(rejection);
    const content = render ? renderedContent === undefined ? defaultContent : renderedContent : renderedContent ?? defaultContent;
    const requestedDuration = feedback?.duration ?? 1800;
    const duration = Number.isFinite(requestedDuration)
      ? Math.max(500, Math.min(10000, requestedDuration))
      : 1800;

    // Feedback callbacks can disconnect or unregister either table.
    const source = getRegisteredTransferSnapshot(rejection.sourceTableId);
    const target = getRegisteredTransferSnapshot(rejection.targetTableId);
    if (
      tableRootRef.current !== sourceRoot || !sourceRoot?.isConnected || !targetRoot?.isConnected ||
      source?.root !== sourceRoot || source.instanceId !== tableInstanceId ||
      target?.root !== targetRoot || target.instanceId !== targetSnapshot.instanceId
    ) {
      return;
    }

    // A renderer can synchronously trigger another rejection before returning.
    if (transferRejectionTimerRef.current !== null) {
      clearCominsTransferRejection(transferRejectionTimerRef, transferRejectionTargetRef);
    }
    targetRoot.setAttribute("data-comins-transfer-rejected", "true");
    transferRejectionTargetRef.current = targetRoot;
    setTransferRejectionFeedback({ content, x: clientX, y: clientY });
    transferRejectionTimerRef.current = window.setTimeout(
      CominsLifetime.createCominsTransferRejectionTimeout(transferRejectionTimerRef, transferRejectionTargetRef, setTransferRejectionFeedback),
      duration,
    );
  };
  const setExternalDropMarker = (
    element: HTMLElement,
    kind: "group" | "row",
    valid: boolean,
    position?: "after" | "append" | "before",
  ) => {
    clearExternalDropMarker();
    externalDropMarkerRef.current = element;

    if (kind === "group") {
      element.dataset.cominsGroupDropValid = valid ? "true" : "false";

      if (position === "after" || position === "before") {
        element.dataset.cominsGroupDropPosition = position;
      }
      return;
    }

    element.dataset.cominsRowDropValid = valid ? "true" : "false";

    if (element.dataset.cominsRowDataIndex !== undefined) {
      element.dataset.cominsCrossRowDropPosition = "before";
    }
  };
  const getRegisteredTransferSnapshot = (tableId: string) => normalizedTableTransfer
    ? getReactTransferSnapshot(normalizedTableTransfer.coordinator, normalizedTableTransfer.scope, tableId)
    : null;
  const getCrossTableTransferHit = (clientX: number, clientY: number): CominsTransferTableHit<TData, TGroup> | null => normalizedTableTransfer
    ? getBrowserTransferHit({ sourceTableId: normalizedTableTransfer.tableId, scope: normalizedTableTransfer.scope, instanceId: tableInstanceId, root: tableRootRef.current, clientX, clientY, document, getSnapshot: getRegisteredTransferSnapshot })
    : null;
  const isCurrentCrossTableTransferHit = (
    hit: CominsTransferTableHit<TData, TGroup>,
    marker: HTMLElement,
  ) => {
    if (!normalizedTableTransfer || !marker.isConnected || !hit.root.isConnected ||
        marker.closest("[data-comins-table-instance-id]") !== hit.root) {
      return false;
    }

    const source = getRegisteredTransferSnapshot(normalizedTableTransfer.tableId);
    const target = getRegisteredTransferSnapshot(hit.snapshot.endpoint.tableId);
    return source?.root?.isConnected === true && source.root === tableRootRef.current &&
      source.instanceId === tableInstanceId && target?.instanceId === hit.snapshot.instanceId &&
      target.root === hit.root && target.viewport === hit.snapshot.viewport;
  };
  const watchCrossTableDropTarget = (targetTableId: string, onInvalidate: () => void) => {
    if (!normalizedTableTransfer) return null;
    const { coordinator, scope, tableId } = normalizedTableTransfer;
    return CominsLifetime.watchCominsTableTransfer(coordinator, scope, tableId, targetTableId, onInvalidate);
  };
  const publishCrossTableTransfer = (
    result: CominsTableTransferResult<TData, TGroup>,
    targetInstanceId: string,
    kind: "group" | "row",
    id: CominsRowId,
  ) => {
    if (!normalizedTableTransfer) return false;
    const { coordinator, scope, tableId } = normalizedTableTransfer;
    const getTargetRoot = CominsLifetime.createCominsTransferFocusLookup(
      coordinator, scope, tableId, tableInstanceId, result.target.tableId, targetInstanceId,
    );

    // The model helpers invoke consumer callbacks that can retire either registration.
    if (!getTargetRoot()) return false;

    const pending = pendingTransferFocusRef;
    clearCominsTransferFocus(pending);
    const request: CominsTransferFocusRequest = {
      attempts: 3,
      frame: null,
      getTargetRoot,
      identity: getCominsTransferIdentity(id),
      kind,
    };
    pending.current = request;
    let emitted = false;
    try {
      emitted = emitCominsTableTransfer(coordinator, result);
    } finally {
      // A synchronous onTransfer can retire an endpoint or publish a newer transfer.
      if (pending.current === request) {
        if (emitted && getTargetRoot()) scheduleCominsTransferFocus(pending);
        else pending.current = null;
      }
    }
    return emitted;
  };

  // 표보다 앞선 형제의 layout effect가 스크롤해도 새 data의 offset을 새 콜백에 보낸다.
  useInsertionEffect(() => {
    onLazyLoadRef.current = onLazyLoad;
  }, [onLazyLoad]);
  useInsertionEffect(() => {
    columnsRef.current = columns;
  }, [columns]);

  const requestLazyLoad = (reason: CominsLazyLoadReason) => {
    const lazyLoadHandler = onLazyLoadRef.current;

    if (groupingRequested || filteringRequested || !lazyLoad || lazyLoadMode !== "append" || !lazyLoadHandler || lazyLoadingReasonRef.current) {
      return;
    }

    // 새 data를 조정하기 전의 스크롤도 화면에 나온 새 행 다음부터 요청한다.
    const currentRowsLength = rowsPendingRef.current ? effectiveData.length : stateRef.current.rows.length;

    if (reason === "scroll" && (!hasMoreRows || loading || loadingMore)) {
      return;
    }

    const controller = new AbortController();
    const requestId = lazyRequestIdRef.current + 1;
    const offset = reason === "scroll" ? currentRowsLength : 0;

    lazyRequestIdRef.current = requestId;
    lazyAbortControllerRef.current?.abort();
    lazyAbortControllerRef.current = controller;
    lazyLoadingReasonRef.current = reason;
    if (reason !== "scroll") {
      requestScrollTop(0);
      if (containerRef.current) {
        setCominsScrollTop(containerRef.current, 0);
      }
    }
    let result: Promise<void> | void;

    try {
      result = lazyLoadHandler({
        limit: resolvedLazyLoadBatchSize,
        offset,
        reason,
        signal: controller.signal,
      });
    } catch {
      lazyLoadingReasonRef.current = null;
      lazyAbortControllerRef.current = null;
      return;
    }

    void settleRequestCompletion(
      result,
      controller.signal,
      CominsLifetime.createCominsLazyLoadSettledHandler(requestId, lazyRequestIdRef, lazyLoadingReasonRef, lazyAbortControllerRef),
    );
  };

  useEffect(() => {
    if (groupingRequested || filteringRequested || !lazyLoad || !hasLazyLoadHandler) {
      return undefined;
    }

    requestLazyLoad("initial");

    return CominsLifetime.createCominsLazyLoadCleanup(lazyRequestIdRef, lazyLoadingReasonRef, lazyAbortControllerRef);
  }, [filteringRequested, groupingRequested, hasLazyLoadHandler, lazyLoad, resolvedLazyLoadBatchSize]);

  useEffect(() => {
    const previousInput = stateInputRef.current;

    if (
      previousInput.columns === columns &&
      previousInput.columnGroups === columnGroups &&
      previousInput.data === effectiveData &&
      previousInput.getRowId === getRowId &&
      previousInput.pagination === effectivePagination &&
      previousInput.showHeader === showHeader
    ) {
      // Data replaced while hidden can return to the reconciled input before this effect runs again.
      rowsPendingRef.current = false;
      return;
    }

    stateInputRef.current = {
      columnGroups, columns, data: effectiveData, getRowId, pagination: effectivePagination, showHeader, viewportIndices: viewportContext?.indices,
    };
    const current = stateRef.current;
    const result = reconcileReactState({
      current,
      nextInput: { columnGroups, columns, getRowId, pagination: effectivePagination, rows: effectiveData, showHeader },
      columnOrderHistory: columnOrderHistoryRef.current,
      retiredColumnIds: retiredColumnIdsRef.current,
      dataChanged: previousInput.data !== effectiveData,
      getRowIdChanged: previousInput.getRowId !== getRowId,
      viewportIndices: viewportContext?.indices,
    });
    const next = result.state;
    columnOrderHistoryRef.current = result.columnOrderHistory;
    retiredColumnIdsRef.current = result.retiredColumnIds;
    result.invalidatedDetailRowIds.forEach(rowId => detailMeasurementsRef.current.delete(rowId));
    // 행 수가 같아도 새 목록이면 다음 행을 다시 요청할 수 있다. 길이가 바뀐 경우는 아래 effect가 처리한다.
    if (lastLoadMoreRowCountRef.current !== null && next.rows.some((row, index) => row !== current.rows[index])) {
      lastLoadMoreRowCountRef.current = null;
    }
    stateRef.current = next;
    sourceDataRef.current = groupingRequested ? effectiveData : null;
    rowsPendingRef.current = false;
    setBox(CominsLifetime.boxCominsTable(boxRef, sourceDataRef, next));
    notifyReactInputChanges(current, next, changeCallbacksRef.current, () => stateRef.current);
  }, [columnGroups, columns, effectiveData, effectivePagination, getRowId, showHeader]);

  useEffect(() => {
    if (lastLoadMoreRowCountRef.current !== null && lastLoadMoreRowCountRef.current !== state.rows.length) {
      lastLoadMoreRowCountRef.current = null;
    }
  }, [state.rows.length]);

  useCominsLayoutEffect(CominsLifetime.createTablePointerGestureCleanupEffect(
    handleOwner, activePointerGestureCleanupRef, rangeDragAnchorRef, rangeDragMovedRef, gestureOwnerRef,
    { resetPendingRef: dropIndicatorResetPendingRef, rowMoveStateRef, rowGroupMoveStateRef, setRowMoveState, setRowGroupMoveState },
    { resetPendingRef: feedbackResetPendingRef, transferRejectionTimerRef, setResizingColumnId, setTransferRejectionFeedback },
  ), []);
  useCominsLayoutEffect(CominsLifetime.createTableScrollCleanupEffect(scrollFrameRef), []);

  useEffect(CominsLifetime.createTableUnmountEffect({
    detailFocusRestorer,
    externalDropMarkerRef,
    transferRejectionTimerRef,
    transferRejectionTargetRef,
    pendingTransferFocusRef,
    scrollCommitTimeoutRef,
  }), []);

  useCominsLayoutEffect(CominsLifetime.createViewportMeasurementEffect({
    containerRef,
    observedHorizontalGeometry,
    viewportFit,
    measurements: viewportMeasurements,
    measuredEnd: measuredViewportEnd,
    headerRef,
    setViewportGeometry,
  }), []);

  useCominsLayoutEffect(() => {
    if (virtualized) {
      const currentScrollTop = containerRef.current?.scrollTop ?? 0;
      requestScrollTop(currentScrollTop);
    } else if (scrollFrameRef.current !== null) {
      window.cancelAnimationFrame(scrollFrameRef.current);
      scrollFrameRef.current = null;
    }
  }, [virtualized]);

  useEffect(() => {
    if (detailMeasurementsRef.current.size === 0) return;
    reconcileCominsDetailMeasurements(
      detailMeasurementsRef.current,
      new Set(state.rowIds),
    );
  }, [state.rowIds, state.rows]);
  useEffect(() => {
    if (!getRowHeight) return;
    return CominsLifetime.observeCominsFontChanges(CominsLifetime.createCominsRowFontChangeHandler(setRowFontRevision));
  }, [Boolean(getRowHeight)]);

  const updateMixedProjectionDetailHeight = (
    snapshot: CominsCommittedDetailObserverSnapshot<TData>,
    rowId: CominsRowId,
    height: number,
    width: number,
    kind?: "row",
  ) => {
    const projection = snapshot.projection;

    if (!projection || (kind !== "row" && width !== snapshot.contentWidth)) {
      return false;
    }

    const slotIndex = projection.slotIndexByRowId.get(rowId);
    const slot = slotIndex === undefined ? undefined : projection.slots[slotIndex];

    if (slotIndex === undefined || slot?.kind !== "data") {
      return false;
    }

    if (kind === "row") {
      if (!slot.autoHeight) return false;
      const delta = projection.heightIndex.updateHeight(slotIndex, height + (slot.detail?.height ?? 0));
      slot.rowHeight = height;
      return delta !== 0;
    }
    if (slot.detail?.mode !== "auto") return false;

    const nextSlotHeight =
      projection.heightIndex.getHeight(slotIndex) - slot.detail.height + height;
    const delta = projection.heightIndex.updateHeight(slotIndex, nextSlotHeight);

    slot.detail.estimated = false;
    slot.detail.height = height;
    return delta !== 0;
  };

  const applyDetailMeasurementUpdates = (
    updates: ReadonlyArray<CominsDetailMeasurementUpdate>,
  ) => {
    const snapshot = committedDetailObserverSnapshotRef.current;

    if (!snapshot) {
      return;
    }

    const accepted = updates.filter(({ height, rowId, width, kind }) => {
      if (kind === "row") {
        const slot = snapshot.rowSlots.get(rowId);
        const current = rowMeasurementsRef.current.get(rowId);
        return slot?.autoHeight && (!current || current.row !== slot.row || current.layoutKey !== snapshot.rowLayoutKey || current.contentRevision !== snapshot.rowContentRevision || Math.abs(current.height - height) >= .5);
      }
      const current = detailMeasurementsRef.current.get(rowId);

      return (
        !current ||
        current.width !== width ||
        Math.abs(current.height - height) >= 0.5
      );
    });

    if (accepted.length === 0) {
      return;
    }

    const projection = snapshot.projection;
    const viewport = containerRef.current;
    const viewportHeight = viewport?.clientHeight || snapshot.viewportHeight;
    const currentPendingDetailAnchor = pendingDetailAnchorRef.current;
    const viewportIndex = committedViewportIndexRef.current?.index;
    if (viewportContext && viewportIndex && viewport && !viewportMeasurementAnchorRef.current) {
      const logical = logicalAnchorTransactionRef.current && Math.abs(viewport.scrollTop - logicalAnchorTransactionRef.current.actualPhysical) <= .5 ? logicalAnchorTransactionRef.current.targetLogical : viewport.scrollTop * getCominsScrollScale(viewportIndex.getTotalHeight(), viewportHeight).scrollScale;
      const index = viewportIndex.findIndexAtOffset(logical);
      viewportMeasurementAnchorRef.current = { index, offset: logical - viewportIndex.getPrefixHeight(index), previousPhysicalScrollTop: viewport.scrollTop };
    }
    const pendingAnchor =
      currentPendingDetailAnchor?.status === "pending"
        ? currentPendingDetailAnchor
        : !currentPendingDetailAnchor && projection && viewport
        ? captureCominsVirtualAnchor({
            logicalScrollTop:
              logicalAnchorTransactionRef.current &&
              Math.abs(
                viewport.scrollTop -
                  logicalAnchorTransactionRef.current.actualPhysical,
              ) <= 0.5
                ? logicalAnchorTransactionRef.current.targetLogical
                : undefined,
            physicalScrollTop: viewport.scrollTop,
            projection: {
              heightIndex: projection.heightIndex,
              keys: projection.keys,
              mixed: true,
            },
            viewportHeight,
          })
        : undefined;
    let updatedActiveIndex = false;

    for (const update of accepted) {
      if (update.kind === "row") {
        const slot = snapshot.rowSlots.get(update.rowId)!;
        rowMeasurementsRef.current.set(update.rowId, { height: update.height, row: slot.row, layoutKey: snapshot.rowLayoutKey, contentRevision: snapshot.rowContentRevision });
        if (viewportIndex && slot.absoluteIndex !== undefined) {
          viewportIndex.updateHeight(slot.absoluteIndex, update.height);
          slot.rowHeight = update.height;
        }
      } else {
        detailMeasurementsRef.current.set(update.rowId, { height: update.height, width: update.width });
      }
      updatedActiveIndex =
        updateMixedProjectionDetailHeight(
          snapshot,
          update.rowId,
          update.height,
          update.width,
          update.kind,
        ) || updatedActiveIndex;
    }

    // 측정 콜백도 새 블록을 추가하므로 최신 commit의 보존 구간으로 캐시 한도를 다시 적용한다.
    if (viewportIndex && snapshot.viewportRetainRange) {
      viewportIndex.retain(snapshot.viewportRetainRange);
    }

    if (
      pendingAnchor &&
      updatedActiveIndex &&
      currentPendingDetailAnchor?.status !== "pending"
    ) {
      const revision = anchorRevisionRef.current + 1;

      anchorRevisionRef.current = revision;
      pendingDetailAnchorRef.current = {
        ...pendingAnchor,
        revision,
        status: "pending",
      };
    }

    if (updatedActiveIndex || !projection) {
      setDetailLayoutVersion((current) => current + 1);
    }
  };

  useCominsLayoutEffect(CominsLifetime.createDetailObserverCleanupEffect({
    applyDetailMeasurementUpdatesRef,
    detailObserverRef,
    detailElementsRef,
    detailElementIndexRef,
    fallbackMeasuredDetailElementsRef,
    committedDetailObserverSnapshotRef,
    committedDetailRegistrationRef,
  }), []);

  const registerDetailElement = CominsLifetime.createDetailElementRegistrar({
    applyDetailMeasurementUpdatesRef,
    detailObserverRef,
    detailElementsRef,
    detailElementIndexRef,
    fallbackMeasuredDetailElementsRef,
    committedDetailRegistrationRef,
  }, detailRegistrationToken);

  const notifyChanges = (
    current: CominsTableState<TData>,
    next: CominsTableState<TData>,
    options: { columnLayoutChanged?: boolean } = {},
  ) => {
    notifyReactStateChanges(current, next, changeCallbacksRef.current, options, () => stateRef.current);
  };

  const commitState = (
    updater: CominsTableState<TData> | ((current: CominsTableState<TData>) => CominsTableState<TData>),
    options: { columnLayoutChanged?: boolean } = {},
  ) => {
    const current = stateRef.current;
    const next = typeof updater === "function" ? updater(current) : updater;

    // Rows computed before reconciliation would overwrite the new data.
    if (rowsPendingRef.current && next.rows !== current.rows) return;

    columnOrderHistoryRef.current = reconcileColumnOrderHistory(
      columnOrderHistoryRef.current,
      next.columnOrder,
      next.columns.map((column) => column.id),
    );
    stateRef.current = next;
    setBox(CominsLifetime.boxCominsTable(boxRef, sourceDataRef, next));
    notifyChanges(current, next, options);
  };

  /** 행을 바꾸는 동안 앱의 콜백이 표의 상태나 data를 바꾸거나 표를 제거했으면 그 결과를 버린다. */
  const isCurrentEdit = (current: CominsTableState<TData>) =>
    stateRef.current === current && !rowsPendingRef.current && gestureOwnerRef.current !== null;

  const { columns: runtimeColumns, columnGroups: runtimeGroups, columnOrder, columnState, columnGroupState } = state;
  const { visibleColumns, headerRows } = useMemo(() => initial?.state === state ? initial.layout : getReactColumnLayoutProjection({
    columns: runtimeColumns, columnGroups: runtimeGroups, columnOrder, columnState, columnGroupState,
  }), [runtimeColumns, runtimeGroups, columnOrder, columnState, columnGroupState]);
  // Do not let closures from the mounting render retain its initial state.
  initial = undefined;
  const columnWidths = useMemo(() => {
    const configuredWidths: Array<number | undefined> = [];
    let fixedTotal = 0;
    let flexibleCount = 0;

    for (const column of visibleColumns) {
      const width = state.columnState[column.id]?.width ?? column.width;
      configuredWidths.push(width);
      if (width === undefined) {
        flexibleCount += 1;
      } else {
        fixedTotal += width;
      }
    }

    const unmeasured = containerWidth <= 0;
    const flexibleWidth = flexibleCount === 0 ? 0 : unmeasured
      ? `${100 / visibleColumns.length}%`
      : Math.max(0, (containerWidth - fixedTotal) / flexibleCount);
    const widths: Array<number | string> = [];

    for (let index = 0; index < visibleColumns.length; index += 1) {
      const column = visibleColumns[index]!;
      const width = configuredWidths[index] ?? flexibleWidth;
      widths.push(typeof width === "string" ? width : Math.min(
        getEffectiveColumnMaxWidth(column),
        Math.max(getEffectiveColumnMinWidth(column), width),
      ));
    }

    return widths;
  }, [containerWidth, state.columnState, visibleColumns]);
  // 요약 셀은 고정 열이 없어도 열 위치와 span을 계산할 때 이 투영을 사용한다.
  const needsColumnPinning = Boolean(summary) ||
    visibleColumns.some((column) => state.columnState[column.id]?.pinned !== undefined) ||
    state.columnGroups.some((group) => state.columnGroupState[group.id]?.pinned !== undefined);
  const columnPinningBlocks = useMemo(() => {
    if (!needsColumnPinning) return [];

    const groupIdByColumnId = new Map<string, string>();

    for (const group of state.columnGroups) {
      for (const columnId of group.children) {
        groupIdByColumnId.set(columnId, group.id);
      }
    }

    const visibleColumnIds = new Set(visibleColumns.map((column) => column.id));
    const widthByColumnId = new Map(
      visibleColumns.map((column, index) => [
        column.id,
        typeof columnWidths[index] === "number" ? columnWidths[index] : 0,
      ] as const),
    );
    const emittedGroups = new Set<string>();
    return visibleColumns.flatMap((column) => {
      const groupId = groupIdByColumnId.get(column.id);

      if (!groupId) {
        return [{
          columnIds: [column.id],
          columnWidths: [widthByColumnId.get(column.id) ?? 0],
          id: `column:${column.id}`,
          pinned: state.columnState[column.id]?.pinned,
        }];
      }

      if (emittedGroups.has(groupId)) {
        return [];
      }

      emittedGroups.add(groupId);
      const group = state.columnGroups.find((candidate) => candidate.id === groupId);
      const columnIds = visibleColumns
        .map((candidate) => candidate.id)
        .filter((columnId) => visibleColumnIds.has(columnId) && group?.children.includes(columnId));

      return [{
        columnIds,
        columnWidths: columnIds.map((columnId) => widthByColumnId.get(columnId) ?? 0),
        id: `group:${groupId}`,
        pinned: state.columnGroupState[groupId]?.pinned,
      }];
    });

  }, [columnWidths, needsColumnPinning, state.columnGroupState, state.columnGroups, state.columnState, visibleColumns]);
  const columnPinning = useMemo(
    () => needsColumnPinning
      ? resolveCominsColumnPinning(columnPinningBlocks, containerWidth)
      : EMPTY_COMINS_COLUMN_PINNING,
    [columnPinningBlocks, containerWidth, needsColumnPinning],
  );
  const getPinnedColumnAttributes = (columnId: string) => {
    const pin = columnPinning.columns.get(columnId);

    return {
      boundary: pin?.boundary,
      pinned: pin?.pinned,
      style: pin?.pinned
        ? {
            [pin.pinned]: pin.offset,
            position: "sticky",
          } as React.CSSProperties
        : undefined,
    };
  };
  const columnWidthTotal = useMemo(() => {
    let totalWidth = 0;

    for (const width of columnWidths) {
      if (typeof width !== "number") {
        return undefined;
      }

      totalWidth += width;
    }

    return totalWidth;
  }, [columnWidths]);
  const tableWidth = useMemo(() => {
    if (typeof columnWidthTotal !== "number") {
      return undefined;
    }

    return Math.max(containerWidth, columnWidthTotal);
  }, [columnWidthTotal, containerWidth]);
  const detailContentWidth =
    typeof tableWidth === "number" && Number.isFinite(tableWidth)
      ? Math.round(tableWidth)
      : 0;
  const normalizedColumnFilters = useMemo(
    () => filteringRequested
      ? normalizeCominsColumnFilterModel({
          columns: state.columns,
          model: columnFiltering?.model,
        })
      : [],
    [columnFiltering?.model, filteringRequested, state.columns],
  );
  const filteringActive = normalizedColumnFilters.length > 0;
  const normalizedColumnFilterById = useMemo(
    () => new Map(normalizedColumnFilters.map((rule) => [rule.column.id, rule] as const)),
    [normalizedColumnFilters],
  );
  const filterSourceRows = useMemo(() => filteringRequested
    ? state.rows.map((data, dataIndex) => ({ data, dataIndex, id: state.rowIds[dataIndex]! }))
    : [], [filteringRequested, state.rows, state.rowIds]);
  const filteredDataIndexes = useMemo(
    () => filteringRequested
      ? getCominsFilteredRowIndexes({
          columns: state.columns,
          model: columnFiltering?.model,
          rows: filterSourceRows,
        })
      : state.rows.map((_row, index) => index),
    [columnFiltering?.model, filteringRequested, state.columns, filterSourceRows, state.rows],
  );
  const treeSummaryRows = treeContext?.summaryRows;
  const needsSummaryRows = Boolean(summary) && treeSummaryRows == null;
  const filteredSummaryRows = useMemo(
    () => needsSummaryRows ? filteredDataIndexes.flatMap((dataIndex) => {
      const row = state.rows[dataIndex];
      return row === undefined ? [] : [row];
    }) : undefined,
    [filteredDataIndexes, needsSummaryRows, state.rows],
  );
  const summaryCells = useMemo(() => {
    if (!summary) {
      return [];
    }

    const summaryValues = resolveCominsSummaryValues(treeSummaryRows ?? filteredSummaryRows ?? [], visibleColumns, summary);
    const cells: Array<{
      className?: string;
      colSpan: number;
      column: CominsTableRuntimeColumn<TData>;
      startIndex: number;
      style?: React.CSSProperties;
      value: React.ReactNode;
    }> = [];
    let columnIndex = 0;

    while (columnIndex < visibleColumns.length) {
      const column = visibleColumns[columnIndex]!;
      const configuredColumn = Object.hasOwn(summary.columns, column.id) ? summary.columns[column.id] : undefined;
      const config =
        typeof configuredColumn === "object" && configuredColumn !== null ? configuredColumn : undefined;
      const requestedColSpan = config?.colSpan;
      const normalizedColSpan =
        typeof requestedColSpan === "number" && Number.isFinite(requestedColSpan)
          ? Math.max(1, Math.floor(requestedColSpan))
          : 1;
      const colSpan = Math.min(normalizedColSpan, visibleColumns.length - columnIndex);

      const values = summaryValues.values;
      const value = Object.hasOwn(values, column.id) ? values[column.id] : undefined;
      cells.push({
        className: config?.className,
        colSpan,
        column,
        startIndex: columnIndex,
        style: config?.style,
        value: summaryValues.renderedColumnIds.has(column.id)
          ? value
          : value ?? (cells.length === 0 ? summary.label : null),
      });
      columnIndex += colSpan;
    }

    return cells;
  }, [summary, treeSummaryRows, filteredSummaryRows, visibleColumns]);
  const groupingAggregations = rowGrouping?.aggregations;
  const groupingGetGroupId = rowGrouping?.getGroupId;
  const groupingGetGroupLabel = rowGrouping?.getGroupLabel;
  const groupingLabelRender = rowGrouping?.label?.render;
  const groupingGetRowGroupId = rowGrouping?.getRowGroupId;
  const groupingGroups = rowGrouping?.groups;
  const normalizedGrouping = useMemo(
    () => groupingRequested && groupingGetGroupId && groupingGetRowGroupId && groupingGroups
      ? normalizeCominsRowGrouping({
          columns: state.columns,
          config: {
            aggregations: groupingAggregations,
            getGroupId: groupingGetGroupId,
            getGroupLabel: groupingGetGroupLabel,
            label: { render: groupingLabelRender },
            getRowGroupId: groupingGetRowGroupId,
            groups: groupingGroups,
          },
        })
      : null,
    [
      groupingAggregations,
      groupingGetGroupId,
      groupingGetGroupLabel,
      groupingLabelRender,
      groupingGetRowGroupId,
      groupingGroups,
      groupingRequested,
      state.columns,
    ],
  );
  const groupModel = useMemo(
    () => normalizedGrouping && groupingGetRowGroupId
      ? createCominsGroupModel({
          ...normalizedGrouping,
          getRowGroupId: groupingGetRowGroupId,
          rows: filteredDataIndexes.flatMap((dataIndex) => {
            const data = state.rows[dataIndex];
            const id = state.rowIds[dataIndex];

            return data === undefined || id === undefined
              ? []
              : [{ data, dataIndex, id }];
          }),
        })
      : null,
    [filteredDataIndexes, groupingGetRowGroupId, normalizedGrouping, state.rowIds, state.rows],
  );
  const orderedGroupModel = useMemo(
    () => groupModel
      ? orderCominsGroupModel({
          columns: state.columns,
          model: groupModel,
          rows: state.rows,
          sortModel: state.sortModel,
        })
      : null,
    [groupModel, state.columns, state.rows, state.sortModel],
  );
  const normalizedExpandedGroupIds = useMemo(() => {
    const seen = new Set<CominsRowId>();
    const suppliedGroupIds = Array.isArray(rowGrouping?.expandedGroupIds)
      ? rowGrouping.expandedGroupIds
      : [];

    return suppliedGroupIds.filter((groupId) => {
      if (!orderedGroupModel?.groupsById.has(groupId) || seen.has(groupId)) {
        return false;
      }

      seen.add(groupId);
      return true;
    });
  }, [orderedGroupModel, rowGrouping?.expandedGroupIds]);
  const expandedGroupIdSet = useMemo(
    () => new Set(normalizedExpandedGroupIds),
    [normalizedExpandedGroupIds],
  );
  const toggleRowGroup = (groupId: CominsRowId) => {
    const onChangeExpandedGroupIds = rowGrouping?.onChangeExpandedGroupIds;

    if (typeof onChangeExpandedGroupIds !== "function" || !orderedGroupModel?.groupsById.has(groupId)) {
      return;
    }

    onChangeExpandedGroupIds(
      expandedGroupIdSet.has(groupId)
        ? normalizedExpandedGroupIds.filter((current) => current !== groupId)
        : [...normalizedExpandedGroupIds, groupId],
    );
  };
  const groupingProjection = useMemo(
    () => orderedGroupModel
      ? projectCominsGroups({
          expandedGroupIds: normalizedExpandedGroupIds,
          model: orderedGroupModel,
          rowIds: state.rowIds,
        })
      : null,
    [normalizedExpandedGroupIds, orderedGroupModel, state.rowIds],
  );
  const groupingActive = groupingProjection !== null;
  const transferEndpoint: CominsTableTransferEndpoint<TData, TGroup> | null =
    normalizedTableTransfer
      ? groupingActive && rowGrouping
        ? {
            data: state.rows,
            getGroupId: rowGrouping.getGroupId,
            getRowGroupId: rowGrouping.getRowGroupId,
            getRowId: state.getRowId,
            groups: rowGrouping.groups,
            setRowGroupId: rowGrouping.setRowGroupId,
            tableId: normalizedTableTransfer.tableId,
          }
        : {
            data: state.rows,
            getRowId: state.getRowId,
            tableId: normalizedTableTransfer.tableId,
          }
      : null;

  useCominsLayoutEffect(() => {
    if (!groupingProjection || !orderedGroupModel) {
      previousGroupedRowIdsRef.current = null;
      pendingGroupDisclosureFocusRef.current = null;
      return;
    }

    const pendingGroupId = pendingGroupDisclosureFocusRef.current;

    if (pendingGroupId !== null) {
      const disclosure = groupDisclosureElementsRef.current.get(pendingGroupId);

      if (disclosure) {
        pendingGroupDisclosureFocusRef.current = null;
        focusedLeafRowIdRef.current = null;
        focusCominsElement(disclosure);
      }
    }

    // 행의 위치는 data가 바뀌면 달라지므로 ID로 비교한다.
    const nextRowIds = new Set(groupingProjection.visibleLeafRowIds);
    const previousRowIds = previousGroupedRowIdsRef.current;
    const focusedRowId = focusedLeafRowIdRef.current;

    previousGroupedRowIdsRef.current = nextRowIds;

    if (
      focusedRowId === null ||
      !previousRowIds?.has(focusedRowId) ||
      nextRowIds.has(focusedRowId)
    ) {
      return;
    }

    const activeElement = document.activeElement;
    const focusWasInTable = activeElement
      ? containerRef.current?.contains(activeElement) || activeElement === document.body
      : false;

    if (!focusWasInTable) {
      return;
    }

    // ID가 NaN인 행도 찾는다.
    const focusedDataIndex = state.rowIds.findIndex((rowId) => rowId === focusedRowId || Object.is(rowId, focusedRowId));
    const leafGroup = [...orderedGroupModel.groupsById.values()].find((group) =>
      group.leafSourceIndexes.includes(focusedDataIndex),
    );
    const fallbackGroupId = leafGroup?.groupId;

    if (fallbackGroupId !== undefined) {
      focusCominsElement(groupDisclosureElementsRef.current.get(fallbackGroupId));
    }
  }, [groupingProjection, orderedGroupModel]);
  /** 상세 안에 중첩된 표의 행은 이 표의 행으로 보지 않는다. */
  const getLeafRowId = (element: Element | null) => {
    const row = element?.closest<HTMLElement>("[data-comins-row-data-index]");
    if (!row || row.closest("[data-comins-table-instance-id]") !== tableRootRef.current) return null;
    return state.rowIds[Number(row.dataset.cominsRowDataIndex)] ?? null;
  };
  useCominsLayoutEffect(() => {
    if (focusedLeafRowIdRef.current === null) return;

    // 가상화한 표는 행의 DOM을 다시 쓰므로, focus 이벤트 없이 포커스가 다른 행으로 넘어갈 수 있다.
    focusedLeafRowIdRef.current = getLeafRowId(document.activeElement) ?? focusedLeafRowIdRef.current;
  });
  const sortedRowIndexes = useMemo(
    () => (treeContext || groupingActive ? null : getCominsSortedRowIndexes(state, filteredDataIndexes)),
    // Layout and selection changes do not change row order.
    [filteredDataIndexes, groupingActive, state.columns, state.rows, state.sortModel, treeContext],
  );
  const projectedDataIndexes = useMemo(
    () => groupingProjection
      ? groupingProjection.entries.flatMap((entry) => entry.kind === "data" ? [entry.dataIndex] : [])
      : sortedRowIndexes ?? filteredDataIndexes,
    [filteredDataIndexes, groupingProjection, sortedRowIndexes],
  );
  const selectionRowIds = useMemo(() => projectedDataIndexes.map(index => state.rowIds[index]!), [projectedDataIndexes, state.rowIds]);
  const rangeMembership = useMemo(() => cellSelection && state.selection.range
    ? getCellRangeMembership(visibleColumns, state.selection.range, selectionRowIds)
    : null, [cellSelection, state.selection.range, visibleColumns, selectionRowIds]);
  // Tree와 인라인 data는 행이 그대로여도 렌더마다 새 배열을 준다. Tree는 접힌 행까지 비교해 접기와 펼치기를 변경으로 보지 않는다.
  const revisionRows = treeContext?.items ?? state.rows;
  const rowsRevision = useMemo(
    () => hasSameCominsRows(rowsRevisionRef.current.rows, revisionRows, Boolean(treeContext)) ? rowsRevisionRef.current.revision : {},
    [revisionRows],
  );
  useCominsLayoutEffect(() => {
    rowsRevisionRef.current = { revision: rowsRevision, rows: revisionRows };
  }, [rowsRevision, revisionRows]);
  const visibleRowCount = projectedDataIndexes.length;
  const visibleSlotCount = viewportContext?.data.rowCount ?? groupingProjection?.entries.length ?? visibleRowCount;
  const { pageSize, maxPageIndex, effectivePageIndex, pageStartIndex } = getCorePageProjection(visibleRowCount, state.pagination);
  useEffect(() => {
    // cellSelection을 끄면 아래 effect가 셀 선택을 모두 지우고 한 번만 알린다.
    if (!cellSelection || (!groupingProjection && !filteringRequested)) {
      return;
    }

    const current = stateRef.current;
    if (!current.selection.cell && !current.selection.range && !current.selection.cells?.length && !current.selection.rowIds.length) return;
    // 아직 그리지 않은 행이나 열이 있으면 이 렌더의 투영으로 판단할 수 없다. 그것을 그린 뒤 다시 실행된다.
    // 그룹 표의 첫 렌더(rowsPending)는 새 입력을 이미 투영했다.
    if (current.rows !== state.rows || (!rowsPending && (current.rowIds !== state.rowIds || current.columns !== state.columns))) return;
    const visibleRowIds = new Set(groupingProjection?.visibleLeafRowIds ?? selectionRowIds);
    const cellHidden = current.selection.cell !== null && !visibleRowIds.has(current.selection.cell.rowId);
    const selectedCells = current.selection.cells;
    const visibleSelectedCells = selectedCells?.filter((cell) => visibleRowIds.has(cell.rowId));
    const cellsHidden =
      selectedCells !== undefined && visibleSelectedCells !== undefined && selectedCells.length !== visibleSelectedCells.length;
    const rangeHidden = current.selection.range !== null && (
      !visibleRowIds.has(current.selection.range.anchor.rowId) ||
      !visibleRowIds.has(current.selection.range.focus.rowId)
    );

    if (!cellHidden && !cellsHidden && !rangeHidden) {
      return;
    }

    if (cellHidden) {
      lastCellAnchorRef.current = visibleSelectedCells?.at(-1) ?? null;
    }
    rangeDragAnchorRef.current = null;
    commitState({
      ...current,
      selection: {
        ...current.selection,
        cell: cellHidden ? (visibleSelectedCells?.at(-1) ?? null) : current.selection.cell,
        cells: cellsHidden ? visibleSelectedCells : current.selection.cells,
        range: rangeHidden || cellHidden ? null : current.selection.range,
      },
    });
  }, [filteringRequested, groupingProjection, selectionRowIds]);
  useEffect(() => {
    if (cellSelection) return;

    lastCellAnchorRef.current = null;
    const { cell, cells, range } = stateRef.current.selection;
    if (cell || cells?.length || range) {
      commitState(current => ({ ...current, selection: { ...current.selection, cell: null, cells: [], range: null } }));
    }
  }, [cellSelection]);
  const effectiveExpandedRowIdSet = useMemo(() => {
    if (!rowDetailEnabled) {
      return new Set<CominsRowId>();
    }

    const next = new Set<CominsRowId>();
    const startIndex = virtualized || groupingActive ? 0 : pageStartIndex;
    const endIndex = virtualized
      ? projectedDataIndexes.length
      : groupingActive
        ? projectedDataIndexes.length
      : Math.min(projectedDataIndexes.length, pageStartIndex + pageSize);

    for (let visibleIndex = startIndex; visibleIndex < endIndex; visibleIndex += 1) {
      const dataIndex = projectedDataIndexes[visibleIndex];

      if (dataIndex === undefined) {
        continue;
      }

      const row = state.rows[dataIndex];
      const rowId = state.rowIds[dataIndex];

      if (
        row === undefined ||
        rowId === undefined ||
        !expandedRowIdSet.has(rowId)
      ) {
        continue;
      }

      const entry = { dataIndex, row, rowId, visibleIndex };
      const params = { row: createEventRow(entry) };

      if (isRowExpandable?.(params) !== false) {
        next.add(rowId);
      }
    }

    return next;
  }, [
    expandedRowIdSet,
    groupingActive,
    isRowExpandable,
    pageSize,
    pageStartIndex,
    projectedDataIndexes,
    rowDetailEnabled,
    state.rowIds,
    state.rows,
    virtualized,
  ]);
  const rowLayoutKey = `${detailContentWidth}:${visibleColumns.map((column, index) => `${column.id}:${columnWidths[index]}`).join("|")}:${JSON.stringify(theme ?? {})}:${rowHeight}`;
  const rowContentRevision = useMemo(() => ({}), [columns, rowProps?.style, className, style, theme, rowFontRevision]);
  const autoRowHeightEnabled = Boolean(getRowHeight);
  useCominsLayoutEffect(() => {
    const measurements = rowMeasurementsRef.current;
    if (!autoRowHeightEnabled) {
      measurements.clear();
      return;
    }
    reconcileCominsRowMeasurements(measurements, state.rowIds, state.rows, {
      layoutKey: rowLayoutKey,
      contentRevision: rowContentRevision,
    });
  }, [autoRowHeightEnabled, rowContentRevision, rowLayoutKey, state.rowIds, state.rows]);
  const viewportIndexById = useMemo(() => viewportContext ? new Map(effectiveData.map((row, index) => [getRowId!(row, index), viewportContext.indices[index]!] as const)) : null, [effectiveData, getRowId, viewportContext?.indices]);
  const canUseFixedTreeSlots = virtualized && Boolean(treeContext) && !getRowHeight;
  const fixedTreeRows = useMemo(
    () => canUseFixedTreeSlots && Number.isFinite(rowHeight) && rowHeight >= 1 &&
      state.rows.findIndex(row => row === undefined) === -1 &&
      state.rowIds.findIndex(rowId => rowId === undefined) === -1,
    [canUseFixedTreeSlots, rowHeight, state.rows, state.rowIds],
  );
  const fixedVirtualRows = virtualized && !viewportContext && (!treeContext || fixedTreeRows) &&
    !groupingProjection && !getRowHeight && !rowDetailEnabled;
  const fullProjectionSlots = useMemo<Array<CominsVirtualSlot<TData>>>(() => {
    if (fixedVirtualRows) return [];
    const slots: Array<CominsVirtualSlot<TData>> = [];
    const safeRowHeight = Math.max(1, rowHeight);
    const appendDataSlot = (dataIndex: number, rowId: CominsRowId | undefined, visibleLeafIndex: number) => {
      if (rowId === undefined) return;
      const absoluteIndex = viewportIndexById?.get(rowId);
      if (viewportIndexById && absoluteIndex === undefined) return;
      const visibleIndex = absoluteIndex ?? visibleLeafIndex;
      const row = state.rows[dataIndex];
      if (row === undefined) return;

      let detail: CominsDataVirtualSlot<TData>["detail"] | null = null;
      const resolvedHeight = resolveCominsRowHeight({
        value: getRowHeight?.({ row: createEventRow({ dataIndex, row, rowId, visibleIndex, absoluteIndex }) }),
        rowHeight, estimate: estimatedRowHeight, measurement: rowMeasurementsRef.current.get(rowId), row, layoutKey: rowLayoutKey, contentRevision: rowContentRevision,
      });

      if (effectiveExpandedRowIdSet.has(rowId)) {
        const params = { row: createEventRow({ dataIndex, row, rowId, visibleIndex }) };
        const normalized = normalizeCominsDetailHeight(getRowDetailHeight?.(params));

        detail =
          normalized.mode === "auto"
            ? {
                ...resolveCominsMeasuredDetailHeight(
                  detailMeasurementsRef.current,
                  rowId,
                  detailContentWidth,
                  normalizeCominsDetailEstimate(estimatedRowDetailHeight, rowHeight),
                ),
                mode: "auto",
              }
            : { estimated: false, height: normalized.height, mode: "fixed" };
      }

      const slot = createCominsDataVirtualSlot({
        dataIndex,
        detail,
        row,
        rowHeight: resolvedHeight.height,
        autoHeight: resolvedHeight.auto,
        rowId,
        visibleIndex,
      });
      slot.absoluteIndex = absoluteIndex;
      slots.push(slot);
    };

    if (groupingProjection && !viewportIndexById) {
      for (const entry of groupingProjection.entries) {
        if (entry.kind === "group") {
          slots.push({ groupId: entry.groupId, height: safeRowHeight, key: entry.key, kind: "group" });
        } else {
          appendDataSlot(entry.dataIndex, entry.rowId, entry.visibleLeafIndex);
        }
      }
    } else {
      projectedDataIndexes.forEach((dataIndex, visibleLeafIndex) => {
        appendDataSlot(dataIndex, state.rowIds[dataIndex], visibleLeafIndex);
      });
    }
    return slots;
  }, [
    detailContentWidth,
    rowLayoutKey,
    rowContentRevision,
    viewportIndexById,
    getRowHeight,
    estimatedRowHeight,
    virtualized ? 0 : detailLayoutVersion,
    effectiveExpandedRowIdSet,
    estimatedRowDetailHeight,
    getRowDetailHeight,
    fixedVirtualRows,
    groupingProjection,
    projectedDataIndexes,
    state.rowIds,
    state.rows,
    rowHeight,
  ]);
  const mixedProjection = useMemo<CominsMixedVirtualProjection<TData> | null>(() => {
    if (viewportContext || !virtualized || (effectiveExpandedRowIdSet.size === 0 && !fullProjectionSlots.some(slot => slot.kind === "data" && (slot.autoHeight || slot.rowHeight !== rowHeight)))) {
      return null;
    }

    const safeRowHeight = Math.max(1, rowHeight);
    const slots = fullProjectionSlots;
    const heightIndex = CominsHeightIndex.from(
      slots.map((slot) => getCominsSlotHeight(slot, safeRowHeight)),
    );
    const slotIndexByRowId = new Map<CominsRowId, number>();

    for (let slotIndex = 0; slotIndex < slots.length; slotIndex += 1) {
      const slot = slots[slotIndex];
      const rowId = slot?.kind === "data" ? slot.rowId : undefined;

      if (rowId !== undefined && !slotIndexByRowId.has(rowId)) {
        slotIndexByRowId.set(rowId, slotIndex);
      }
    }

    return {
      heightIndex,
      keys: slots.map((slot) => slot.key),
      slotIndexByRowId,
      slots,
    };
  }, [
    effectiveExpandedRowIdSet,
    fullProjectionSlots,
    rowHeight,
    virtualized,
    viewportContext !== undefined,
  ]);
  useCominsLayoutEffect(() => {
    if (!treeContext) return;
    treeContext.drag.navigateRef.current = (rowId) => {
      const viewport = containerRef.current;
      const index = fixedVirtualRows
        ? state.rowIds.indexOf(rowId)
        : fullProjectionSlots.findIndex(slot => slot.kind === "data" && slot.rowId === rowId);
      if (!viewport || index < 0) return;
      if (!virtualized) {
        scrollCominsRowIntoView(viewport, index);
        return;
      }
      const fixedRowCount = fixedVirtualRows ? state.rowIds.length : fullProjectionSlots.length;
      const total = mixedProjection?.heightIndex.getTotalHeight() ?? fixedRowCount * rowHeight;
      const top = mixedProjection?.heightIndex.getPrefixHeight(index) ?? index * rowHeight;
      const height = fixedVirtualRows ? rowHeight : getCominsSlotHeight(fullProjectionSlots[index]!, rowHeight);
      const scale = getCominsScrollScale(total, viewport.clientHeight).scrollScale;
      const logicalTop = viewport.scrollTop * scale;
      const target = top < logicalTop ? top : top + height > logicalTop + viewport.clientHeight ? top + height - viewport.clientHeight : logicalTop;
      if (target !== logicalTop) setCominsScrollTop(viewport, getCominsPhysicalScrollTop(target, total, viewport.clientHeight));
    };
    return () => { treeContext.drag.navigateRef.current = null; };
  }, [treeContext, fixedVirtualRows, fullProjectionSlots, mixedProjection, rowHeight, state.rowIds, virtualized]);
  const viewportConfigurationKey = viewportContext ? `${typeof viewportContext.data.revision}:${viewportContext.data.revision}:${viewportContext.data.rowCount}:${viewportContext.data.blockSize}:${rowLayoutKey}:${estimatedRowHeight}:${viewportContext.config.heightCacheSize}` : "";
  const viewportIndexKey = useMemo(() => ({}), [viewportConfigurationKey, rowContentRevision]);
  const viewportHeightIndex = useMemo(() => {
    if (!viewportContext) return null;
    const previous = committedViewportIndexRef.current;
    const index = previous?.key === viewportIndexKey ? previous.index.clone() : new CominsViewportHeightIndex(viewportContext.data.rowCount, normalizeCominsRowHeight(estimatedRowHeight, rowHeight), viewportContext.data.blockSize, normalizeCominsViewportInteger(viewportContext.config.heightCacheSize, 64));
    for (const slot of fullProjectionSlots) if (slot.kind === "data" && slot.absoluteIndex !== undefined) index.updateHeight(slot.absoluteIndex, slot.rowHeight ?? rowHeight);
    index.retain(viewportContext.data.retainRange);
    return index;
  }, [viewportIndexKey, fullProjectionSlots, viewportContext?.data.retainRange]);
  const viewportHeight = containerHeight || rowHeight * 12;
  const previousViewportIndex = committedViewportIndexRef.current?.index;
  let viewportAnchor = viewportMeasurementAnchorRef.current;
  if (!viewportAnchor && viewportHeightIndex && previousViewportIndex && previousViewportIndex !== viewportHeightIndex) {
    const physical = containerRef.current?.scrollTop ?? scrollTop;
    const logical = logicalAnchorTransaction && Math.abs(physical - logicalAnchorTransaction.actualPhysical) <= .5 ? logicalAnchorTransaction.targetLogical : physical * getCominsScrollScale(previousViewportIndex.getTotalHeight(), viewportHeight).scrollScale;
    const index = previousViewportIndex.findIndexAtOffset(logical);
    viewportAnchor = { index, offset: logical - previousViewportIndex.getPrefixHeight(index), previousPhysicalScrollTop: physical };
  }
  const viewportAnchorLogical = viewportAnchor && viewportHeightIndex ? viewportHeightIndex.getPrefixHeight(viewportAnchor.index) + Math.min(viewportAnchor.offset, viewportHeightIndex.getHeight(viewportAnchor.index)) : undefined;
  useCominsLayoutEffect(() => {
    if (!viewportHeightIndex) return;
    committedViewportIndexRef.current = { key: viewportIndexKey, index: viewportHeightIndex };
    viewportMeasurementAnchorRef.current = null;
    const element = containerRef.current;
    if (element && viewportAnchorLogical !== undefined) {
      // 측정 앵커 이후의 새 스크롤은 이벤트 전달 전이라도 이전 높이 보정보다 우선한다.
      // 콘텐츠 축소로 발생한 브라우저의 하단 clamp는 정상 앵커 보정을 유지한다.
      const currentPhysical = element.scrollTop;
      const previousPhysical = Math.min(
        Math.max(0, element.scrollHeight - element.clientHeight),
        Math.max(0, viewportAnchor!.previousPhysicalScrollTop),
      );
      if (Math.abs(currentPhysical - previousPhysical) > 0.5) {
        const latestTransaction = logicalAnchorTransactionRef.current;
        const nextTransaction = latestTransaction &&
          Math.abs(latestTransaction.actualPhysical - currentPhysical) <= 0.5
          ? latestTransaction
          : null;
        logicalAnchorTransactionRef.current = nextTransaction;
        setLogicalAnchorTransaction(nextTransaction);
        requestScrollTop(currentPhysical);
        return;
      }
      const targetLogical = Math.min(Math.max(0, viewportAnchorLogical), Math.max(0, viewportHeightIndex.getTotalHeight() - viewportHeight));
      const requestedPhysical = getCominsPhysicalScrollTop(targetLogical, viewportHeightIndex.getTotalHeight(), viewportHeight);
      if (targetLogical === 0 && requestedPhysical === 0 && element.scrollTop === 0 &&
          logicalAnchorTransactionRef.current === null && requestedScrollTopRef.current === 0 && scrollTop === 0) {
        return;
      }
      setCominsScrollTop(element, requestedPhysical);
      const transaction = { actualPhysical: element.scrollTop, requestedPhysical, targetLogical, revision: ++anchorRevisionRef.current };
      logicalAnchorTransactionRef.current = transaction;
      setLogicalAnchorTransaction(transaction);
      requestScrollTop(element.scrollTop);
    }
  }, [viewportHeightIndex, viewportAnchorLogical, viewportAnchor?.previousPhysicalScrollTop, viewportHeight, detailLayoutVersion]);
  const autoRowSlots = useMemo(() => {
    const slots = new Map<CominsRowId, CominsDataVirtualSlot<TData>>();
    if (getRowHeight) {
      for (const slot of fullProjectionSlots) {
        if (slot.kind === "data" && slot.autoHeight) slots.set(slot.rowId, slot);
      }
    }
    return slots;
  }, [fullProjectionSlots, getRowHeight]);
  const detailObserverSnapshotCandidate = useMemo<
    CominsCommittedDetailObserverSnapshot<TData>
  >(
    () => ({
      rowLayoutKey,
      rowContentRevision,
      rowSlots: autoRowSlots,
      contentWidth: detailContentWidth,
      projection: mixedProjection,
      viewportRetainRange: viewportContext?.data.retainRange ?? null,
      viewportHeight:
        containerHeight || Math.max(1, rowHeight) * 12,
    }),
    [containerHeight, detailContentWidth, mixedProjection, rowHeight, rowLayoutKey, rowContentRevision, autoRowSlots, viewportContext?.data.retainRange],
  );

  useCominsLayoutEffect(() => {
    committedDetailObserverSnapshotRef.current =
      detailObserverSnapshotCandidate;
    committedDetailRegistrationRef.current = detailRegistrationToken;
    applyDetailMeasurementUpdatesRef.current = applyDetailMeasurementUpdates;

    if (detailElementsRef.current.size === 0) {
      disconnectDetailObserverIfIdle(detailObserverRef, detailElementsRef);
      return;
    }

    if (hasCominsResizeObserver()) {
      const currentObserver = detailObserverRef.current;
      const observer = currentObserver ?? CominsLifetime.createDetailObserver({ detailObserverRef, detailElementsRef, applyDetailMeasurementUpdatesRef });

      if (currentObserver) {
        for (const observed of detailElementsRef.current.values()) {
          observer?.observe(observed.element);
        }
      }
      return;
    }

    const updates: Array<{
      height: number;
      rowId: CominsRowId;
      width: number;
      kind?: "row";
    }> = [];

    for (const observed of detailElementsRef.current.values()) {
      if (fallbackMeasuredDetailElementsRef.current.has(observed.element)) {
        continue;
      }

      fallbackMeasuredDetailElementsRef.current.add(observed.element);
      const rect = measureCominsElement(observed.element);

      if (Number.isFinite(rect.height) && rect.height > 0) {
        updates.push({
          height: rect.height,
          rowId: observed.rowId,
          width: Math.round(rect.width),
          kind: observed.kind,
        });
      }
    }

    applyDetailMeasurementUpdates(updates);
  });
  const rowWindow = useMemo<CominsVirtualWindow<TData>>(() => {
    if (viewportHeightIndex) {
      const transaction = logicalAnchorTransaction && Math.abs(scrollTop - logicalAnchorTransaction.actualPhysical) <= .5 ? logicalAnchorTransaction : null;
      const logical = viewportAnchorLogical ?? transaction?.targetLogical;
      const range = getCominsMixedVirtualRange({ heightIndex: viewportHeightIndex, overscan: virtualBufferSize, physicalScrollTop: logical === undefined ? scrollTop : getCominsPhysicalScrollTop(logical, viewportHeightIndex.getTotalHeight(), viewportHeight), viewportHeight });
      const slots: CominsVirtualSlot<TData>[] = projectCoreViewportWindow(fullProjectionSlots.filter((slot): slot is CominsDataVirtualSlot<TData> => slot.kind === "data"), range, viewportHeightIndex.rowCount)
        .map(slot => slot.kind === "placeholder" ? { ...slot, height: viewportHeightIndex.getHeight(slot.absoluteIndex) } : slot);
      return { mixed: true, renderOffset: logical === undefined ? range.renderOffset : scrollTop - (logical - range.logicalStartOffset), scrollHeight: range.physicalScrollHeight, slots };
    }
    if (virtualized) {
      const safeRowHeight = Math.max(1, rowHeight);
      const viewportHeight = containerHeight || rowHeight * 12;

      if (mixedProjection) {
        const activeAnchorTransaction =
          logicalAnchorTransaction &&
          Math.abs(
            scrollTop - logicalAnchorTransaction.actualPhysical,
          ) <= 0.5
            ? logicalAnchorTransaction
            : null;
        const range = getCominsMixedVirtualRange({
          heightIndex: mixedProjection.heightIndex,
          overscan: virtualBufferSize,
          physicalScrollTop:
            activeAnchorTransaction?.requestedPhysical ?? scrollTop,
          viewportHeight,
        });

        return {
          mixed: true,
          renderOffset: activeAnchorTransaction
            ? activeAnchorTransaction.actualPhysical -
              (activeAnchorTransaction.targetLogical -
                range.logicalStartOffset)
            : range.renderOffset,
          scrollHeight: range.physicalScrollHeight,
          slots: mixedProjection.slots.slice(range.startIndex, range.endIndex),
        };
      }

      const totalHeight = visibleSlotCount * safeRowHeight;
      const maxPhysicalTotalHeight = 1_500_000;
      const physicalTotalHeight = Math.min(totalHeight, maxPhysicalTotalHeight);
      const logicalScrollableHeight = Math.max(0, totalHeight - viewportHeight);
      const physicalScrollableHeight = Math.max(0, physicalTotalHeight - viewportHeight);
      const scrollScale =
        logicalScrollableHeight > 0 && physicalScrollableHeight > 0
          ? logicalScrollableHeight / physicalScrollableHeight
          : 1;
      const logicalScrollTop = Math.min(logicalScrollableHeight, Math.max(0, scrollTop) * scrollScale);
      const startIndex = Math.max(0, Math.floor(logicalScrollTop / safeRowHeight) - virtualBufferSize);
      const endIndex = Math.min(
        visibleSlotCount,
        Math.ceil((logicalScrollTop + Math.max(0, viewportHeight)) / safeRowHeight) + virtualBufferSize,
      );
      const logicalTopSpacerHeight = startIndex * safeRowHeight;
      // Rows retain their full pixel height even when the scrollbar is compressed.
      const renderOffset = scrollTop - (logicalScrollTop - logicalTopSpacerHeight);

      return {
        mixed: false,
        renderOffset,
        scrollHeight: physicalTotalHeight,
        slots: fixedVirtualRows
          ? projectedDataIndexes.slice(startIndex, endIndex).flatMap((dataIndex, offset) => {
              const row = state.rows[dataIndex];
              const rowId = state.rowIds[dataIndex];
              if (row === undefined || rowId === undefined) return [];
              return [createCominsDataVirtualSlot({
                dataIndex, detail: null, row, rowId, rowHeight: safeRowHeight, visibleIndex: startIndex + offset,
              })];
            })
          : fullProjectionSlots.slice(startIndex, endIndex),
      };
    }

    return {
      mixed: false,
      renderOffset: 0,
      scrollHeight: 0,
      slots: groupingActive
        ? fullProjectionSlots
        : fullProjectionSlots.slice(pageStartIndex, pageStartIndex + pageSize),
    };
  }, [
    containerHeight,
    detailLayoutVersion,
    fixedVirtualRows,
    fullProjectionSlots,
    groupingActive,
    logicalAnchorTransaction,
    mixedProjection,
    pageStartIndex,
    projectedDataIndexes,
    state.rowIds,
    state.rows,
    rowHeight,
    scrollTop,
    pageSize,
    virtualBufferSize,
    virtualized,
    visibleSlotCount,
    viewportHeightIndex,
    viewportHeight,
    viewportAnchorLogical,
  ]);
  const viewportRenderedRange = { startIndex: rowWindow.slots[0]?.kind === "placeholder" ? rowWindow.slots[0].absoluteIndex : rowWindow.slots[0]?.kind === "data" ? rowWindow.slots[0].absoluteIndex ?? 0 : 0, endIndex: 0 };
  const lastViewportSlot = rowWindow.slots.at(-1);
  viewportRenderedRange.endIndex = lastViewportSlot && lastViewportSlot.kind !== "group" && lastViewportSlot.absoluteIndex !== undefined ? lastViewportSlot.absoluteIndex + 1 : 0;
  const retryViewport = CominsLifetime.useCominsViewportRequests({ data: viewportContext?.data, range: viewportRenderedRange, maxConcurrentRequests: viewportContext?.config.maxConcurrentRequests, onRequest: viewportContext?.onRequest, onChangeData: viewportContext?.onChangeData });
  const currentVirtualProjection = useMemo<CominsVirtualProjection | null>(
    () =>
      !virtualized || viewportContext
        ? null
        : mixedProjection
          ? {
              heightIndex: mixedProjection.heightIndex,
              keys: mixedProjection.keys,
              mixed: true,
            }
          : {
              keys: fixedVirtualRows ? null : fullProjectionSlots.map(slot => slot.key),
              fixedIds: fixedVirtualRows ? selectionRowIds : undefined,
              mixed: false,
              rowHeight: Math.max(1, rowHeight),
              visibleRowCount: visibleSlotCount,
            },
    [
      mixedProjection,
      fixedVirtualRows,
      fullProjectionSlots,
      selectionRowIds,
      rowHeight,
      virtualized,
      visibleSlotCount,
    ],
  );
  const previousVirtualProjection = previousVirtualProjectionRef.current;
  const pendingDetailAnchor = pendingDetailAnchorRef.current;
  const pendingVirtualAnchor =
    !pendingDetailAnchor &&
    currentVirtualProjection &&
    previousVirtualProjection &&
    currentVirtualProjection !== previousVirtualProjection &&
    containerRef.current
      ? captureCominsVirtualAnchor({
          logicalScrollTop:
            logicalAnchorTransaction &&
            Math.abs(
              containerRef.current.scrollTop -
                logicalAnchorTransaction.actualPhysical,
            ) <= 0.5
              ? logicalAnchorTransaction.targetLogical
              : undefined,
          physicalScrollTop: containerRef.current.scrollTop,
          projection: previousVirtualProjection,
          viewportHeight:
            containerRef.current.clientHeight || containerHeight || rowHeight * 12,
        })
      : undefined;
  const pendingAnchorTransaction =
    pendingDetailAnchor?.status === "pending"
      ? pendingDetailAnchor
      : pendingVirtualAnchor;
  useCominsLayoutEffect(() => {
    if (viewportContext) return;
    if (!currentVirtualProjection) {
      previousVirtualProjectionRef.current = null;
      pendingDetailAnchorRef.current = null;
      // The ref tracks the last queued transaction, including updates React has not rendered.
      if (logicalAnchorTransactionRef.current !== null) {
        logicalAnchorTransactionRef.current = null;
        setLogicalAnchorTransaction(null);
      }
      return;
    }

    previousVirtualProjectionRef.current = currentVirtualProjection;

    if (pendingDetailAnchor?.status === "cancelled") {
      const currentPendingDetailAnchor = pendingDetailAnchorRef.current;

      if (
        currentPendingDetailAnchor?.revision ===
          pendingDetailAnchor.revision &&
        currentPendingDetailAnchor.status === "cancelled"
      ) {
        pendingDetailAnchorRef.current = null;
      }
      return;
    }

    const viewport = containerRef.current;

    // A local reorder should keep the drop position on screen, not follow a moved anchor Row.
    const treeMoveScrollTop = treeContext?.drag.pendingScrollTop.current ?? null;
    const rowMoveScrollTop = pendingRowMoveScrollTopRef.current ?? treeMoveScrollTop;
    if (viewport && rowMoveScrollTop !== null) {
      // Tree controlled data reaches the inner Table on the following state reconciliation.
      if (treeMoveScrollTop !== null && state.rows !== effectiveData) return;
      setCominsScrollTop(viewport, rowMoveScrollTop);
      pendingRowMoveScrollTopRef.current = null;
      if (treeContext) treeContext.drag.pendingScrollTop.current = null;
      pendingDetailAnchorRef.current = null;
      logicalAnchorTransactionRef.current = null;
      setLogicalAnchorTransaction(null);
      requestScrollTop(viewport.scrollTop);
      return;
    }

    if (!viewport || !pendingAnchorTransaction) {
      return;
    }

    // 측정 이후 새 스크롤이 들어오면 scroll 이벤트 전달 전이라도 이전 앵커를 폐기한다.
    // 콘텐츠 축소로 브라우저가 범위 안으로 clamp한 위치는 새 스크롤로 취급하지 않는다.
    const currentPhysicalScrollTop = viewport.scrollTop;
    const clampedPreviousPhysicalScrollTop = Math.min(
      Math.max(0, viewport.scrollHeight - viewport.clientHeight),
      Math.max(0, pendingAnchorTransaction.previousPhysicalScrollTop),
    );
    if (Math.abs(currentPhysicalScrollTop - clampedPreviousPhysicalScrollTop) > 0.5) {
      if (pendingDetailAnchorRef.current?.revision === pendingDetailAnchor?.revision) {
        pendingDetailAnchorRef.current = null;
      }
      const latestLogicalTransaction = logicalAnchorTransactionRef.current;
      const nextLogicalTransaction = latestLogicalTransaction &&
        Math.abs(latestLogicalTransaction.actualPhysical - currentPhysicalScrollTop) <= 0.5
        ? latestLogicalTransaction
        : null;
      logicalAnchorTransactionRef.current = nextLogicalTransaction;
      setLogicalAnchorTransaction(nextLogicalTransaction);
      requestScrollTop(currentPhysicalScrollTop);
      return;
    }

    const target = resolveVirtualAnchorTarget(pendingAnchorTransaction, currentVirtualProjection);
    const anchorLogicalScrollTop = target
      ? (currentVirtualProjection.mixed
          ? currentVirtualProjection.heightIndex.getPrefixHeight(target.index)
          : target.index * currentVirtualProjection.rowHeight) +
        target.offsetWithinSlot
      : 0;
    const nextLogicalTotalHeight = currentVirtualProjection.mixed
      ? currentVirtualProjection.heightIndex.getTotalHeight()
      : currentVirtualProjection.visibleRowCount * currentVirtualProjection.rowHeight;
    const nextViewportHeight = viewport.clientHeight || pendingAnchorTransaction.previousViewportHeight;
    const nextLogicalScrollTop = Math.min(
      Math.max(0, anchorLogicalScrollTop),
      Math.max(0, nextLogicalTotalHeight - nextViewportHeight),
    );
    const nextPhysicalScrollTop = getCominsPhysicalScrollTop(
      nextLogicalScrollTop,
      nextLogicalTotalHeight,
      nextViewportHeight,
    );

    if (pendingDetailAnchor) {
      const currentPendingDetailAnchor = pendingDetailAnchorRef.current;

      if (
        currentPendingDetailAnchor?.revision !==
          pendingDetailAnchor.revision ||
        currentPendingDetailAnchor.status !== "pending"
      ) {
        return;
      }
    }

    if (scrollFrameRef.current !== null) {
      window.cancelAnimationFrame(scrollFrameRef.current);
      scrollFrameRef.current = null;
    }

    setCominsScrollTop(viewport, nextPhysicalScrollTop);

    if (pendingDetailAnchor) {
      const currentPendingDetailAnchor = pendingDetailAnchorRef.current;

      if (
        currentPendingDetailAnchor?.revision !==
          pendingDetailAnchor.revision ||
        currentPendingDetailAnchor.status !== "pending"
      ) {
        return;
      }
    }

    const actualPhysicalScrollTop = viewport.scrollTop;
    const revision =
      pendingDetailAnchor?.revision ??
      anchorRevisionRef.current + 1;
    const nextAnchorTransaction = currentVirtualProjection.mixed
      ? {
          actualPhysical: actualPhysicalScrollTop,
          requestedPhysical: nextPhysicalScrollTop,
          revision,
          targetLogical: nextLogicalScrollTop,
        }
      : null;

    anchorRevisionRef.current = Math.max(
      anchorRevisionRef.current,
      revision,
    );
    if (pendingDetailAnchor) {
      pendingDetailAnchorRef.current = null;
    }
    logicalAnchorTransactionRef.current = nextAnchorTransaction;
    setLogicalAnchorTransaction(nextAnchorTransaction);
    requestScrollTop(actualPhysicalScrollTop);
  }, [currentVirtualProjection, pendingAnchorTransaction]);
  useCominsLayoutEffect(() => {
    // Fixed-height virtual slots reuse DOM nodes while the scroll anchor settles.
    if (!virtualized || containerRef.current?.scrollTop === scrollTop) {
      treeContext?.drag.restoreFocus(state.rowIds, state.rows, effectiveData);
    }
  });
  const densityClass =
    theme?.density === "compact"
      ? "text-[11px]"
      : theme?.density === "spacious"
        ? "text-[13px]"
        : "text-[length:var(--comins-font-size-base,12px)]";
  const selectedRowIdSet = useMemo(() => new Set(state.selection.rowIds), [state.selection.rowIds]);
  const hasHorizontalOverflow =
    typeof columnWidthTotal === "number" && containerWidth > 0 ? columnWidthTotal > containerWidth + 1 : false;
  useCominsLayoutEffect(() => {
    const scrollbarAppeared = hasHorizontalOverflow && !hadHorizontalOverflow.current;
    hadHorizontalOverflow.current = hasHorizontalOverflow;
    if (!scrollbarAppeared) return;
    const measuredEnd = measuredViewportEnd.current;
    measuredViewportEnd.current = null;
    const body = containerRef.current;
    if (virtualized || !body || !measuredEnd || measuredEnd.geometry !== viewportGeometry ||
        measuredEnd.clientHeight <= body.clientHeight || measuredEnd.scrollHeight !== body.scrollHeight) return;

    // Preserve the previous end only if the content and the current scroll position still agree.
    const previousEnd = measuredEnd.scrollHeight - measuredEnd.clientHeight;
    if (Math.abs(body.scrollTop - previousEnd) <= 0.5) {
      setCominsScrollTop(body, body.scrollHeight);
    }
  }, [hasHorizontalOverflow, virtualized, viewportGeometry]);
  useCominsLayoutEffect(() => {
    // ResizeObserver delivers the initial scrollbar geometry with the first viewport measurement.
    if (measuredContainerWidth === undefined && viewportMeasurements.current !== undefined) return;

    const nextContentWidth = containerRef.current?.scrollWidth ?? 0;
    const nextViewportOuterWidth = containerRef.current?.offsetWidth ?? 0;
    const nextViewportWidth = containerRef.current?.clientWidth ?? 0;
    // Avoid scheduling a second update for geometry already published by the observer.
    const observed = observedHorizontalGeometry.current;
    if (observed &&
        Math.abs(observed.scrollWidth - nextContentWidth) <= 0.5 &&
        Math.abs(observed.outerWidth - nextViewportOuterWidth) <= 0.5 &&
        Math.abs(observed.viewportWidth - nextViewportWidth) <= 0.5) {
      return;
    }

    observedHorizontalGeometry.current = null;
    setViewportGeometry(current => {
      const scrollWidth = Math.abs(current.scrollWidth - nextContentWidth) > 0.5 ? nextContentWidth : current.scrollWidth;
      const outerWidth = Math.abs(current.outerWidth - nextViewportOuterWidth) > 0.5 ? nextViewportOuterWidth : current.outerWidth;
      const viewportWidth = Math.abs(current.viewportWidth - nextViewportWidth) > 0.5 ? nextViewportWidth : current.viewportWidth;
      if (scrollWidth === current.scrollWidth && outerWidth === current.outerWidth && viewportWidth === current.viewportWidth) return current;
      return { ...current, scrollWidth, outerWidth, viewportWidth };
    });
  }, [measuredContainerWidth, hasHorizontalOverflow, tableWidth]);
  const synchronizedHorizontalViewportWidth =
    horizontalViewportWidth > 0
      ? horizontalViewportWidth
      : containerWidth > 0
        ? containerWidth
        : undefined;
  const synchronizedHorizontalScrollbarWidth =
    horizontalViewportOuterWidth > 0
      ? horizontalViewportOuterWidth
      : synchronizedHorizontalViewportWidth;
  const synchronizedHorizontalContentWidth = horizontalScrollContentWidth > 0
    ? Math.max(typeof tableWidth === "number" ? tableWidth : 0, horizontalScrollContentWidth)
    : tableWidth;
  const resolvedHasMoreRows = groupingRequested || filteringRequested ? false : hasMoreRows;
  const resolvedLoading = loading;
  const resolvedLoadingMore = groupingRequested || filteringRequested ? false : loadingMore;
  const isEmpty = visibleSlotCount === 0;
  const shouldRenderSkeleton = resolvedLoading && isEmpty;
  const shouldRenderEmpty = !resolvedLoading && isEmpty;
  const shouldRenderInfiniteLoadingRow =
    !groupingRequested &&
    !filteringRequested &&
    (infiniteScroll || lazyLoad) &&
    resolvedLoadingMore &&
    resolvedHasMoreRows &&
    !isEmpty;
  const resolvedSkeletonRowCount = Math.max(
    1,
    Math.floor(skeletonRowCount ?? Math.min(Math.max(1, state.pagination.pageSize), 5)),
  );
  const stateRowCount =
    (shouldRenderSkeleton ? resolvedSkeletonRowCount : shouldRenderEmpty ? 1 : 0) +
    (shouldRenderInfiniteLoadingRow ? 1 : 0);
  const renderedRowsHeight =
    rowWindow.slots.reduce(
      (height, slot) => height + getCominsSlotHeight(slot, rowHeight),
      0,
    ) + stateRowCount * rowHeight;
  const emptyFillerHeight = virtualized ? 0 : Math.max(0, containerHeight - renderedRowsHeight);
  const mayUseNativeViewport = measuredContainerWidth === undefined && horizontalViewportWidth === 0 &&
    !virtualized && !viewportContext && !summary &&
    !needsColumnPinning && !rowDetailEnabled && !getRowHeight && !resolvedLoading && !resolvedLoadingMore &&
    columnWidthTotal !== undefined && visibleColumns.length > 0;
  useCominsLayoutEffect(() => {
    viewportFit.current = mayUseNativeViewport && columnWidthTotal !== undefined
      ? { columnWidthTotal, renderedRowsHeight }
      : null;
    const measurement = viewportMeasurements.current;
    const viewport = containerRef.current;
    if (measuredContainerWidth === undefined && measurement && viewport &&
        !viewportFitsNativeLayout(viewport, headerRef.current, viewportFit.current, measurement)) {
      setViewportGeometry(measurement);
    }
  }, [mayUseNativeViewport, measuredContainerWidth, columnWidthTotal, renderedRowsHeight]);
  const nativeViewportTableWidth = mayUseNativeViewport && typeof tableWidth === "number"
    ? `max(100%, ${tableWidth}px)`
    : tableWidth;
  const renderedHeaderVisible = state.showHeader && (persistHeaderWhenEmpty || !isEmpty || resolvedLoading);
  useCominsLayoutEffect(() => {
    const scrollLeft = containerRef.current?.scrollLeft ?? 0;

    // 새 Header·Summary만 현재 body 위치에 맞추고 활성 스크롤 영역은 건드리지 않는다.
    for (const element of [headerRef.current, footerRef.current]) {
      if (element && Math.abs(element.scrollLeft - scrollLeft) > 0.5) {
        setCominsScrollLeft(element, scrollLeft);
      }
    }
  }, [renderedHeaderVisible, summary, synchronizedHorizontalContentWidth, synchronizedHorizontalViewportWidth]);


  const isCopyPasteKey = (event: React.KeyboardEvent, key: "c" | "v") =>
    (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === key;
  const getVisibleEntryByRenderedIndex = (index: number) => {
    const slot = rowWindow.slots[index];

    return slot?.kind === "data" ? slot : undefined;
  };
  const getVisibleRowIdsBetween = (
    current: CominsTableState<TData>,
    anchorRowId: CominsRowId,
    focusRowId: CominsRowId,
  ) => {
    const visibleIds = groupingProjection || filteringRequested ? getSelectionRowOrder(current) : null;
    if (visibleIds) {
      const anchorIndex = visibleIds.indexOf(anchorRowId);
      const focusIndex = visibleIds.indexOf(focusRowId);

      if (anchorIndex < 0 || focusIndex < 0) {
        return [focusRowId];
      }

      const start = Math.min(anchorIndex, focusIndex);
      const end = Math.max(anchorIndex, focusIndex);

      return visibleIds.slice(start, end + 1);
    }

    const visibleRowIndexes = treeContext ? current.rows.map((_row, index) => index) : getCominsSortedRowIndexes(current);
    const visibleEntries = visibleRowIndexes.flatMap<VisibleRowEntry<TData>>((dataIndex, visibleIndex) => {
        const row = current.rows[dataIndex];
        const rowId = current.rowIds[dataIndex];

        return row === undefined || rowId === undefined ? [] : [{ dataIndex, row, rowId, visibleIndex }];
      });
    const anchorIndex = visibleEntries.findIndex((entry) => entry.rowId === anchorRowId);
    const focusIndex = visibleEntries.findIndex((entry) => entry.rowId === focusRowId);

    if (anchorIndex < 0 || focusIndex < 0) {
      return [focusRowId];
    }

    const start = Math.min(anchorIndex, focusIndex);
    const end = Math.max(anchorIndex, focusIndex);

    return visibleEntries.slice(start, end + 1).map((entry) => entry.rowId);
  };
  const selectRowRangeByIds = (anchorRowId: CominsRowId, focusRowId: CominsRowId) => {
    commitState((current) => selectRows(current, getVisibleRowIdsBetween(current, anchorRowId, focusRowId)));
  };
  const selectRowsByVisibleIndexes = (indexes: readonly number[]) => {
    // Before reconciliation, pair the reconciled rows with their own indexes so that another row is never selected.
    const { viewportIndices } = stateInputRef.current;
    commitState((current) => {
      const rowIds = indexes.flatMap((index) => {
        if (viewportIndices) {
          const rowId = current.rowIds[viewportIndices.indexOf(index)];
          return rowId === undefined ? [] : [rowId];
        }
        if (groupingProjection) {
          const rowId = groupingProjection.visibleLeafRowIds[index];

          return rowId === undefined ? [] : [rowId];
        }

        const entry = getVisibleEntryByRenderedIndex(index);

        return entry ? [entry.rowId] : [];
      });

      if (!viewportContext && rowIds.length > 0 && state.rowIds !== current.rowIds) {
        // A previous render's indexes still identify its rows, but deleted rows cannot be selected.
        const currentRowIds = new Set(current.rowIds);
        return selectRows(current, rowIds.filter((rowId) => currentRowIds.has(rowId)));
      }

      return selectRows(current, rowIds);
    });
  };
  const hasResizeTarget = (kind: "column" | "group", id: string) =>
    (kind === "group" ? stateRef.current.columnGroups : stateRef.current.columns).some((item) => item.id === id);
  const suppressSortClickAfterResize = (columnId: string) => {
    // A canceled column drag still owns the suppression until its own pointer ends.
    if (suppressedSortClickRef.current?.pendingPointerId !== undefined) {
      return;
    }

    CominsLifetime.suppressCominsNextSortClick(suppressedSortClickRef, columnId);
    CominsLifetime.scheduleCominsSuppressedSortClickClear(suppressedSortClickRef);
  };
  const consumeSuppressedSortClick = (columnId: string) => {
    if (suppressedSortClickRef.current?.columnId !== columnId) {
      return false;
    }

    // The canceled pointer is still down, so this click came from another pointer.
    if (suppressedSortClickRef.current.pendingPointerId === undefined) {
      CominsLifetime.clearCominsSuppressedSortClick(suppressedSortClickRef);
    }

    return true;
  };
  const activateHeaderSort = (column: CominsTableRuntimeColumn<TData>, additive: boolean) => {
    if (!column.sort) {
      return;
    }

    commitState((current) => {
      const nextModel = getNextSortModel(current.sortModel, column.id, multiSort && additive);
      const focused = document.activeElement;
      const header = focused instanceof HTMLElement && focused.classList.contains("comins-sort-indicator")
        ? focused.closest<HTMLElement>("[data-comins-column-id]") : null;
      if (header?.dataset.cominsColumnId === column.id && tableRootRef.current?.contains(header) && !nextModel.some(rule => rule.columnId === column.id)) {
        focusCominsElement(header, { preventScroll: true });
      }
      return setCominsSortModel(current, nextModel);
    });
  };

  const getColumnMoveTarget = (clientX: number, clientY: number): CominsColumnMoveHeader | null => {
    const tableRoot = tableRootRef.current;
    if (!tableRoot) return null;
    const targetHeader = tableRoot.ownerDocument
      .elementFromPoint(clientX, clientY)
      ?.closest<HTMLElement>("[data-comins-column-id], [data-comins-column-group-id]");

    if (!targetHeader || targetHeader.closest("[data-comins-table-instance-id]") !== tableRoot) {
      return null;
    }

    const depth = Number(targetHeader.dataset.cominsColumnDepth);

    if (depth !== 0 && depth !== 1) {
      return null;
    }

    if (targetHeader.dataset.cominsColumnId) {
      return {
        depth,
        id: targetHeader.dataset.cominsColumnId,
        kind: "column",
        parentGroupId: targetHeader.dataset.cominsColumnParentGroupId,
      };
    }

    const groupId = targetHeader.dataset.cominsColumnGroupId;

    return groupId ? { depth, id: groupId, kind: "group" } : null;
  };
  const getColumnMoveTargetIndex = (target: CominsColumnMoveHeader) => {
    const targetColumnId =
      target.kind === "column"
        ? target.id
        : stateRef.current.columnGroups
            .find((group) => group.id === target.id)
            ?.children.find((childId) => visibleColumns.some((column) => column.id === childId));

    return targetColumnId
      ? stateRef.current.columnOrder.indexOf(targetColumnId)
      : -1;
  };
  const getColumnMoveHeaderPinned = (header: CominsColumnMoveHeader) => {
    if (header.kind === "group") {
      return stateRef.current.columnGroupState[header.id]?.pinned;
    }

    return header.parentGroupId
      ? stateRef.current.columnGroupState[header.parentGroupId]?.pinned
      : stateRef.current.columnState[header.id]?.pinned;
  };
  const getColumnMoveResult = ({ source }: CominsColumnMoveGesture, target: CominsColumnMoveHeader) => {
    if (getColumnMoveHeaderPinned(target) !== getColumnMoveHeaderPinned(source)) {
      return null;
    }

    const targetIndex = getColumnMoveTargetIndex(target);

    if (targetIndex < 0) {
      return null;
    }

    const current = stateRef.current;
    const next = source.kind === "column"
      ? moveCominsColumn(current, source.id, targetIndex)
      : moveCominsColumnGroup(current, source.id, targetIndex);

    return {
      next,
      orderChanged: next.columnOrder.some((columnId, index) => columnId !== current.columnOrder[index]),
    };
  };

  // Before layout effects of earlier siblings, which can call methods copied from the ref.
  useInsertionEffect(
    CominsLifetime.createCominsExpansionOwnerEffect(expansionOwner, treeContext, rowGrouping, orderedGroupModel, normalizedExpandedGroupIds),
    [treeContext, rowGrouping, orderedGroupModel, normalizedExpandedGroupIds],
  );
  const copySelectionText = (target?: CominsCopyTarget) => {
    try {
      const result = prepareSelectionCopy(target, true);
      // 완료 대기는 문자열만 보유하고 컴포넌트 컨텍스트를 보유하지 않는다.
      return result ? writeCominsClipboardText(result.text) : Promise.resolve(null);
    } catch (error) {
      return Promise.reject(error);
    }
  };
  const moveTargetRow = (targetIdx: number, sourceIdx: number) =>
    commitState((current) => {
      if (treeContext || viewportContext || groupingRequested || filteringRequested) {
        return current;
      }

      const visibleRowIds = getCominsSortedRowIndexes(current).flatMap((dataIndex) => {
        const rowId = current.rowIds[dataIndex];

        return rowId === undefined ? [] : [rowId];
      });
      const { pageStartIndex, pageSize } = virtualized
        ? { pageStartIndex: 0, pageSize: visibleRowIds.length }
        : getCorePageProjection(visibleRowIds.length, current.pagination);
      const pageRowCount = Math.min(pageSize, visibleRowIds.length - pageStartIndex);

      if (!Number.isInteger(sourceIdx) || sourceIdx < 0 || sourceIdx >= pageRowCount ||
          !Number.isInteger(targetIdx) || targetIdx < 0 || targetIdx >= pageRowCount) {
        return current;
      }

      const sourceRowId = visibleRowIds[pageStartIndex + sourceIdx];
      if (sourceRowId === undefined) return current;
      const nextVisibleRowIds = visibleRowIds.filter((rowId) => rowId !== sourceRowId);
      nextVisibleRowIds.splice(pageStartIndex + targetIdx, 0, sourceRowId);

      const rowById = new Map(current.rowIds.map((rowId, index) => [rowId, current.rows[index]] as const));
      const nextRows = nextVisibleRowIds.flatMap((rowId) => {
        const row = rowById.get(rowId);

        return row === undefined ? [] : [row];
      });

      if (nextRows.length !== current.rows.length) {
        return current;
      }

      return {
        ...current,
        rowIds: nextVisibleRowIds,
        rows: nextRows,
        sort: null,
        sortModel: [],
      };
    });
  const createRowActions = (): CominsRowActions => ({
    copySelection: copySelectionText,
    getSelectedCells: () => selectedCellValues(stateRef.current, getSelectionRowOrder(stateRef.current)),
    setMoveTargetRow: moveTargetRow,
    setSelectedRow: (index) => selectRowsByVisibleIndexes([index]),
    setSelectedRows: selectRowsByVisibleIndexes,
  });
  const handleDependencies = [
    fillHandle,
    cellSelection,
    onChangeData,
    onClipboardError,
    groupingProjection,
    groupingRequested,
    filteringRequested,
    normalizedExpandedGroupIds,
    orderedGroupModel,
    rowGrouping,
    rowWindow.slots,
    projectedDataIndexes,
    viewportContext,
    state,
    treeContext,
    virtualized,
  ];
  const createHandleImplementation = (): CominsHandleImplementation<TData> => ({
    releaseFocus: () => {
      const root = tableRootRef.current;
      const doc = root?.ownerDocument;
      const view = doc?.defaultView;
      const focused = doc?.activeElement;

      if (!root || !doc || !view || !(focused instanceof view.HTMLElement) || !root.contains(focused)) {
        return false;
      }

      focused.blur();
      return doc.activeElement !== focused;
    },
    fillSelection: (direction) => cellFill.fillSelection(direction),
    getSelectedRows: () => selectedRowData(stateRef.current),
    getSelection: () => {
      const selection = stateRef.current.selection;
      return { ...selection, rowIds: [...selection.rowIds], cell: selection.cell ? { ...selection.cell } : null,
        cells: selection.cells?.map(cell => ({ ...cell })),
        range: selection.range ? { anchor: { ...selection.range.anchor }, focus: { ...selection.range.focus } } : null };
    },
    clearSort: () => commitState((current) => clearCominsSortState(current)),
    getColumnLayout: () => serializeCominsColumnLayout(stateRef.current),
    getSortModel: () => stateRef.current.sortModel,
    getSortState: () => stateRef.current.sort,
    setColumnLayout: (layout) =>
      commitState((current) => applyCominsColumnLayout(current, layout), { columnLayoutChanged: true }),
    setSortModel: (sortModel) => commitState((current) => setCominsSortModel(current, sortModel)),
    setSortState: (sort) => commitState((current) => setCominsSortState(current, sort)),
  });
  // Handles use the methods of this update before the ref gets the new handle, and also after the ref is removed.
  // Otherwise the previous methods would keep replaced rows in memory.
  useInsertionEffect(() => {
    if (handleOwner.current) handleOwner.current = { latest: createHandleImplementation(), rowActions: createRowActions() };
  }, handleDependencies);
  // Not a handle dependency: an inline function would replace the handle on every render.
  useInsertionEffect(() => { rowDisabledRef.current = effectiveRowProps?.disabled; }, [effectiveRowProps?.disabled]);
  useImperativeHandle(
    tableRef,
    () => CominsLifetime.exposeCominsHandle(handleOwner, expansionOwner, createRowActions(), createHandleImplementation()),
    handleDependencies,
  );
  // ref를 제거한 표를 숨겼다가 다시 보이면 useImperativeHandle이 복구하지 않는다.
  useCominsLayoutEffect(() => {
    if (handleOwner.exposed && !handleOwner.current) handleOwner.current = { latest: createHandleImplementation(), rowActions: createRowActions() };
  });

  const clearColumnPointerInteraction = () => {
    const interaction = columnPointerInteractionRef.current;

    if (interaction) {
      interaction.cleanup();

      if (interaction.timer !== null) {
        window.clearTimeout(interaction.timer);
      }
    }

    columnPointerInteractionRef.current = null;
    setMovingColumnId(null);
    setMovingGroupId(null);
    setColumnMovePointer(null);
    setColumnMoveTarget(null);
  };

  useCominsLayoutEffect(CominsLifetime.createColumnInteractionCleanupEffect({
    columnPointerInteractionRef,
    suppressedSortClickRef,
    columnMoveAnimationCleanupRef,
    resetPendingRef: columnInteractionResetPendingRef,
    setMovingColumnId,
    setMovingGroupId,
    setColumnMovePointer,
    setColumnMoveTarget,
  }), []);

  const captureColumnMoveAnimationSnapshot = () => {
    columnMoveAnimationCleanupRef.current?.();
    columnMoveAnimationCleanupRef.current = null;
    columnMoveAnimationSnapshotRef.current = null;

    if (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const elements = [headerRef.current, containerRef.current, footerRef.current].flatMap((root) =>
      root
        ? Array.from(
            root.querySelectorAll<HTMLElement>(
              "[data-comins-column-id], [data-comins-cell-column-id], [data-comins-summary-column-id]",
            ),
          )
        : [],
    );
    const snapshot = new Map<HTMLElement, number>();

    for (const element of elements) {
      snapshot.set(element, getCominsElementRect(element).left);
    }

    columnMoveAnimationSnapshotRef.current = snapshot;
  };

  useCominsLayoutEffect(() => {
    const snapshot = columnMoveAnimationSnapshotRef.current;
    columnMoveAnimationSnapshotRef.current = null;

    if (!snapshot) {
      return undefined;
    }

    const animatedElements: HTMLElement[] = [];

    for (const [element, previousLeft] of snapshot) {
      if (!element.isConnected) {
        continue;
      }

      const offset = previousLeft - getCominsElementRect(element).left;

      if (Math.abs(offset) < 0.5) {
        continue;
      }

      element.dataset.columnMoveAnimating = "prepare";
      element.style.setProperty("--comins-column-move-offset", `${offset}px`);
      animatedElements.push(element);
    }

    if (animatedElements.length === 0) {
      return undefined;
    }

    void getCominsElementRect(animatedElements[0]);
    let frame = 0;
    let timeout = 0;
    const cleanup = () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(timeout);

      for (const element of animatedElements) {
        delete element.dataset.columnMoveAnimating;
        element.style.removeProperty("--comins-column-move-offset");
      }

      if (columnMoveAnimationCleanupRef.current === cleanup) {
        columnMoveAnimationCleanupRef.current = null;
      }
    };

    columnMoveAnimationCleanupRef.current = cleanup;
    frame = window.requestAnimationFrame(() => {
      for (const element of animatedElements) {
        element.dataset.columnMoveAnimating = "true";
        element.style.setProperty("--comins-column-move-offset", "0px");
      }
    });
    timeout = window.setTimeout(cleanup, 220);

    return cleanup;
  }, [state.columnOrder]);

  const activateColumnMove = (source: CominsColumnMoveHeader, x: number, y: number) => {
    setColumnMovePointer({ x, y });
    setMovingColumnId(source.kind === "column" ? source.id : null);
    setMovingGroupId(source.kind === "group" ? source.id : null);
    setColumnMoveTarget({ ...source, status: "neutral" });
  };
  const updateColumnMove = (gesture: CominsColumnMoveGesture, x: number, y: number) => {
    setColumnMovePointer({ x, y });
    const target = getColumnMoveTarget(x, y);
    const result = target && getColumnMoveResult(gesture, target);
    setColumnMoveTarget(target && {
      ...target,
      status: result ? getCominsColumnDropStatus(gesture.source, target, result.orderChanged) : "invalid",
    });
  };
  const dropColumnMove = (gesture: CominsColumnMoveGesture, x: number, y: number) => {
    const target = getColumnMoveTarget(x, y);
    const result = target && getColumnMoveResult(gesture, target);

    if (result && getCominsColumnDropStatus(gesture.source, target, result.orderChanged) === "valid") {
      captureColumnMoveAnimationSnapshot();
      commitState(result.next, { columnLayoutChanged: true });
    }
  };

  const beginColumnPointerInteraction = ({ activateImmediately, event, source }: CominsColumnPointerOptions) => {
    const { pointerId } = event;
    const previous = columnPointerInteractionRef.current;
    const pendingPointerId = suppressedSortClickRef.current?.pendingPointerId;
    if (event.button !== 0 || (previous && previous.pointerId !== pointerId) ||
        (pendingPointerId !== undefined && pendingPointerId !== pointerId)) {
      return;
    }

    const pointerType: string = event.pointerType;

    clearColumnPointerInteraction();
    CominsLifetime.clearCominsSuppressedSortClick(suppressedSortClickRef);
    CominsLifetime.startCominsColumnPointerGesture({
      ownerRef: gestureOwnerRef,
      interactionRef: columnPointerInteractionRef,
      suppressedRef: suppressedSortClickRef,
      gesture: { source },
      pointerId,
      pointerType,
      isMousePointer: pointerType === "mouse" || pointerType === "",
      startX: event.clientX,
      startY: event.clientY,
      activateImmediately,
    });
  };

  const beginHeaderPointerInteraction = (
    event: React.PointerEvent<HTMLElement>,
    cell: Extract<CominsHeaderCell<TData>, { kind: "column" }>,
    activateImmediately = false,
  ) => {
    const column = cell.column;

    if (
      column.lockPosition ||
      (!cell.groupId && stateRef.current.columnState[column.id]?.pinned !== undefined)
    ) {
      return;
    }

    const source: CominsColumnMoveHeader = {
      depth: cell.groupId ? 1 : 0,
      id: column.id,
      kind: "column",
      parentGroupId: cell.groupId,
    };
    beginColumnPointerInteraction({ activateImmediately, event, source });
  };

  const beginGroupPointerInteraction = (
    event: React.PointerEvent<HTMLElement>,
    group: CominsTableRuntimeColumnGroup,
    activateImmediately = false,
  ) => {
    if (group.lockPosition || stateRef.current.columnGroupState[group.id]?.pinned !== undefined) {
      return;
    }

    const source: CominsColumnMoveHeader = { depth: 0, id: group.id, kind: "group" };
    beginColumnPointerInteraction({ activateImmediately, event, source });
  };

  type CominsRowSelectionModifierEvent = Pick<
    React.KeyboardEvent | React.MouseEvent,
    "ctrlKey" | "metaKey" | "shiftKey"
  >;

  const isCurrentRow = (rowId: CominsRowId) => {
    const { rowIds } = stateRef.current;
    return rowIds === state.rowIds || rowIds.includes(rowId);
  };
  const acceptsRowChanges = () => !rowsPendingRef.current;
  const selectRowFromInteraction = (
    event: CominsRowSelectionModifierEvent,
    entry: VisibleRowEntry<TData>,
  ) => {
    if (!isCurrentRow(entry.rowId)) return;

    if (event.shiftKey && lastRowAnchorRef.current !== null) {
      selectRowRangeByIds(lastRowAnchorRef.current, entry.rowId);
      lastRowAnchorRef.current = entry.rowId;
      return;
    }

    commitState((current) =>
      selectRow(current, entry.rowId, {
        multi: event.ctrlKey || event.metaKey,
        toggle: event.ctrlKey || event.metaKey,
      }),
    );
    lastRowAnchorRef.current = entry.rowId;
  };

  const handleRowKeyDown = (
    event: React.KeyboardEvent<HTMLTableRowElement>,
    entry: VisibleRowEntry<TData>,
    disabled: boolean,
  ) => {
    if (disabled) {
      event.preventDefault();
      return;
    }

    onKeyDownRow?.(createRowPayload(event, entry));

    if (event.defaultPrevented || event.target !== event.currentTarget) {
      return;
    }

    if (clipboard && isCopyPasteKey(event, "c")) return;

    if (clipboardPaste && isCopyPasteKey(event, "v")) return;

    if ((treeContext || viewportContext) && (isCopyPasteKey(event, "c") || isCopyPasteKey(event, "v"))) {
      event.preventDefault();
      return;
    }

    if (isCopyPasteKey(event, "c")) {
      event.preventDefault();
      copiedRowRef.current = copyCominsRow(state, entry.rowId);
      return;
    }

    if (isCopyPasteKey(event, "v") && copiedRowRef.current) {
      event.preventDefault();
      commitState((current) => pasteCominsRow(current, copiedRowRef.current!, { mode: "insert-after", targetRowId: entry.rowId }));
    }
  };
  /** 새 columns에서 빠진 열이 아직 화면이나 편집할 상태에 보이면 편집하지 않는다. */
  const hasRemovedColumn = () => {
    if (stateInputRef.current.columns === columnsRef.current) return false;
    const latest = new Set(normalizeColumns(columnsRef.current).map(column => column.id));
    return editingColumnIds.some(id => !latest.has(id)) ||
      getCominsVisibleColumns(stateRef.current).some(column => !latest.has(column.id));
  };
  const getClipboardState = (
    current: CominsTableState<TData>, displayedRowIds?: readonly CominsRowId[],
    // 표가 조정한 행의 위치는 그 행과 함께 조정한 인덱스로 구한다.
    getViewportIndex = (row: { dataIndex: number; id: CominsRowId }) => stateInputRef.current.viewportIndices?.[row.dataIndex],
  ): CominsTableState<TData> => {
    const visibleIndexes = new Map<CominsRowId | undefined, number>();
    const rowDisabled = rowDisabledRef.current;
    if (!viewportContext && typeof rowDisabled === "function") {
      if (displayedRowIds) displayedRowIds.forEach((rowId, visibleIndex) => visibleIndexes.set(rowId, visibleIndex));
      // 투영은 화면에 나온 행의 인덱스이므로 아직 그리지 않은 current의 행과 섞지 않는다.
      else projectedDataIndexes.forEach((index, visibleIndex) => visibleIndexes.set(state.rowIds[index], visibleIndex));
    }
    const applicationPayload = (payload: CominsCellComponentPayload<TData>) => {
      const index = viewportContext ? getViewportIndex(payload.row) ?? -1 : payload.row.dataIndex;
      const visibleIndex = viewportContext ? index : visibleIndexes.get(payload.row.id) ?? payload.row.index;
      const disabled = resolveRowProp(rowDisabled, payload.row.data, visibleIndex) === true;
      return { ...payload, row: { ...payload.row, disabled, dataIndex: index, index: viewportContext ? index : payload.row.index } };
    };
    const guard = (value: CominsClipboardGuard<TData> | undefined) => typeof value === "function"
      ? (payload: CominsCellComponentPayload<TData>) => value(applicationPayload(payload)) : value;
    // 새 columns를 조정하기 전에도 그 열의 정책으로 복사하고 채운다.
    const latestColumns = stateInputRef.current.columns === columnsRef.current
      ? null
      : new Map(normalizeColumns(columnsRef.current).map(column => [column.id, column]));
    return { ...current, columns: current.columns.map(previous => latestColumns?.get(previous.id) ?? previous).map(column => ({
      ...column,
      cell: { ...column.cell,
        parseClipboard: column.cell?.parseClipboard ? payload => column.cell!.parseClipboard!({ ...applicationPayload(payload), text: payload.text }) : undefined,
        validateFill: column.cell?.validateFill ? payload => column.cell!.validateFill!(applicationPayload(payload)) : undefined,
        props: (payload: CominsCellComponentPayload<TData>) => {
          const params = applicationPayload(payload);
          const original = column.cell?.props;
          const resolved = typeof original === "function" ? original(params) : original;
          return { ...resolved, copyable: guard(resolved?.copyable), pasteable: guard(resolved?.pasteable), disabled: params.row.disabled || guard(resolved?.disabled) };
        },
      },
    })) };
  };
  /** 화면에 나온 행 순서. `current`에 아직 그리지 않은 정렬이나 행이 있으면 그것을 그렸을 때의 순서를 구한다. */
  const getSelectionRowOrder = (current: CominsTableState<TData> = state): readonly CominsRowId[] => {
    if (current.rows === state.rows && current.rowIds === state.rowIds && current.columns === state.columns && current.sortModel === state.sortModel) {
      return selectionRowIds;
    }

    // Tree는 정렬한 트리를 data로 다시 받으며, 그때 행 순서가 바뀌면 선택을 비운다.
    if (treeContext) return current.rowIds;

    const { columns: currentColumns, rowIds, rows, sortModel } = current;
    const toModelRow = (dataIndex: number) => ({ data: rows[dataIndex]!, dataIndex, id: rowIds[dataIndex]! });
    const indexes = rows.map((_row, index) => index);
    const dataIndexes = filteringRequested
      ? getCominsFilteredRowIndexes({ columns: currentColumns, model: columnFiltering?.model, rows: indexes.map(toModelRow) })
      : indexes;

    if (normalizedGrouping && groupingGetRowGroupId) {
      const model = createCominsGroupModel({ ...normalizedGrouping, getRowGroupId: groupingGetRowGroupId, rows: dataIndexes.map(toModelRow) });

      return projectCominsGroups({
        expandedGroupIds: normalizedExpandedGroupIds,
        model: orderCominsGroupModel({ columns: currentColumns, model, rows, sortModel }),
        rowIds,
      }).visibleLeafRowIds;
    }

    return getCominsSortedRowIndexes(current, dataIndexes).map(index => rowIds[index]!);
  };
  const prepareSelectionCopy = (target: CominsCopyTarget = "auto", published = false) => {
    const current = stateRef.current;
    // Published methods can run between a render and its reconciliation, so they pair the reconciled rows with their own indexes.
    const isLoadedRange = published
      ? (anchorId: CominsRowId, focusId: CominsRowId) =>
          isCominsLoadedCellRange(current.rowIds, stateInputRef.current.viewportIndices, anchorId, focusId)
      : isLoadedCellRange;
    copiedRangeRef.current = null; copiedCellRef.current = null; copiedRowRef.current = null;
    if (target !== "rows" && viewportContext && current.selection.range && !isLoadedRange(current.selection.range.anchor.rowId, current.selection.range.focus.rowId)) return null;
    const rowOrder = getSelectionRowOrder(current);
    // 그룹 표의 첫 렌더는 조정 전에 새 행을 그렸으므로 비활성 여부는 새 화면의 위치로 판단한다.
    const displayedRowIds = rowsPendingRef.current && groupingRequested ? undefined : rowOrder;
    const result = copySelectionData(getClipboardState(current, displayedRowIds), target, rowOrder);
    if (viewportContext && result?.target === "cells") {
      const ids = selectedCellValues(current, rowOrder).map(cell => cell.rowId);
      const indexes = ids.map(id => current.rowIds.indexOf(id));
      const first = indexes.reduce((min, index) => Math.min(min, index), Infinity);
      const last = indexes.reduce((max, index) => Math.max(max, index), -1);
      if (last >= 0 && !isLoadedRange(current.rowIds[first]!, current.rowIds[last]!)) return null;
    }
    copiedRangeRef.current = result?.data ?? null;
    copiedCellRef.current = null;
    copiedRowRef.current = null;
    return result;
  };
  const handleCellKeyDown = (
    event: React.KeyboardEvent<HTMLTableCellElement>,
    entry: VisibleRowEntry<TData>,
    column: CominsTableRuntimeColumn<TData>,
    columnIndex: number,
    address: CominsCellAddress,
    disabled: boolean,
  ) => {
    if (disabled) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }

    onKeyDownCell?.(createCellPayload(event, entry, column, columnIndex, getCominsCellValue(state, entry.row, column.id)));

    if (event.defaultPrevented) {
      return;
    }

    if (isNativeEditor(event.target)) return;
    if (isCopyPasteKey(event, "c") && clipboard) {
      // The native copy event writes synchronously through clipboardData.
      event.stopPropagation();
      return;
    }
    if (isCopyPasteKey(event, "c")) {
      event.preventDefault();
      event.stopPropagation();
      if (viewportContext && state.selection.range && !isLoadedCellRange(state.selection.range.anchor.rowId, state.selection.range.focus.rowId)) return;
      // 화면의 행은 이미 조정한 인덱스와 짝이 아닐 수 있다.
      const clipboardState = getClipboardState(state, undefined, row => viewportIndexById?.get(row.id));
      copiedRangeRef.current = state.selection.range
        ? copyCominsCellRange(
            clipboardState,
            state.selection.range,
            getSelectionRowOrder(),
          )
        : null;
      copiedCellRef.current = copiedRangeRef.current ? null : copyCominsCell(clipboardState, address);
      return;
    }

    if (clipboardPaste && isCopyPasteKey(event, "v")) { event.stopPropagation(); return; }

    if (isCopyPasteKey(event, "v") && (copiedRangeRef.current || copiedCellRef.current)) {
      event.preventDefault();
      event.stopPropagation();
      if (rowsPendingRef.current || hasRemovedColumn()) return;
      if (viewportContext && copiedRangeRef.current) {
        const start = editingRowIds.indexOf(address.rowId);
        const end = start + copiedRangeRef.current.rows.length - 1;
        const endRowId = editingRowIds[end];
        if (start < 0 || endRowId === undefined || !isLoadedCellRange(address.rowId, endRowId)) return;
      }
      const current = stateRef.current;
      // 시작 행이 지워졌으면 다음 행만 바꾸지 않는다.
      if (!current.rowIds.includes(address.rowId)) return;
      const clipboardState = getClipboardState(current);
      const next = copiedRangeRef.current
        ? pasteCominsCellRange(clipboardState, address, copiedRangeRef.current, editingRowIds)
        : pasteCominsCell(clipboardState, address, copiedCellRef.current);
      if (next !== clipboardState && isCurrentEdit(current)) commitState({ ...next, columns: current.columns });
    }
  };
  const getCellAddressFromElement = (cell: HTMLElement | null | undefined): CominsCellAddress | null => {
    const columnId = cell?.dataset.cominsCellColumnId;
    const dataIndex = cell?.dataset.cominsDataIndex === undefined ? NaN : Number(cell.dataset.cominsDataIndex);
    const rowId = Number.isInteger(dataIndex) ? rangeDragInputRef.current?.rowIds[dataIndex] : undefined;

    return cell?.closest("[data-comins-table-instance-id]") === tableRootRef.current && columnId && rowId !== undefined ? { columnId, rowId } : null;
  };
  const isCurrentCellRangeAnchor = (cell: HTMLTableCellElement, tableRoot: HTMLDivElement | null, address: CominsCellAddress) => {
    if (!tableRoot || tableRootRef.current !== tableRoot || !cell.isConnected || cell.dataset.disabled === "true") return false;

    const current = getCellAddressFromElement(cell);
    return current?.rowId === address.rowId && current.columnId === address.columnId;
  };
  const canBeginCellRangeDrag = (
    event: React.MouseEvent<HTMLTableCellElement>,
    address: CominsCellAddress,
    disabled: boolean,
  ) => {
    if (!cellSelection || disabled || event.defaultPrevented || event.button !== 0) {
      return false;
    }

    const target = event.target instanceof Element ? event.target : null;
    const control = target?.closest(
      'input, textarea, select, button, a[href], [contenteditable]:not([contenteditable="false"]), [tabindex]',
    );
    if (control && control !== event.currentTarget && event.currentTarget.contains(control)) {
      return false;
    }

    // Cell selection owns this gesture. A document text selection can otherwise
    // route the native copy event outside the focused Table.
    const cell = event.currentTarget;
    const tableRoot = tableRootRef.current;
    const previousGesture = activePointerGestureCleanupRef.current;
    event.preventDefault();
    cell.ownerDocument.getSelection()?.removeAllRanges();
    focusCominsElement(cell, { preventScroll: true });
    // Focus handlers can synchronously invalidate this selection start.
    if (activePointerGestureCleanupRef.current !== previousGesture ||
        !isCurrentCellRangeAnchor(cell, tableRoot, address)) {
      return false;
    }

    // Shift extends the existing Cell anchor in onClick; it must not start a drag.
    return !event.shiftKey;
  };
  const beginCellRangeDrag = (
    event: React.MouseEvent<HTMLTableCellElement>,
    address: CominsCellAddress,
    disabled: boolean,
  ) => {
    if (canBeginCellRangeDrag(event, address, disabled)) {
      rangeDragAnchorRef.current = address;
      rangeDragMovedRef.current = false;
    }
  };
  const isLoadedCellRange = (anchorId: CominsRowId, focusId: CominsRowId) =>
    isCominsLoadedCellRange(state.rowIds, viewportIndexById, anchorId, focusId);
  const getCellAddressFromPoint = (clientX: number, clientY: number): CominsCellAddress | null => {
    const cell = document
      .elementFromPoint(clientX, clientY)
      ?.closest<HTMLElement>("[data-comins-cell-column-id][data-comins-data-index]");
    return getCellAddressFromElement(cell);
  };
  const updateCellRangeDrag = (address: CominsCellAddress) => {
    const input = rangeDragInputRef.current;
    if (!input) {
      return;
    }

    const anchor = rangeDragAnchorRef.current;

    if (!anchor || !isCominsLoadedCellRange(input.rowIds, input.viewportIndexById, anchor.rowId, address.rowId)) {
      return;
    }

    if (!rangeDragMovedRef.current && anchor.rowId === address.rowId && anchor.columnId === address.columnId) {
      return;
    }

    if (!isCurrentRow(anchor.rowId) || !isCurrentRow(address.rowId)) return;

    rangeDragMovedRef.current = true;
    lastCellAnchorRef.current = anchor;
    commitState((current) => selectCellRange(current, { anchor, focus: address }));
  };
  const endCellRangeDrag = () => {
    rangeDragAnchorRef.current = null;
  };
  // 드래그를 끝낸 click만 무시한다. 다른 셀에서 놓으면 그 click은 셀에 오지 않아 다음 동작까지 표시가 남는다.
  const clearCellRangeDragClick = () => {
    rangeDragMovedRef.current = false;
  };
  const viewportRowIdsMatch = !viewportIndexById || state.getRowId === getRowId;
  // Cells can move the pointer in their layout effects, which run before the Table's.
  useInsertionEffect(() => {
    // A new Viewport slot mapping can commit before the core reconciles its row IDs.
    rangeDragInputRef.current = cellSelection && viewportRowIdsMatch
      ? { rowIds: state.rowIds, viewportIndexById }
      : null;
  }, [cellSelection, viewportRowIdsMatch, state.rowIds, viewportIndexById]);
  useCominsLayoutEffect(() => {
    const anchor = rangeDragAnchorRef.current;
    if (!anchor) return;

    const tableRoot = tableRootRef.current;
    const dataIndex = state.rowIds.indexOf(anchor.rowId);
    // A virtual cell may leave the DOM while its logical address stays selectable.
    const disabledCells = tableRoot?.querySelectorAll<HTMLElement>(
      `[data-comins-data-index="${dataIndex}"][data-disabled="true"]`,
    );
    const anchorDisabled = disabledCells && Array.from(disabledCells).some(cell =>
      cell.dataset.cominsCellColumnId === anchor.columnId &&
      cell.closest("[data-comins-table-instance-id]") === tableRoot,
    );
    if (cellSelection && selectionRowIds.includes(anchor.rowId) &&
        visibleColumns.some(column => column.id === anchor.columnId) && !anchorDisabled) {
      return;
    }

    endCellRangeDrag();
    rangeDragPointerCleanupRef.current?.();
  });
  const beginCellRangePointerDrag = (
    event: React.PointerEvent<HTMLTableCellElement>,
    address: CominsCellAddress,
    disabled: boolean,
  ) => {
    const cell = event.currentTarget;
    const tableRoot = tableRootRef.current;
    if (!canBeginCellRangeDrag(event, address, disabled)) {
      return;
    }

    const { attach, cleanup } = CominsLifetime.createCominsCellRangePointerGesture({
      ownerRef: gestureOwnerRef,
      activePointerGestureCleanupRef,
      rangeDragPointerCleanupRef,
      rangeDragAnchorRef,
    });

    if (!registerActivePointerGesture(cleanup)) return;
    if (!isCurrentCellRangeAnchor(cell, tableRoot, address)) {
      releaseActivePointerGesture(cleanup);
      return;
    }

    rangeDragAnchorRef.current = address;
    rangeDragMovedRef.current = false;
    rangeDragPointerCleanupRef.current = cleanup;
    attach();
  };
  /** 끌던 행을 현재 값으로 바꾼다. 화면이 아니라 전체 데이터에서 찾고, 사라졌으면 false를 돌려준다. */
  const refreshRowDragSource = (gesture: CominsRowDragGesture<TData>) => {
    const { row: previous, sourceRowId } = gesture;
    // NaN인 ID도 찾는다.
    const dataIndex = Object.is(state.rowIds[previous.dataIndex], sourceRowId)
      ? previous.dataIndex
      : state.rowIds.findIndex((rowId) => rowId === sourceRowId || Object.is(rowId, sourceRowId));
    const row = state.rows[dataIndex];

    if (row === undefined) return false;
    if (row !== previous.data || dataIndex !== previous.dataIndex || projectedDataIndexes[previous.index] !== dataIndex) {
      const visibleIndex = projectedDataIndexes.indexOf(dataIndex);
      // 화면에서 빠진 행은 마지막으로 보이던 위치를 유지한다.
      gesture.row = createEventRow({
        dataIndex, row, rowId: sourceRowId, visibleIndex: visibleIndex < 0 ? previous.index : visibleIndex,
      });
    }
    gesture.sourceGroupId = groupingActive && rowGrouping ? rowGrouping.getRowGroupId(row, dataIndex) : undefined;
    return true;
  };
  const resolveCrossTableRowTarget = (
    sourceRowId: CominsRowId,
    clientX: number,
    clientY: number,
  ): CominsCrossTableRowTarget | null => {
    const hit = getCrossTableTransferHit(clientX, clientY);

    if (!hit || !normalizedTableTransfer) {
      return null;
    }

    const sourceSnapshot = getRegisteredTransferSnapshot(normalizedTableTransfer.tableId);
    const sourceEndpoint = sourceSnapshot?.endpoint;
    const targetEndpoint = hit.snapshot.endpoint;
    const sourceGrouped = sourceEndpoint && isCominsGroupedTransferEndpoint(sourceEndpoint)
      ? sourceEndpoint
      : null;
    const targetGrouped = isCominsGroupedTransferEndpoint(targetEndpoint)
      ? targetEndpoint
      : null;
    const sourceDataIndex = sourceEndpoint?.data.findIndex(
      (row, dataIndex) => sourceEndpoint.getRowId(row, dataIndex) === sourceRowId,
    ) ?? -1;
    const sourceRow = sourceDataIndex >= 0 ? sourceEndpoint?.data[sourceDataIndex] : undefined;
    const rowElement = hit.element.closest<HTMLElement>("[data-comins-row-data-index]");
    const groupElement = hit.element.closest<HTMLElement>("[data-comins-group-index]");
    let marker = hit.snapshot.viewport ?? hit.root;
    let targetGroupId: CominsRowId | undefined;
    let targetRowId: CominsRowId | undefined;
    let structurallyValid =
      sourceRow !== undefined &&
      (sourceGrouped === null) === (targetGrouped === null);

    if (
      rowElement &&
      rowElement.closest<HTMLElement>("[data-comins-table-instance-id]") === hit.root
    ) {
      marker = rowElement;
      const targetDataIndex = Number(rowElement.dataset.cominsRowDataIndex);
      const targetRow = Number.isInteger(targetDataIndex)
        ? targetEndpoint.data[targetDataIndex]
        : undefined;

      if (targetRow === undefined) {
        structurallyValid = false;
      } else {
        targetRowId = targetEndpoint.getRowId(targetRow, targetDataIndex);
        targetGroupId = targetGrouped?.getRowGroupId(targetRow, targetDataIndex);
      }
    } else if (
      groupElement &&
      groupElement.closest<HTMLElement>("[data-comins-table-instance-id]") === hit.root
    ) {
      marker = groupElement;
      const targetGroupIndex = Number(groupElement.dataset.cominsGroupIndex);
      const targetGroup = targetGrouped && Number.isInteger(targetGroupIndex)
        ? targetGrouped.groups[targetGroupIndex]
        : undefined;

      if (!targetGrouped || targetGroup === undefined) {
        structurallyValid = false;
      } else {
        targetGroupId = targetGrouped.getGroupId(targetGroup);
      }
    } else if (targetGrouped) {
      structurallyValid = false;
    }

    if (structurallyValid && sourceGrouped && targetGrouped && sourceRow !== undefined) {
      const sourceGroupId = sourceGrouped.getRowGroupId(sourceRow, sourceDataIndex);

      structurallyValid =
        targetGroupId !== undefined &&
        targetGrouped.groups.some(
          (group) => targetGrouped.getGroupId(group) === targetGroupId,
        ) &&
        (sourceGroupId === targetGroupId || typeof targetGrouped.setRowGroupId === "function");
    }

    const intent: CominsTableTransferIntent<TData, TGroup> | null =
      structurallyValid && sourceRow !== undefined
        ? {
            kind: "row",
            row: sourceRow,
            sourceRowId,
            sourceTableId: sourceEndpoint!.tableId,
            targetGroupId,
            targetRowId,
            targetTableId: targetEndpoint.tableId,
          }
        : null;
    const valid = Boolean(intent) && (hit.snapshot.config.canTransfer?.(intent!) ?? true);

    // Consumer callbacks may retire or re-register an endpoint during hit resolution.
    if (!isCurrentCrossTableTransferHit(hit, marker)) return null;
    return {
      marker,
      tableId: hit.snapshot.endpoint.tableId,
      instanceId: hit.snapshot.instanceId,
      viewport: hit.snapshot.viewport,
      targetGroupId,
      targetRowId,
      valid,
    };
  };
  const updateRowDragTarget = (
    gesture: CominsRowDragGesture<TData>,
    clientX: number,
    clientY: number,
    pointerEvent: PointerEvent | null = gesture.lastPointerEvent,
  ) => {
    if (gesture.finished || !pointerEvent || domUpdatingRef.current) return;
    const { autoScroll, crossTableDropTarget, notifyTarget, row, setMoveState, sourceRowId, sourceTableId } = gesture;
    gesture.lastPointerEvent = pointerEvent;
    const updateRowTarget = (targetDataIndex: number) => {
      const targetRow = state.rows[targetDataIndex];
      const targetGroupId = groupingActive && rowGrouping && targetRow !== undefined
        ? rowGrouping.getRowGroupId(targetRow, targetDataIndex)
        : undefined;
      const sourceGroupId = groupingActive && rowGrouping
        ? rowGrouping.getRowGroupId(row.data, row.dataIndex)
        : undefined;
      const valid =
        targetGroupId === undefined ||
        sourceGroupId === targetGroupId ||
        (typeof rowGrouping?.setRowGroupId === "function" && typeof onChangeData === "function");

      const targetRowId = state.rowIds[targetDataIndex];
      setMoveState({ sourceRowId, targetDataIndex, targetGroupId, targetRowId, valid });
      autoScroll.update(containerRef.current, clientX, clientY, valid);
      notifyTarget(pointerEvent, {
        dataIndex: targetDataIndex,
        groupId: targetGroupId,
        rowId: targetRow === undefined ? undefined : targetRowId,
        tableId: sourceTableId,
        valid,
      });
    };
    const pointElement = document.elementFromPoint(clientX, clientY);
    const target = pointElement
      ?.closest<HTMLElement>("[data-comins-row-data-index], [data-comins-group-index]");
    const targetTableInstanceId = pointElement
      ?.closest<HTMLElement>("[data-comins-table-instance-id]")
      ?.dataset.cominsTableInstanceId;

    if (target && targetTableInstanceId === tableInstanceId) {
      crossTableDropTarget.clear();
      clearExternalDropMarker();

      if (target.dataset.cominsRowDataIndex !== undefined) {
        const targetDataIndex = Number(target.dataset.cominsRowDataIndex);

        if (!Number.isInteger(targetDataIndex)) {
          autoScroll.stop();
          setMoveState({ sourceRowId, valid: false });
          notifyTarget(pointerEvent, { tableId: sourceTableId, valid: false });
          return;
        }

        updateRowTarget(targetDataIndex);
        return;
      }

      const targetGroupIndex = Number(target.dataset.cominsGroupIndex);
      const targetGroupId = Number.isInteger(targetGroupIndex)
        ? orderedGroupModel?.groupIds[targetGroupIndex]
        : undefined;

      if (targetGroupId !== undefined && groupingActive && rowGrouping) {
        const sourceGroupId = rowGrouping.getRowGroupId(row.data, row.dataIndex);
        const valid =
          sourceGroupId === targetGroupId ||
          (typeof rowGrouping.setRowGroupId === "function" && typeof onChangeData === "function");

        setMoveState({ sourceRowId, targetGroupId, valid });
        autoScroll.update(containerRef.current, clientX, clientY, valid);
        notifyTarget(pointerEvent, {
          groupId: targetGroupId,
          tableId: sourceTableId,
          valid,
        });
      }
      return;
    }

    if (targetTableInstanceId === tableInstanceId) {
      crossTableDropTarget.clear();
      clearExternalDropMarker();
      const placeholderDataIndex = pointElement?.closest(".comins-row-move-placeholder")
        ? rowMoveStateRef.current?.targetDataIndex
        : undefined;
      if (placeholderDataIndex !== undefined) {
        // data가 바뀌었으면 자리표시는 같은 위치의 새 행을 가리킨다.
        updateRowTarget(placeholderDataIndex);
        return;
      }
      setMoveState({ sourceRowId, valid: false });
      autoScroll.update(containerRef.current, clientX, clientY, true);
      notifyTarget(pointerEvent, { tableId: sourceTableId, valid: false });
      return;
    }

    const resolvedCrossTarget = resolveCrossTableRowTarget(sourceRowId, clientX, clientY);
    if (gesture.finished) return;
    const crossTarget = crossTableDropTarget.set(resolvedCrossTarget);

    if (crossTarget) {
      gesture.lastPointerEvent = pointerEvent;
      setExternalDropMarker(crossTarget.marker, "row", crossTarget.valid);
      setMoveState({
        sourceRowId,
        targetGroupId: crossTarget.targetGroupId,
        targetTableId: crossTarget.tableId,
        valid: crossTarget.valid,
      });
      autoScroll.update(
        crossTarget.viewport,
        clientX,
        clientY,
        crossTarget.valid,
      );
      notifyTarget(pointerEvent, {
        groupId: crossTarget.targetGroupId,
        rowId: crossTarget.targetRowId,
        tableId: crossTarget.tableId,
        valid: crossTarget.valid,
      });
      return;
    }

    clearExternalDropMarker();
    autoScroll.stop();
    // Hit resolution can remove the event target before its registration is watched.
    gesture.lastPointerEvent = null;
    setMoveState({ sourceRowId, valid: false });
    notifyTarget(pointerEvent, { valid: false });
  };
  /** 옮긴 결과를 만드는 앱의 콜백이 두 표의 행이나 그룹을 바꿨으면 그 결과는 새 값을 덮어쓴다. 앱의 함수를 부르지 않는다. */
  const hasSameTransferRows = (...snapshots: CominsTableTransferRegistrationSnapshot<TData, TGroup>[]) =>
    snapshots.every(({ endpoint, instanceId }) => {
      const latest = getRegisteredTransferSnapshot(endpoint.tableId);
      if (!latest || latest.updating || latest.instanceId !== instanceId) return false;
      if (isCominsGroupedTransferEndpoint(endpoint) !== isCominsGroupedTransferEndpoint(latest.endpoint)) return false;
      const groups = isCominsGroupedTransferEndpoint(endpoint) ? endpoint.groups : [];
      const latestGroups = isCominsGroupedTransferEndpoint(latest.endpoint) ? latest.endpoint.groups : [];
      return hasSameCominsRows(endpoint.data, latest.endpoint.data, false) && hasSameCominsRows(groups, latestGroups, false);
    });
  /** 비교하려고 부른 앱의 함수가 표를 다시 그리면 이미 비교한 값도 믿을 수 없으므로, 비교할 때마다 행과 그 함수가 그대로인지 확인한다. */
  const isStableTransfer = (
    snapshots: CominsTableTransferRegistrationSnapshot<TData, TGroup>[],
    comparisons: (() => boolean)[],
  ) => {
    const getReaders = () => snapshots.flatMap(({ endpoint }) => {
      const latest = getRegisteredTransferSnapshot(endpoint.tableId)?.endpoint;
      return [latest?.getRowId, ...(latest && isCominsGroupedTransferEndpoint(latest) ? [latest.getGroupId, latest.getRowGroupId] : [])];
    });
    const readers = getReaders();
    const isStable = () => hasSameTransferRows(...snapshots) && hasSameCominsRows(readers, getReaders(), false);
    return comparisons.every(compare => isStable() && compare()) && isStable();
  };
  const compareTransferIdentities = (
    { endpoint }: CominsTableTransferRegistrationSnapshot<TData, TGroup>,
    result?: CominsTableTransferResult<TData, TGroup>["target"],
  ) => () => {
    const latest = getRegisteredTransferSnapshot(endpoint.tableId)!.endpoint;
    if (!result) return hasSameCominsTransferIdentities(endpoint, latest);
    return hasSameCominsTransferIdentities(endpoint, isCominsGroupedTransferEndpoint(latest)
      ? { ...latest, data: result.data, groups: result.groups ?? latest.groups }
      : { ...latest, data: result.data });
  };
  const isUnchangedTransfer = (...snapshots: CominsTableTransferRegistrationSnapshot<TData, TGroup>[]) =>
    isStableTransfer(snapshots, snapshots.map(snapshot => compareTransferIdentities(snapshot)));
  /** 옮긴 행도 대상 표의 최신 함수가 앞선 확인 때마다와 같은 ID와 그룹으로 읽어야 한다. */
  const isCurrentTransferResult = (
    { target }: CominsTableTransferResult<TData, TGroup>,
    source: CominsTableTransferRegistrationSnapshot<TData, TGroup>,
    ...targets: CominsTableTransferRegistrationSnapshot<TData, TGroup>[]
  ) => isStableTransfer([source, ...targets], [
    ...[source, ...targets].map(snapshot => compareTransferIdentities(snapshot)),
    ...targets.map(snapshot => compareTransferIdentities(snapshot, target)),
  ]);
  const dropDraggedRow = (
    { sourceGroupId, sourceRowId }: CominsRowDragGesture<TData>,
    moveState: CominsRowMoveState | null,
    crossTarget: CominsCrossTableRowTarget | null,
    upEvent: PointerEvent,
  ): [CominsRowDragResult, CominsRowDragReason] => {
    if (!moveState?.valid) {
      return ["rejected", "invalid-target"];
    }

    const { rowIds } = state, { rowIds: currentRowIds } = stateRef.current, { targetDataIndex } = moveState;
    // 화면과 표의 상태 중 한쪽에서만 사라진 행도 다른 표로 보내지 않는다.
    if (domUpdatingRef.current || !rowIds.includes(sourceRowId) || !currentRowIds.includes(sourceRowId)) {
      return ["rejected", "stale-target"];
    }

    if (moveState.targetTableId && crossTarget && normalizedTableTransfer) {
      const sourceSnapshot = getRegisteredTransferSnapshot(normalizedTableTransfer.tableId);
      let targetSnapshot = getRegisteredTransferSnapshot(moveState.targetTableId);

      if (
        !sourceSnapshot ||
        !targetSnapshot ||
        targetSnapshot.instanceId !== crossTarget.instanceId ||
        sourceSnapshot.updating ||
        targetSnapshot.updating
      ) {
        return ["rejected", "stale-target"];
      }

      const { data, getRowId: getSourceRowId } = sourceSnapshot.endpoint;
      const row = data.find((item, index) => getSourceRowId(item, index) === sourceRowId);
      // 마지막 onRowDrag나 canTransfer가 정책을 바꿨을 수 있다.
      if (row !== undefined && !(targetSnapshot.config.canTransfer?.({
        kind: "row",
        row,
        sourceRowId,
        sourceTableId: sourceSnapshot.endpoint.tableId,
        targetGroupId: crossTarget.targetGroupId,
        targetRowId: crossTarget.targetRowId,
        targetTableId: targetSnapshot.endpoint.tableId,
      }) ?? true)) {
        return ["rejected", "invalid-target"];
      }
      if (!isUnchangedTransfer(sourceSnapshot, targetSnapshot)) return ["rejected", "stale-target"];
      // 정책만 바꿨을 수도 있다. 옮긴 행의 소속은 바꾸기 전 함수와 비교한다.
      const checkedTarget = targetSnapshot;
      targetSnapshot = getRegisteredTransferSnapshot(moveState.targetTableId)!;

      const rejectedConflict: {
        conflict?: CominsTableTransferConflict<TData, TGroup>;
      } = {};
      const result = transferCominsRowBetweenTables({
        resolveConflict: (conflict) => {
          const policy = targetSnapshot.config.resolveConflict?.(conflict) === "overwrite"
            ? "overwrite"
            : "reject";

          if (policy === "reject" && rejectedConflict.conflict === undefined) {
            rejectedConflict.conflict = conflict;
          }

          return policy;
        },
        source: sourceSnapshot.endpoint,
        sourceRowId,
        target: targetSnapshot.endpoint,
        targetGroupId: crossTarget.targetGroupId,
        targetRowId: crossTarget.targetRowId,
      });

      if (result && !isCurrentTransferResult(result, sourceSnapshot, checkedTarget, targetSnapshot)) return ["rejected", "stale-target"];
      if (result && publishCrossTableTransfer(result, targetSnapshot.instanceId, "row", sourceRowId)) {
        return ["moved", "drop"];
      }
      if (rejectedConflict.conflict) {
        const rejection: CominsTableTransferRejection<TData, TGroup> = Object.freeze({
          conflict: rejectedConflict.conflict,
          kind: "row",
          reason: "duplicate-id",
          sourceTableId: sourceSnapshot.endpoint.tableId,
          targetTableId: targetSnapshot.endpoint.tableId,
        });

        showTransferRejectionFeedback(
          rejection,
          targetSnapshot,
          upEvent.clientX,
          upEvent.clientY,
        );
        emitCominsTableTransferRejected(normalizedTableTransfer.coordinator, rejection);
        return ["rejected", "duplicate-id"];
      }
      return ["rejected", "stale-target"];
    }

    // 새 data를 받는 중이면 이전 행으로 덮어쓰거나, 사용자가 고른 위치와 실제 위치가 다를 수 있다.
    if (
      rowsPendingRef.current ||
      (stateInputRef.current.data !== effectiveData && stateRef.current.rows !== effectiveData) ||
      (targetDataIndex !== undefined && !Object.is(moveState.targetRowId, currentRowIds[targetDataIndex]))
    ) {
      return ["rejected", "stale-target"];
    }

    if (groupingActive && rowGrouping && moveState.targetGroupId !== undefined) {
      if (!hasRowGroup(moveState.targetGroupId)) return ["rejected", "stale-target"];
      const current = stateRef.current;
      const next = moveCominsRowToGroup(current, {
        getRowGroupId: rowGrouping.getRowGroupId,
        setRowGroupId: rowGrouping.setRowGroupId,
        sourceRowId,
        targetGroupId: moveState.targetGroupId,
        targetRowId: moveState.targetDataIndex === undefined
          ? undefined
          : current.rowIds[moveState.targetDataIndex],
      });
      // setRowGroupId가 행 배열은 두고 대상 그룹이나 행의 소속만 바꿨을 수도 있다.
      const latest = gestureOwnerRef.current;
      if (!isCurrentEdit(current) || !latest?.hasRowGroup(moveState.targetGroupId) ||
          !latest.keepsRowGroups(rowGrouping.getRowGroupId, current.rows) ||
          !latest.keepsRowGroups(rowGrouping.getRowGroupId, next.rows)) return ["rejected", "stale-target"];
      const changed =
        current.rows.length !== next.rows.length ||
        current.rows.some((currentRow, index) => currentRow !== next.rows[index]);

      if (
        sourceGroupId !== moveState.targetGroupId &&
        !expandedGroupIdSet.has(moveState.targetGroupId)
      ) {
        pendingGroupDisclosureFocusRef.current = moveState.targetGroupId;
      }

      if (changed && virtualized) pendingRowMoveScrollTopRef.current = containerRef.current?.scrollTop ?? null;
      commitState(next);
      return [changed ? "moved" : "cancelled", changed ? "drop" : "unchanged"];
    }

    if (moveState.targetDataIndex !== undefined) {
      const current = stateRef.current;
      const next = moveCominsRow(current, sourceRowId, moveState.targetDataIndex);
      const changed =
        current.rows.length !== next.rows.length ||
        current.rows.some((currentRow, index) => currentRow !== next.rows[index]);

      if (changed && virtualized) pendingRowMoveScrollTopRef.current = containerRef.current?.scrollTop ?? null;
      commitState(next);
      return [changed ? "moved" : "cancelled", changed ? "drop" : "unchanged"];
    }

    return ["rejected", "invalid-target"];
  };
  const beginRowHandlePointerDrag = (
    event: React.PointerEvent<HTMLElement>,
    entry: VisibleRowEntry<TData>,
    disabled: boolean,
    draggable: boolean,
  ) => {
    const tableRoot = tableRootRef.current;
    if (disabled || !draggable || event.button !== 0 || !tableRoot) {
      return;
    }

    const handle = event.currentTarget;
    const sourceIdentity = getCominsTransferIdentity(entry.rowId);
    const isCurrentRowDragSource = () => {
      if (tableRootRef.current !== tableRoot || !handle.isConnected ||
          handle.closest("[data-comins-table-instance-id]") !== tableRoot) return false;

      const row = handle.closest<HTMLElement>("[data-comins-row-data-index]");
      if (row?.dataset.cominsTransferRowId !== sourceIdentity ||
          row.dataset.rowDraggable !== "true" || row.dataset.disabled === "true") return false;

      // Controlled data reconciliation can update the row IDs before the DOM follows.
      const rowIds = stateRef.current.rowIds;
      return rowIds[Number(row.dataset.cominsRowDataIndex)] === entry.rowId || rowIds.includes(entry.rowId);
    };
    const previousGesture = activePointerGestureCleanupRef.current;
    const sourceGroupId = groupingActive && rowGrouping
      ? rowGrouping.getRowGroupId(entry.row, entry.dataIndex)
      : undefined;
    const sourceTableId = normalizedTableTransfer?.tableId;
    const row = createEventRow(entry);

    const allowed = onBeforeRowDrag?.({ event, row, sourceGroupId, sourceTableId });
    if (activePointerGestureCleanupRef.current !== previousGesture || !isCurrentRowDragSource()) {
      event.stopPropagation();
      return;
    }
    if (allowed === false) return;

    event.preventDefault();
    event.stopPropagation();

    const { attach, cleanup } = CominsLifetime.createCominsRowDragGesture({
      ownerRef: gestureOwnerRef,
      commitRef: gestureCommitRef,
      activePointerGestureCleanupRef,
      rowMoveStateRef,
      setRowMoveState,
      source: { row, sourceGroupId, sourceRowId: entry.rowId, sourceTableId },
    });

    if (!registerActivePointerGesture(cleanup)) return;
    if (!isCurrentRowDragSource()) {
      releaseActivePointerGesture(cleanup);
      return;
    }
    attach(event.nativeEvent);
  };
  const hasRowGroup = (groupId: CominsRowId) => orderedGroupModel?.groupsById.has(groupId) === true;
  const keepsRowGroups = (getRowGroupId: (row: TData, dataIndex: number) => CominsRowId, rows: readonly TData[]) =>
    rowGrouping?.getRowGroupId === getRowGroupId ||
    rows.every((row, index) => Object.is(rowGrouping?.getRowGroupId(row, index), getRowGroupId(row, index)));
  const resolveCrossTableGroupTarget = (
    sourceGroupId: CominsRowId,
    clientX: number,
    clientY: number,
  ): CominsCrossTableGroupTarget | null => {
    const hit = getCrossTableTransferHit(clientX, clientY);

    if (!hit || !normalizedTableTransfer) {
      return null;
    }

    const sourceSnapshot = getRegisteredTransferSnapshot(normalizedTableTransfer.tableId);
    const sourceEndpoint = sourceSnapshot?.endpoint;
    const sourceGrouped = sourceEndpoint && isCominsGroupedTransferEndpoint(sourceEndpoint)
      ? sourceEndpoint
      : null;
    const targetGrouped = isCominsGroupedTransferEndpoint(hit.snapshot.endpoint)
      ? hit.snapshot.endpoint
      : null;
    const sourceGroupIndex = sourceGrouped?.groups.findIndex(
      (group) => sourceGrouped.getGroupId(group) === sourceGroupId,
    ) ?? -1;
    const sourceGroup = sourceGroupIndex >= 0
      ? sourceGrouped?.groups[sourceGroupIndex]
      : undefined;
    const groupElement = hit.element.closest<HTMLElement>("[data-comins-group-index]");
    let marker = hit.snapshot.viewport ?? hit.root;
    let position: "after" | "append" | "before" = "append";
    let targetGroupId: CominsRowId | undefined;
    let structurallyValid = Boolean(sourceGrouped && targetGrouped && sourceGroup !== undefined);

    if (
      groupElement &&
      groupElement.closest<HTMLElement>("[data-comins-table-instance-id]") === hit.root
    ) {
      marker = groupElement;
      const targetGroupIndex = Number(groupElement.dataset.cominsGroupIndex);
      const targetGroup = targetGrouped && Number.isInteger(targetGroupIndex)
        ? targetGrouped.groups[targetGroupIndex]
        : undefined;

      if (targetGroup === undefined) {
        structurallyValid = false;
      } else {
        targetGroupId = targetGrouped!.getGroupId(targetGroup);
        const bounds = getCominsElementRect(groupElement);
        position = clientY >= bounds.top + bounds.height / 2 ? "after" : "before";
      }
    } else if (!targetGrouped || targetGrouped.groups.length > 0) {
      structurallyValid = false;
    }

    const intent: CominsTableTransferIntent<TData, TGroup> | null =
      structurallyValid && sourceGrouped && sourceGroup !== undefined
        ? {
            group: sourceGroup,
            kind: "group",
            rows: sourceGrouped.data.filter(
              (row, dataIndex) =>
                sourceGrouped.getRowGroupId(row, dataIndex) === sourceGroupId,
            ),
            sourceGroupId,
            sourceTableId: sourceGrouped.tableId,
            targetGroupId,
            targetTableId: hit.snapshot.endpoint.tableId,
          }
        : null;
    const valid = Boolean(intent) && (hit.snapshot.config.canTransfer?.(intent!) ?? true);

    // Consumer callbacks may retire or re-register an endpoint during hit resolution.
    if (!isCurrentCrossTableTransferHit(hit, marker)) return null;
    return {
      marker,
      tableId: hit.snapshot.endpoint.tableId,
      instanceId: hit.snapshot.instanceId,
      viewport: hit.snapshot.viewport,
      position,
      targetGroupId,
      valid,
    };
  };
  const updateRowGroupDragTarget = (gesture: CominsRowGroupDragGesture, clientX: number, clientY: number) => {
    if (gesture.finished || domUpdatingRef.current) return;
    const { autoScroll, crossTableDropTarget, setMoveState, sourceGroupId } = gesture;
    const onChangeGroups = rowGrouping?.onChangeGroups;
    const pointElement = document.elementFromPoint(clientX, clientY);
    const targetRow = pointElement?.closest<HTMLElement>("[data-comins-group-index]");
    const targetTableInstanceId = pointElement
      ?.closest<HTMLElement>("[data-comins-table-instance-id]")
      ?.dataset.cominsTableInstanceId;

    if (targetRow && targetTableInstanceId === tableInstanceId) {
      crossTableDropTarget.clear();
      clearExternalDropMarker();

      if (typeof onChangeGroups !== "function") {
        autoScroll.stop();
        setMoveState(null);
        return;
      }

      const targetGroupIndex = Number(targetRow.dataset.cominsGroupIndex);
      const targetGroupId = Number.isInteger(targetGroupIndex)
        ? orderedGroupModel?.groupIds[targetGroupIndex]
        : undefined;

      if (targetGroupId === undefined) {
        autoScroll.stop();
        setMoveState(null);
        return;
      }

      const bounds = getCominsElementRect(targetRow);
      const position = clientY >= bounds.top + bounds.height / 2 ? "after" : "before";

      setMoveState({ position, sourceGroupId, targetGroupId });
      autoScroll.update(containerRef.current, clientX, clientY, true);
      return;
    }

    if (targetTableInstanceId === tableInstanceId) {
      crossTableDropTarget.clear();
      clearExternalDropMarker();
      setMoveState(null);
      autoScroll.update(containerRef.current, clientX, clientY, typeof onChangeGroups === "function");
      return;
    }

    const resolvedCrossTarget = resolveCrossTableGroupTarget(sourceGroupId, clientX, clientY);
    if (gesture.finished) return;
    const crossTarget = crossTableDropTarget.set(resolvedCrossTarget);

    if (crossTarget) {
      setExternalDropMarker(
        crossTarget.marker,
        "group",
        crossTarget.valid,
        crossTarget.position,
      );
      setMoveState({
        position: crossTarget.position,
        sourceGroupId,
        targetGroupId: crossTarget.targetGroupId,
        targetTableId: crossTarget.tableId,
      });
      autoScroll.update(
        crossTarget.viewport,
        clientX,
        clientY,
        crossTarget.valid,
      );
      return;
    }

    clearExternalDropMarker();
    autoScroll.stop();
    setMoveState(null);
  };
  /** 마지막으로 확인한 뒤 canTransfer나 앱의 콜백이 정책을 바꿨을 수 있어 드롭할 때 다시 확인한다. */
  const isGroupTransferAllowed = (
    source: CominsTableTransferRegistrationSnapshot<TData, TGroup>["endpoint"],
    { config, endpoint }: CominsTableTransferRegistrationSnapshot<TData, TGroup>,
    sourceGroupId: CominsRowId,
    targetGroupId: CominsRowId | undefined,
  ) => {
    if (!config.canTransfer || !isCominsGroupedTransferEndpoint(source)) return true;
    const group = source.groups.find((item) => source.getGroupId(item) === sourceGroupId);
    return group === undefined || config.canTransfer({
      group,
      kind: "group",
      rows: source.data.filter((row, dataIndex) => source.getRowGroupId(row, dataIndex) === sourceGroupId),
      sourceGroupId,
      sourceTableId: source.tableId,
      targetGroupId,
      targetTableId: endpoint.tableId,
    });
  };
  const dropRowGroup = (
    sourceGroupId: CominsRowId,
    moveState: CominsRowGroupMoveState | null,
    crossTarget: CominsCrossTableGroupTarget | null,
    upEvent: PointerEvent,
  ) => {
    if (domUpdatingRef.current) return;
    if (
      moveState?.targetTableId &&
      crossTarget?.valid &&
      normalizedTableTransfer
    ) {
      const sourceSnapshot = getRegisteredTransferSnapshot(normalizedTableTransfer.tableId);
      let targetSnapshot = getRegisteredTransferSnapshot(moveState.targetTableId);

      if (
        !sourceSnapshot ||
        !targetSnapshot ||
        targetSnapshot.instanceId !== crossTarget.instanceId ||
        sourceSnapshot.updating ||
        targetSnapshot.updating
      ) {
        return;
      }
      if (!isGroupTransferAllowed(sourceSnapshot.endpoint, targetSnapshot, sourceGroupId, crossTarget.targetGroupId)) return;
      if (!isUnchangedTransfer(sourceSnapshot, targetSnapshot)) return;
      // 정책만 바꿨을 수도 있다. 옮긴 행의 소속은 바꾸기 전 함수와 비교한다.
      const checkedTarget = targetSnapshot;
      targetSnapshot = getRegisteredTransferSnapshot(moveState.targetTableId)!;

      const rejectedConflict: {
        conflict?: CominsTableTransferConflict<TData, TGroup>;
      } = {};
      const result = transferCominsGroupBetweenTables({
        position: crossTarget.position,
        resolveConflict: (conflict) => {
          const policy = targetSnapshot.config.resolveConflict?.(conflict) === "overwrite"
            ? "overwrite"
            : "reject";

          if (policy === "reject" && rejectedConflict.conflict === undefined) {
            rejectedConflict.conflict = conflict;
          }

          return policy;
        },
        source: sourceSnapshot.endpoint,
        sourceGroupId,
        target: targetSnapshot.endpoint,
        targetGroupId: crossTarget.targetGroupId,
      });

      if (result) {
        if (!isCurrentTransferResult(result, sourceSnapshot, checkedTarget, targetSnapshot)) return;
        publishCrossTableTransfer(result, targetSnapshot.instanceId, "group", sourceGroupId);
      } else if (rejectedConflict.conflict) {
        const rejection: CominsTableTransferRejection<TData, TGroup> = Object.freeze({
          conflict: rejectedConflict.conflict,
          kind: "group",
          reason: "duplicate-id",
          sourceTableId: sourceSnapshot.endpoint.tableId,
          targetTableId: targetSnapshot.endpoint.tableId,
        });

        showTransferRejectionFeedback(
          rejection,
          targetSnapshot,
          upEvent.clientX,
          upEvent.clientY,
        );
        emitCominsTableTransferRejected(normalizedTableTransfer.coordinator, rejection);
      }
      return;
    }

    // 다른 표가 거부한 대상의 그룹 ID로 이 표의 순서를 바꾸지 않는다.
    if (
      !rowGrouping ||
      !moveState ||
      moveState.targetTableId ||
      moveState.position === "append" ||
      moveState.targetGroupId === undefined ||
      moveState.sourceGroupId === moveState.targetGroupId
    ) {
      return;
    }

    const { groups: currentGroups, onChangeGroups } = rowGrouping;
    const fromIndex = currentGroups.findIndex(
      (group) => rowGrouping.getGroupId(group) === moveState.sourceGroupId,
    );
    const nextGroups = moveCominsRowGroup({
      getGroupId: rowGrouping.getGroupId,
      groups: currentGroups,
      position: moveState.position,
      sourceGroupId: moveState.sourceGroupId,
      targetGroupId: moveState.targetGroupId,
    });
    const toIndex = nextGroups.findIndex(
      (group) => rowGrouping.getGroupId(group) === moveState.sourceGroupId,
    );
    const changed =
      fromIndex >= 0 &&
      toIndex >= 0 &&
      currentGroups.some((group, index) => group !== nextGroups[index]);

    if (changed) {
      onChangeGroups?.(nextGroups, {
        fromIndex,
        groupId: moveState.sourceGroupId,
        reason: "move",
        targetGroupId: moveState.targetGroupId,
        toIndex,
      });
    }
  };
  const canDragRowGroup = (groupId: CominsRowId) =>
    Boolean(rowGrouping?.groupDraggable) &&
    (typeof rowGrouping?.onChangeGroups === "function" || Boolean(normalizedTableTransfer)) &&
    hasRowGroup(groupId);
  const beginRowGroupHandlePointerDrag = (
    event: React.PointerEvent<HTMLElement>,
    sourceGroupId: CominsRowId,
  ) => {
    if (event.button !== 0 || !canDragRowGroup(sourceGroupId)) return;

    event.preventDefault();
    event.stopPropagation();

    const { attach, cleanup } = CominsLifetime.createCominsRowGroupDragGesture({
      ownerRef: gestureOwnerRef,
      commitRef: gestureCommitRef,
      activePointerGestureCleanupRef,
      rowGroupMoveStateRef,
      setRowGroupMoveState,
      sourceGroupId,
    });

    if (!registerActivePointerGesture(cleanup)) return;
    // 앞선 제스처를 취소하는 콜백이 그룹이나 설정을 바꿨을 수 있다.
    if (gestureOwnerRef.current?.canDragRowGroup(sourceGroupId) !== true) {
      releaseActivePointerGesture(cleanup);
      return;
    }
    attach();
  };
  const movingColumn = movingColumnId
    ? visibleColumns.find((visibleColumn) => visibleColumn.id === movingColumnId)
    : undefined;
  const movingGroup = movingGroupId ? state.columnGroups.find((group) => group.id === movingGroupId) : undefined;
  const movingHeaderLabel = movingColumn
    ? getCominsColumnPlaceholderText(movingColumn.label, movingColumn.id)
    : movingGroup
      ? getCominsColumnPlaceholderText(movingGroup.label, movingGroup.id)
      : undefined;

  const changeColumnFilterRule = (columnId: string, nextRule: CominsColumnFilterRule | null) => {
    const filtering = columnFiltering;
    const onChangeModel = filtering?.onChangeModel;

    if (!filtering || typeof onChangeModel !== "function") {
      return;
    }

    const currentModel = Array.isArray(filtering.model) ? filtering.model : [];
    const currentIndex = currentModel.findIndex((rule) => rule?.columnId === columnId);
    const nextModel = currentModel.filter((rule) => rule?.columnId !== columnId);

    if (nextRule) {
      nextModel.splice(currentIndex < 0 ? nextModel.length : currentIndex, 0, nextRule);
    }

    onChangeModel(nextModel);
  };


  const requestInfiniteLoadIfNeeded = (bodyViewport: HTMLDivElement) => {
    if (groupingRequested || filteringRequested) {
      return;
    }

    if (lazyLoad) {
      if (!onLazyLoad || lazyLoadingReasonRef.current) {
        return;
      }

      const remainingScroll = bodyViewport.scrollHeight - bodyViewport.scrollTop - bodyViewport.clientHeight;

      if (remainingScroll <= resolvedLazyLoadThreshold) {
        requestLazyLoad("scroll");
      }

      return;
    }

    if (!infiniteScroll || !hasMoreRows || loadingMore || !onLoadMore) {
      return;
    }

    const safeThreshold = Math.max(0, infiniteScrollThreshold);
    const remainingScroll = bodyViewport.scrollHeight - bodyViewport.scrollTop - bodyViewport.clientHeight;

    if (remainingScroll > safeThreshold) {
      return;
    }

    const currentRowCount = stateRef.current.rows.length;

    if (lastLoadMoreRowCountRef.current === currentRowCount) {
      return;
    }

    lastLoadMoreRowCountRef.current = currentRowCount;
    onLoadMore();
  };
  const syncHorizontalScrollLeft = (requestedScrollLeft: number) => {
    const scrollContainers = [
      headerRef.current,
      containerRef.current,
      footerRef.current,
      horizontalScrollbarRef.current,
    ].filter((element): element is HTMLDivElement => element !== null);
    const sharedMaxScrollLeft = scrollContainers.reduce(
      (current, element) => Math.min(current, Math.max(0, element.scrollWidth - element.clientWidth)),
      Number.POSITIVE_INFINITY,
    );
    const nextScrollLeft = Math.min(
      Number.isFinite(sharedMaxScrollLeft) ? sharedMaxScrollLeft : 0,
      Math.max(0, requestedScrollLeft),
    );

    synchronizedScrollLeftRef.current = nextScrollLeft;

    for (const element of scrollContainers) {
      if (Math.abs(element.scrollLeft - nextScrollLeft) > 0.5) {
        setCominsScrollLeft(element, nextScrollLeft);
      }
    }

    return nextScrollLeft;
  };
  const handleBodyScroll = (event: React.UIEvent<HTMLDivElement>) => {
    const bodyViewport = event.currentTarget;
    const activeAnchorTransaction =
      logicalAnchorTransactionRef.current;
    const pendingDetailAnchor = pendingDetailAnchorRef.current;

    const overlay = resolvedLoading ? bodyViewport.querySelector<HTMLElement>(".comins-table__loading-overlay") : null;
    if (overlay) overlay.style.transform = `translate(${bodyViewport.scrollLeft}px, ${bodyViewport.scrollTop}px)`;
    if (
      pendingDetailAnchor?.status === "pending" &&
      Math.abs(
        bodyViewport.scrollTop -
          pendingDetailAnchor.previousPhysicalScrollTop,
      ) > 0.5
    ) {
      pendingDetailAnchorRef.current = {
        ...pendingDetailAnchor,
        status: "cancelled",
      };
    }
    if (
      activeAnchorTransaction &&
      Math.abs(
        bodyViewport.scrollTop -
          activeAnchorTransaction.actualPhysical,
      ) > 0.5
    ) {
      logicalAnchorTransactionRef.current = null;
      setLogicalAnchorTransaction(null);
    }
    requestInfiniteLoadIfNeeded(bodyViewport);

    if (scrollCommitTimeoutRef.current !== null) {
      window.clearTimeout(scrollCommitTimeoutRef.current);
      scrollCommitTimeoutRef.current = null;
    }

    if (virtualized && scrollFrameRef.current === null) {
      scrollFrameRef.current = window.requestAnimationFrame(() => {
        scrollFrameRef.current = null;
        const nextScrollTop = containerRef.current?.scrollTop;
        if (nextScrollTop !== undefined && Math.abs(requestedScrollTopRef.current - nextScrollTop) > 0.5) {
          requestScrollTop(nextScrollTop);
        }
      });
    }

    if (Math.abs(bodyViewport.scrollLeft - synchronizedScrollLeftRef.current) > 0.5) {
      syncHorizontalScrollLeft(bodyViewport.scrollLeft);
    }
  };
  const handleBodyWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    if (!hasHorizontalOverflow || !horizontalScrollbarRef.current) {
      return;
    }

    const rawDelta = Math.abs(event.deltaX) > 0.01
      ? event.deltaX
      : event.shiftKey
        ? event.deltaY
        : 0;

    if (Math.abs(rawDelta) <= 0.01) {
      return;
    }

    const deltaScale = event.deltaMode === WheelEvent.DOM_DELTA_LINE
      ? 16
      : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
        ? Math.max(1, event.currentTarget.clientWidth)
        : 1;
    const previousScrollLeft = horizontalScrollbarRef.current.scrollLeft;
    const nextScrollLeft = syncHorizontalScrollLeft(previousScrollLeft + rawDelta * deltaScale);

    if (event.shiftKey && Math.abs(nextScrollLeft - previousScrollLeft) > 0.5) {
      event.preventDefault();
    }
  };

  const editingRowIds = useMemo(() => {
    return virtualized || groupingActive ? selectionRowIds : selectionRowIds.slice(pageStartIndex, pageStartIndex + pageSize);
  }, [selectionRowIds, virtualized, groupingActive, pageStartIndex, pageSize]);
  const editingColumnIds = useMemo(() => visibleColumns.map(column => column.id), [visibleColumns]);
  const editingEnabled = cellSelection && Boolean(onChangeData) && !resolvedLoading && !resolvedLoadingMore;
  const reportClipboardError = (error: unknown) => onClipboardError?.(error instanceof Error ? error : new Error("Cell editing failed."));
  const canEditRange = (range: CominsCellRange) => isLoadedCellRange(range.anchor.rowId, range.focus.rowId);
  const cellFill = CominsLifetime.useCominsCellFill({
    enabled: fillHandle && editingEnabled, state, rowIds: editingRowIds, columnIds: editingColumnIds,
    root: tableRootRef, viewport: containerRef, addressAtPoint: getCellAddressFromPoint,
    canUseRange: canEditRange, registerGesture: registerActivePointerGesture,
    releaseGesture: cleanup => { if (activePointerGestureCleanupRef.current === cleanup) activePointerGestureCleanupRef.current = null; },
    scrollHorizontal: delta => syncHorizontalScrollLeft((horizontalScrollbarRef.current?.scrollLeft ?? 0) + delta),
    onFill: (source, target) => {
      if (rowsPendingRef.current || hasRemovedColumn() || !canEditRange(source) || !canEditRange(target)) return false;
      try {
        const current = stateRef.current, clipboardState = getClipboardState(current);
        const next = fillCominsCellRange(clipboardState, { source, target }, editingRowIds);
        if (next === clipboardState || !isCurrentEdit(current)) return false;
        commitState({ ...next, columns: current.columns });
        return true;
      } catch (error) { reportClipboardError(error); return false; }
    },
  });
  const handleExternalPaste = (event: React.ClipboardEvent<HTMLDivElement>) => {
    if (!clipboardPaste || !editingEnabled || isNativeEditor(event.target) || event.defaultPrevented) return;
    const element = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-comins-cell-column-id]") : null;
    if (!element || element.closest("[data-comins-table-instance-id]") !== tableRootRef.current) return;
    event.preventDefault(); event.stopPropagation();
    if (rowsPendingRef.current || hasRemovedColumn()) return;
    const current = stateRef.current;
    // The cell on screen can still show the previous row order.
    let target = { rowId: state.rowIds[Number(element.dataset.cominsDataIndex)]!, columnId: element.dataset.cominsCellColumnId! };
    if (current.selection.range) {
      const { anchor, focus } = current.selection.range;
      const firstRow = Math.min(editingRowIds.indexOf(anchor.rowId), editingRowIds.indexOf(focus.rowId));
      const firstColumn = Math.min(editingColumnIds.indexOf(anchor.columnId), editingColumnIds.indexOf(focus.columnId));
      if (firstRow >= 0 && firstColumn >= 0) target = { rowId: editingRowIds[firstRow]!, columnId: editingColumnIds[firstColumn]! };
    }
    // 붙여넣기를 시작할 행이 지워졌으면 아래 행만 바꾸지 않는다.
    if (!current.rowIds.includes(target.rowId)) return;
    try {
      const text = readCominsClipboardEvent(event.clipboardData);
      if (text === null) return;
      const matrix = parseCominsClipboardText(text);
      const start = editingRowIds.indexOf(target.rowId), end = Math.min(editingRowIds.length - 1, start + matrix.length - 1);
      if (viewportContext) {
        const absolute = viewportIndexById?.get(target.rowId);
        const expected = Math.min(matrix.length, viewportContext.data.rowCount - (absolute ?? 0));
        if (start < 0 || end - start + 1 !== expected || !isLoadedCellRange(target.rowId, editingRowIds[end]!)) throw new Error("Paste requires a contiguous loaded Viewport range.");
      }
      const clipboardState = getClipboardState(current);
      const next = pasteCominsText(clipboardState, target, text, editingRowIds);
      if (next !== clipboardState && isCurrentEdit(current)) commitState({ ...next, columns: current.columns });
    } catch (error) { reportClipboardError(error); }
  };

  // 이 표의 마지막 layout effect다. 새 동작이 게시된 뒤 끌던 행이나 그룹이 남아 있는지 확인한다.
  useCominsLayoutEffect(() => {
    gestureCommitRef.current?.();
  });

  // Header render callbacks precede body callbacks in the public render pass.
  const renderedHeaderRows = renderedHeaderVisible ? renderCominsHeaderRows({
    columnMoveTarget,
    movingGroupId,
    state: { columns: state.columns, columnState: state.columnState, columnGroupState: state.columnGroupState, sortModel: state.sortModel },
    visibleColumns,
    getPinnedColumnAttributes,
    getCominsColumnPlaceholderText,
    showColumnMoveHandle,
    COMINS_COLUMN_PLACEHOLDER_INTERACTION_PROPS,
    beginGroupPointerInteraction,
    resizingColumnId,
    headerRef,
    stateRef,
    columnPinningBlocks,
    columnPinning,
    containerWidth,
    setResizingColumnId,
    gestureOwnerRef,
    activePointerGestureCleanupRef,
    registerActivePointerGesture,
    movingGroup,
    movingColumnId,
    createHeaderComponentPayload,
    headerRendererBodyRef,
    renderedHeaderRendererBodies: null,
    renderCominsComponentSlots,
    filteringRequested,
    normalizedColumnFilterById,
    consumeSuppressedSortClick,
    activateHeaderSort,
    beginHeaderPointerInteraction,
    filterSourceRows,
    columnFiltering,
    tableRootRef,
    changeColumnFilterRule,
  }, headerRows) : null;

  let renderedBodyRows: React.ReactNode[];
  {
    const skeletonRows: React.ReactNode[] | null = shouldRenderSkeleton
      ? Array.from({ length: resolvedSkeletonRowCount }).map((_, skeletonIndex) => (
          <tr
            aria-hidden="true"
            className="comins-table__tr comins-table__skeleton-row"
            data-comins-row-parity={skeletonIndex % 2 === 0 ? "even" : "odd"}
            data-testid="loading-skeleton-row"
            key={`loading-skeleton-${skeletonIndex}`}
            style={{ height: rowHeight }}
          >
            {visibleColumns.length > 0 ? (
              visibleColumns.map((column) => {
                const pinnedColumn = getPinnedColumnAttributes(column.id);

                return (
                  <td
                    className="comins-table__td comins-table__skeleton-cell px-3 py-2"
                    data-comins-pin-boundary={pinnedColumn.boundary ? "true" : undefined}
                    data-comins-pinned={pinnedColumn.pinned}
                    data-testid={`loading-skeleton-cell-${skeletonIndex}-${column.id}`}
                    key={column.id}
                    style={{ height: rowHeight, ...pinnedColumn.style }}
                  >
                    <span className="comins-table__skeleton-block" />
                  </td>
                );
              })
            ) : (
              <td className="comins-table__td comins-table__skeleton-cell px-3 py-2">
                <span className="comins-table__skeleton-block" />
              </td>
            )}
          </tr>
        ))
      : null;
    const emptyRow = shouldRenderEmpty ? (
      <tr key="empty-state" className="comins-table__tr comins-table__empty-state-row" style={{ height: rowHeight }}>
        <td className="comins-table__td comins-table__empty-state-cell" colSpan={Math.max(1, visibleColumns.length)}>
          <div data-testid="data-table-empty-state" className="comins-table__empty-state">
            {emptyContent?.render ? resolveDefaultRender(emptyContent.render(), "표시할 데이터가 없습니다.") : emptyComponent ?? "표시할 데이터가 없습니다."}
          </div>
        </td>
      </tr>
    ) : null;
    const dataRows = renderCominsBodyRows<TData, TGroup>({
      helpers: bodyRenderHelpers,
      state,
      rowWindow,
      orderedGroupModel,
      expandedGroupIdSet,
      lastProjectionSlotKey: fixedVirtualRows
        ? (selectionRowIds.length ? getCominsDataSlotKey(selectionRowIds.at(-1)!) : undefined)
        : fullProjectionSlots.at(-1)?.key,
      rangeMembership,
      containerHeight,
      virtualized,
      emptyFillerHeight,
      rowGrouping,
      normalizedTableTransfer,
      rowGroupMoveState,
      rowMoveState,
      rowHeight,
      visibleColumns,
      beginRowGroupHandlePointerDrag,
      toggleRowGroup,
      groupDisclosureElementsRef,
      viewportContext,
      getPinnedColumnAttributes,
      retryViewport,
      effectiveRowProps,
      selectedRowIdSet,
      rowDetailEnabled,
      isRowExpandable,
      effectiveExpandedRowIdSet,
      rowDetailIdPrefix: tableInstanceId,
      registerDetailElement,
      treeContext,
      rowSelectionOnClick,
      selectRowFromInteraction,
      onClickRow,
      commitState,
      stateRef,
      acceptsRowChanges,
      isCurrentRow,
      lastRowAnchorRef,
      onContextMenuRow,
      onDoubleClickRow,
      handleRowKeyDown,
      getRowHeight,
      cellSelection,
      getSelectionRowOrder,
      cellTooltip,
      cellFill,
      onClickCell,
      rangeDragMovedRef,
      lastCellAnchorRef,
      isLoadedCellRange,
      getVisibleRowIdsBetween,
      onContextMenuCell,
      onDoubleClickCell,
      handleCellKeyDown,
      beginCellRangeDrag,
      activePointerGestureCleanupRef,
      updateCellRangeDrag,
      endCellRangeDrag,
      beginCellRangePointerDrag,
      onChangeExpandedRowIds,
      rowDetailToggleElementsRef,
      rowDetailToggleOwner,
      beginRowHandlePointerDrag,
      detailFocusRestorer,
      resolvedRowDetailRender,
    }, bodyRenderOutput);
    const rows = skeletonRows ? skeletonRows.concat(dataRows) : dataRows;
    if (emptyRow) rows.unshift(emptyRow);
    if (shouldRenderInfiniteLoadingRow) {
      rows.push(
        <tr key="infinite-loading" className="comins-table__tr comins-table__infinite-loading-row" style={{ height: rowHeight }}>
          <td
            className="comins-table__td comins-table__infinite-loading-cell"
            colSpan={Math.max(1, visibleColumns.length)}
            data-testid="data-table-infinite-loading-row"
          >
            <span className="comins-table__loading-spinner" data-testid="data-table-infinite-loading-spinner" />
            <span>데이터를 불러오는 중입니다.</span>
          </td>
        </tr>
      );
    }
    if (emptyFillerHeight > 0) {
      rows.push(
        <tr key="empty-filler" aria-hidden="true" className="comins-table-empty-filler">
          <td
            colSpan={Math.max(1, visibleColumns.length)}
            data-testid="table-empty-filler"
            style={{ height: emptyFillerHeight }}
          />
        </tr>
      );
    }
    renderedBodyRows = rows;
  }

  const table = (
    <div
      className={["comins-table comins-typography-base h-full w-full overflow-hidden", densityClass, theme?.className, className]
        .filter(Boolean)
        .join(" ")}
      aria-busy={resolvedLoading || resolvedLoadingMore ? "true" : undefined}
      data-comins-table-instance-id={tableInstanceId}
      data-comins-viewport-row-count={viewportContext?.data.rowCount}
      data-comins-viewport-blocks={viewportContext?.data.blocks.length}
      data-comins-viewport-requests={viewportContext?.data.requests.length}
      data-comins-viewport-height-blocks={viewportHeightIndex?.measuredBlockCount}
      data-comins-transfer-scope={normalizedTableTransfer?.scope}
      data-comins-transfer-table-id={normalizedTableTransfer?.tableId}
      data-filter-active={filteringActive ? "true" : undefined}
      data-loading={resolvedLoading || resolvedLoadingMore ? "true" : undefined}
      data-show-header={renderedHeaderVisible ? "true" : undefined}
      onPaste={handleExternalPaste}
      onCopy={(event) => {
        if (!clipboard || event.defaultPrevented) return;
        const { currentTarget, target } = event;
        const ElementClass = currentTarget.ownerDocument.defaultView?.Element ?? Element;
        if (!(target instanceof ElementClass) ||
            target.closest("[data-comins-table-instance-id]") !== currentTarget ||
            isNativeEditor(target, ElementClass)) return;
        event.preventDefault();
        event.stopPropagation();
        const result = prepareSelectionCopy();
        writeCominsClipboardEvent(event.clipboardData, result?.text ?? "");
      }}
      ref={tableRootRef}
      style={{ ...theme?.style, ...style }}
      tabIndex={-1}
    >
      <CominsRowsPending
        data={effectiveData} grouped={groupingRequested} pagination={effectivePagination} projected={rowsPending}
        pendingRef={rowsPendingRef} reconciledRef={stateInputRef} tableRef={stateRef}
      />
      <CominsGestureOwnerPublisher
        actions={{
          getCellAddressFromPoint,
          updateCellRangeDrag,
          activateColumnMove,
          updateColumnMove,
          dropColumnMove,
          clearColumnPointerInteraction,
          onRowDrag,
          onAfterDragRow,
          refreshRowDragSource,
          updateRowDragTarget,
          dropDraggedRow,
          hasRowGroup,
          keepsRowGroups,
          canDragRowGroup,
          updateRowGroupDragTarget,
          dropRowGroup,
          watchCrossTableDropTarget,
          clearExternalDropMarker,
          commitState,
          hasResizeTarget,
          suppressSortClickAfterResize,
        }}
        changeCallbacks={changeCallbacks}
        changeCallbacksRef={changeCallbacksRef}
        domUpdatingRef={domUpdatingRef}
        ownerRef={gestureOwnerRef}
      />
      {cellFill.menu}
      {renderedHeaderVisible ? (
        <div
          className="comins-table__header"
          ref={headerRef}
          style={{ width: mayUseNativeViewport ? "100%" : synchronizedHorizontalViewportWidth }}
        >
          <table
            className="comins-table__table comins-table__header-table min-w-full table-fixed"
            style={{ width: nativeViewportTableWidth }}
          >
            {renderCominsColumnSizing(visibleColumns, columnWidths)}
            <thead
              className="comins-table__thead"
              ref={visibleColumns.some(column => column.header != null || typeof column.label !== "string") ||
                state.columnGroups.some(group => group.label != null && typeof group.label !== "string")
                ? bindCominsColumnPlaceholderNativeBoundary
                : undefined}
            >
              {renderedHeaderRows}
            </thead>
          </table>
          {hasHorizontalOverflow ? (
            <div
              aria-hidden="true"
              className="comins-table__horizontal-range-spacer"
              style={{ width: synchronizedHorizontalContentWidth }}
            />
          ) : null}
        </div>
      ) : null}
      <div
        className="comins-table__body-viewport"
        data-horizontal-overflow={hasHorizontalOverflow ? "true" : undefined}
        data-virtualized={virtualized ? "true" : undefined}
        data-testid={dataTestId}
        onFocusCapture={(event) => {
          focusedLeafRowIdRef.current = getLeafRowId(event.target as Element);
        }}
        onKeyDownCapture={() => { if (!rangeDragAnchorRef.current) clearCellRangeDragClick(); }}
        onMouseDownCapture={clearCellRangeDragClick}
        onPointerDownCapture={clearCellRangeDragClick}
        onScroll={handleBodyScroll}
        onWheel={handleBodyWheel}
        ref={containerRef}
      >
        <table
          className={[
            "comins-table__table comins-table__body-table min-w-full table-fixed",
            virtualized ? "comins-table__body-table--virtualized" : undefined,
          ]
            .filter(Boolean)
            .join(" ")}
          style={
            virtualized
              ? {
                  transform: `translate3d(0, ${rowWindow.renderOffset}px, 0)`,
                  width: tableWidth,
                }
              : { width: nativeViewportTableWidth }
          }
        >
          {renderCominsColumnSizing(visibleColumns, columnWidths)}
        <tbody>
          {renderedBodyRows}
        </tbody>
      </table>
        {virtualized ? (
          <div
            aria-hidden="true"
            className="comins-table__body-virtual-sizer"
            style={{ height: rowWindow.scrollHeight, width: tableWidth }}
          />
        ) : null}
        {resolvedLoading && !isEmpty ? (
          <div
            className="comins-table__loading-overlay"
            data-testid="data-table-loading-overlay"
            role="status"
            style={{ transform: `translate(${containerRef.current?.scrollLeft ?? 0}px, ${containerRef.current?.scrollTop ?? scrollTop}px)`, width: containerRef.current?.clientWidth }}
          >
            <span className="comins-table__loading-spinner" data-testid="data-table-loading-spinner" />
            <span>{loadingContent?.render ? resolveDefaultRender(loadingContent.render(), "불러오는 중입니다.") : loadingComponent ?? "불러오는 중입니다."}</span>
          </div>
        ) : null}
      </div>
      {summary ? (
        <div
          aria-label="Table summary"
          className="comins-table__summary"
          ref={footerRef}
          style={{ width: synchronizedHorizontalViewportWidth }}
        >
          <table className="comins-table__table comins-table__summary-table min-w-full table-fixed" style={{ width: tableWidth }}>
            {renderCominsColumnSizing(visibleColumns, columnWidths)}
            <tfoot>
              <tr
                className={["comins-table__summary-row", summary.className].filter(Boolean).join(" ")}
                style={summary.style}
              >
                {summaryCells.flatMap((cell) =>
                  getCominsColumnPinningSpanFragments(
                    columnPinning,
                    cell.startIndex,
                    cell.colSpan,
                  ).map((fragment, fragmentIndex) => {
                    const fragmentStyle = fragment.pinned
                      ? {
                          [fragment.pinned]: fragment.offset,
                          position: "sticky",
                        } as React.CSSProperties
                      : undefined;

                    return (
                      <td
                        className={["comins-table__summary-cell px-3 py-2", cell.className].filter(Boolean).join(" ")}
                        colSpan={fragment.colSpan}
                        data-comins-pin-boundary={fragment.boundary ? "true" : undefined}
                        data-comins-pinned={fragment.pinned}
                        data-comins-summary-column-id={fragmentIndex === 0 ? cell.column.id : undefined}
                        data-testid={fragmentIndex === 0 ? `summary-cell-${cell.column.id}` : undefined}
                        key={`${cell.column.id}-${fragment.startIndex}`}
                        style={{ ...cell.style, ...fragmentStyle }}
                      >
                        {fragmentIndex === 0 ? cell.value : null}
                      </td>
                    );
                  }),
                )}
              </tr>
            </tfoot>
          </table>
          {hasHorizontalOverflow ? (
            <div
              aria-hidden="true"
              className="comins-table__horizontal-range-spacer"
              style={{ width: synchronizedHorizontalContentWidth }}
            />
          ) : null}
        </div>
      ) : null}
      {hasHorizontalOverflow ? (
        <div
          aria-label="Table horizontal scroll"
          className="comins-table__horizontal-scrollbar"
          data-testid="table-horizontal-scrollbar"
          onScroll={(event) => {
            if (Math.abs(event.currentTarget.scrollLeft - synchronizedScrollLeftRef.current) > 0.5) {
              syncHorizontalScrollLeft(event.currentTarget.scrollLeft);
            }
          }}
          ref={horizontalScrollbarRef}
          role="region"
          style={{ width: synchronizedHorizontalScrollbarWidth }}
          tabIndex={0}
        >
          <div
            aria-hidden="true"
            className="comins-table__horizontal-scrollbar-content"
            style={{ width: synchronizedHorizontalContentWidth }}
          />
        </div>
      ) : null}
      {cellTooltip.active ? <CominsCellTooltip controller={cellTooltip} content={bodyRenderOutput.activeCellTooltipContent} /> : null}
      {movingHeaderLabel && columnMovePointer ? (
        <div
          aria-hidden="true"
          className="comins-column-move-ghost"
          data-testid="column-move-ghost"
          style={{ left: columnMovePointer.x + 12, top: columnMovePointer.y + 12 }}
        >
          <CominsTableIcon name="columnMove" />
          <span className="comins-column-move-ghost__label">{movingHeaderLabel}</span>
        </div>
      ) : null}
      {transferRejectionFeedback ? (
        <CominsPointerTooltip
          icon={<span className="comins-tooltip-surface__warning">!</span>}
          tone="danger"
          x={transferRejectionFeedback.x}
          y={transferRejectionFeedback.y}
        >
          {transferRejectionFeedback.content}
        </CominsPointerTooltip>
      ) : null}
      {treeContext ? <span className="comins-table__sr-only" role="status" aria-live="polite">{treeContext.drag.announcement}</span> : null}
      {normalizedTableTransfer && transferEndpoint ? (
        <CominsTableTransferRegistrationEffects
          config={normalizedTableTransfer}
          data={effectiveData}
          grouped={groupingRequested}
          endpoint={transferEndpoint}
          inputRef={stateInputRef}
          domUpdatingRef={domUpdatingRef}
          pendingRef={rowsPendingRef}
          instanceId={tableInstanceId}
          root={tableRootRef}
          tableRef={stateRef}
          viewport={containerRef}
        />
      ) : null}
    </div>
  );

  return <CominsRowsRevisionContext.Provider value={rowsRevision}>{table}</CominsRowsRevisionContext.Provider>;
}

function CominsTreeTableInner<TData>(
  {
    data,
    columnFiltering: _columnFiltering,
    defaultExpandAll = true,
    estimatedRowDetailHeight: _estimatedRowDetailHeight,
    expandedRowIds: _expandedRowIds,
    getRowDetailHeight: _getRowDetailHeight,
    getRowId,
    hasMoreRows: _hasMoreRows,
    infiniteScroll: _infiniteScroll,
    infiniteScrollThreshold: _infiniteScrollThreshold,
    lazyLoad: _lazyLoad,
    lazyLoadBatchSize: _lazyLoadBatchSize,
    lazyLoadMode: _lazyLoadMode,
    lazyLoadThreshold: _lazyLoadThreshold,
    loadingMore: _loadingMore,
    onChangeData,
    onChangeExpandedRowIds: _onChangeExpandedRowIds,
    onChangeSort,
    onChangeSortModel,
    onLazyLoad: _onLazyLoad,
    onLoadMore: _onLoadMore,
    rowGrouping: _rowGrouping,
    tableTransfer: _tableTransfer,
    rowProps,
    treeRowDrag,
    treeSlots,
    onBeforeRowDrag,
    onRowDrag,
    onAfterDragRow,
    isRowExpandable: _isRowExpandable,
    renderRowDetail: _renderRowDetail,
    rowDetail: _rowDetail,
    tree: _tree,
    ...props
  }: CominsTreeTableProps<TData>,
  ref: React.ForwardedRef<CominsTableRef<TData>>,
) {
  const initialDefaultExpandAll = useRef(defaultExpandAll).current;
  const [treeSortModel, setTreeSortModel] = useState<CominsSortModel>([]);
  const treeColumns = useMemo(
    () =>
      props.columns.map((column, index) =>
        ({
          ...column,
          lockPosition: index === 0 ? true : column.lockPosition,
          pinned: undefined,
        }),
      ),
    [props.columns],
  );
  const treeColumnId = treeColumns[0]?.id ?? treeColumns[0]?.field ?? null;
  const sortedTree = useMemo(
    () => getSortedReactTree(data, treeColumns, treeSortModel),
    [data, treeColumns, treeSortModel],
  );
  const visibleTreeRows = useMemo(
    () => flattenCominsTree(sortedTree, getRowId, { defaultExpandAll: initialDefaultExpandAll }),
    [getRowId, initialDefaultExpandAll, sortedTree],
  );
  const entriesByRowId = useMemo(
    () => new Map(visibleTreeRows.map((entry) => [entry.rowId, entry] as const)),
    [visibleTreeRows],
  );
  const treeDrag = CominsLifetime.useCominsTreeDrag({ data, entries: visibleTreeRows, getRowId, config: treeRowDrag, rowProps, sorted: treeSortModel.length > 0, onChangeData, onBeforeRowDrag, onRowDrag, onAfterDragRow });
  const toggleOwner = useRef<CominsTreeToggleOwner["current"]>(null);

  // Descendant refs and layout effects can activate a newly committed disclosure.
  useInsertionEffect(() => {
    if (!onChangeData) return;
    toggleOwner.current = (rowId) =>
      onChangeData(toggleCominsTreeNode(data, rowId, getRowId, { defaultExpandAll: initialDefaultExpandAll }));
    return () => { toggleOwner.current = null; };
  }, [data, getRowId, initialDefaultExpandAll, onChangeData]);

  const items = useMemo(() => getCominsTreeItems(data), [data]);
  const treeContext = useMemo<CominsTreeRenderContext<TData>>(
    () => ({
      drag: treeDrag,
      items,
      entriesByRowId,
      onExpand: (nodeIds) => {
        const nextData = setCominsTreeExpansion(data, nodeIds, true, getRowId, initialDefaultExpandAll);

        if (nextData !== data) {
          onChangeData?.([...nextData]);
        }
      },
      onFold: (nodeIds) => {
        const nextData = setCominsTreeExpansion(data, nodeIds, false, getRowId, initialDefaultExpandAll);

        if (nextData !== data) {
          onChangeData?.([...nextData]);
        }
      },
      toggleOwner,
      summaryRows: props.summary ? getCominsTreeLeafItems(data) : undefined,
      treeColumnId,
      slots: treeSlots,
    }),
    [data, entriesByRowId, getRowId, initialDefaultExpandAll, items, onChangeData, props.summary, treeColumnId, treeDrag, treeSlots],
  );
  const handleFlatDataChange = (nextRows: TData[]) => {
    let nextTree: readonly CominsTreeNode<TData>[] = data;

    nextRows.forEach((nextItem, index) => {
      const entry = visibleTreeRows[index];

      if (entry && entry.item !== nextItem) {
        nextTree = updateCominsTreeItem(nextTree, entry.rowId, getRowId, () => nextItem);
      }
    });

    if (nextTree !== data) {
      onChangeData?.([...nextTree]);
    }
  };
  const flatProps: CominsTableProps<TData> = {
    ...props,
    columns: treeColumns,
    data: visibleTreeRows.map((entry) => entry.item),
    getRowId,
    hasMoreRows: false,
    infiniteScroll: false,
    infiniteScrollThreshold: undefined,
    lazyLoad: false,
    lazyLoadBatchSize: undefined,
    lazyLoadMode: undefined,
    lazyLoadThreshold: undefined,
    loadingMore: false,
    onChangeData: onChangeData ? handleFlatDataChange : undefined,
    onChangeSort,
    onChangeSortModel: (nextSortModel) => {
      setTreeSortModel(nextSortModel);
      onChangeSortModel?.(nextSortModel);
    },
    onLazyLoad: undefined,
    onLoadMore: undefined,
    pagination: { pageIndex: 0, pageSize: Math.max(1, visibleTreeRows.length) },
    rowProps: { ...rowProps, draggable: treeRowDrag && onChangeData && treeSortModel.length === 0 ? rowProps?.draggable ?? true : false },
    tree: false,
  };

  return <>{treeDrag.inputs}<CominsTableInner {...flatProps} tableRef={ref} treeContext={treeContext} /></>;
}

const ForwardedCominsTreeTableInner = forwardRef(CominsTreeTableInner) as <TData>(
  props: CominsTreeTableProps<TData> & React.RefAttributes<CominsTableRef<TData>>,
) => React.ReactElement | null;

export type CominsViewportTableProps<TData> = Omit<CominsFlatTableBaseProps<TData>, "data" | "getRowId" | "onChangeData" | "viewportDatasource" | "virtualized" | "pagination" | "lazyLoad" | "infiniteScroll" | "hasMoreRows" | "loadingMore" | "onLazyLoad" | "onLoadMore" | "summary" | "onBeforeRowDrag" | "onRowDrag" | "onAfterDragRow"> & {
  data: CominsViewportData<TData>;
  viewportDatasource: CominsViewportDatasource;
  getRowId: (row: TData, index: number) => CominsRowId;
  onViewportRequest: (request: CominsViewportRequest) => void | Promise<void>;
  onChangeData?: (data: CominsViewportData<TData>) => void;
  virtualized?: true;
  pagination?: never;
  lazyLoad?: never;
  infiniteScroll?: never;
  hasMoreRows?: never;
  loadingMore?: never;
  onLazyLoad?: never;
  onLoadMore?: never;
  summary?: never;
  rowGrouping?: never;
  columnFiltering?: never;
  tableTransfer?: never;
  renderRowDetail?: never;
  rowDetail?: never;
};

function CominsViewportTableInner<TData>(props: CominsViewportTableProps<TData>, ref: React.ForwardedRef<CominsTableRef<TData>>) {
  const snapshot = useMemo(() => props.data.revision === props.viewportDatasource.revision ? props.data : createCominsViewportData<TData>({ revision: props.viewportDatasource.revision, rowCount: props.data.rowCount, blockSize: props.data.blockSize, cacheSize: props.data.cacheSize }), [props.data, props.viewportDatasource.revision]);
  const loaded = useMemo(() => {
    if (!Number.isSafeInteger(snapshot.rowCount) || snapshot.rowCount < 0 || !Number.isSafeInteger(snapshot.blockSize) || snapshot.blockSize <= 0 || !Number.isSafeInteger(snapshot.cacheSize) || snapshot.cacheSize <= 0) throw new Error("Invalid Viewport snapshot");
    const indices: number[] = [], rows: TData[] = [];
    const ids = new Set<CominsRowId>();
    let previousEnd = 0;
    for (const block of [...snapshot.blocks].sort((a, b) => a.startIndex - b.startIndex)) {
      if (!Number.isSafeInteger(block.startIndex) || block.startIndex < previousEnd || block.startIndex % snapshot.blockSize !== 0 || block.startIndex >= snapshot.rowCount || block.rows.length !== Math.min(snapshot.blockSize, snapshot.rowCount - block.startIndex)) throw new Error("Invalid Viewport block range");
      for (const [offset, row] of block.rows.entries()) {
        if (row === undefined || row === null) throw new Error("Missing Viewport business row");
        const index = block.startIndex + offset;
        const id = props.getRowId(row, index);
        if (ids.has(id)) throw new Error(`Duplicate viewport row id: ${String(id)}`);
        ids.add(id); indices.push(index); rows.push(row);
      }
      previousEnd = block.startIndex + block.rows.length;
    }
    return { indices, rows };
  }, [snapshot.blocks, snapshot.blockSize, snapshot.cacheSize, snapshot.rowCount, props.getRowId]);
  const rowId = useMemo(() => (row: TData, index: number) => props.getRowId(row, loaded.indices[index]!), [props.getRowId, loaded.indices]);
  const columns = useMemo(() => props.columns.map(column => ({ ...column, sort: false, filter: undefined })), [props.columns]);
  return <CominsTableInner
    {...props}
    tableRef={ref}
    data={loaded.rows}
    columns={columns}
    getRowId={rowId}
    onChangeData={props.onChangeData ? next => {
      const changes = next.flatMap((row, index) => row !== loaded.rows[index] && loaded.indices[index] !== undefined ? [{ index: loaded.indices[index]!, row }] : []);
      const updated = reduceCominsViewportData(snapshot, { type: "patch", changes });
      if (updated !== snapshot) props.onChangeData?.(updated);
    } : undefined}
    viewportDatasource={undefined}
    viewportContext={{ data: snapshot, indices: loaded.indices, config: props.viewportDatasource, onRequest: props.onViewportRequest, onChangeData: props.onChangeData }}
    virtualized
    rowProps={{ ...props.rowProps, draggable: false }}
    rowGrouping={undefined}
    columnFiltering={undefined}
    tableTransfer={undefined}
    renderRowDetail={undefined}
    rowDetail={undefined}
    pagination={undefined}
    summary={undefined}
    lazyLoad={false}
    infiniteScroll={false}
    loading={false}
    loadingMore={false}
    tree={false}
  />;
}
const ForwardedCominsViewportTableInner = forwardRef(CominsViewportTableInner) as <TData>(props: CominsViewportTableProps<TData> & React.RefAttributes<CominsTableRef<TData>>) => React.ReactElement | null;

function CominsTableAdapter<TData, TGroup = unknown>(
  props: CominsTableProps<TData, TGroup> | CominsTreeTableProps<TData> | CominsViewportTableProps<TData>,
  ref: React.ForwardedRef<CominsTableRef<TData>>,
) {
  if (props.viewportDatasource) return <ForwardedCominsViewportTableInner {...props} ref={ref} key={`${typeof props.viewportDatasource.revision}:${props.viewportDatasource.revision}:${props.data.rowCount}:${props.data.blockSize}`} />;
  return props.tree ? <ForwardedCominsTreeTableInner {...props} ref={ref} /> : <CominsTableInner {...props} tableRef={ref} />;
}

export const CominsTable = forwardRef(CominsTableAdapter) as <TData, TGroup = unknown>(
  props: (CominsTableProps<TData, TGroup> | CominsTreeTableProps<TData> | CominsViewportTableProps<TData>) & React.RefAttributes<CominsTableRef<TData>>,
) => React.ReactElement | null;

export const cominsTablePackage = "comins-table";

export { getCominsColumnFilterOptions, setCominsColumnFilterValues } from "./filtering";
export type { CominsColumnFilterValue, CominsColumnConditionFilterOperator, CominsColumnConditionFilterRule, CominsColumnValueFilterRule, CominsColumnFilterOption, CominsColumnFilterOptionsResult, CominsColumnFilterValuesAction, CominsColumnFilterOptionsInput } from "./filtering";

export type { CominsValueFilterTriggerRenderParams, CominsValueFilterOptionRenderParams, CominsValueFilterPanelRenderParams, CominsValueFilterActions, CominsValueFilterPart, CominsFilterButtonGetter, CominsFilterCheckboxGetter, CominsFilterNativeOptions, CominsFilterCustomOptions, CominsFilterBinding } from "./filtering";

// Minifiers inline single-use functions into render, so their closures would retain its data.
// Object.freeze keeps these calls opaque. See docs/maintenance/memory-validation-contract.md.
const CominsLifetime = Object.freeze({
  boxCominsTable,
  useCominsRenderTable,
  createCominsDetailFocusRestorer,
  createCominsExpansionOwnerEffect,
  exposeCominsHandle,
  createViewportMeasurementEffect,
  createTablePointerGestureCleanupEffect,
  createCominsCellRangePointerGesture,
  createCominsRowDragGesture,
  createCominsRowGroupDragGesture,
  clearCominsSuppressedSortClick,
  suppressCominsNextSortClick,
  scheduleCominsSuppressedSortClickClear,
  keepCominsSuppressedSortClickUntilPointerEnd,
  startCominsColumnPointerGesture,
  createTableScrollCleanupEffect,
  createCominsTransferRejectionTimeout,
  createCominsCrossTableDropTarget,
  createCominsTransferFocusLookup,
  createTableUnmountEffect,
  createDetailObserver,
  createDetailElementRegistrar,
  createCominsDetailElementRegistrar,
  createDetailObserverCleanupEffect,
  createColumnInteractionCleanupEffect,
  createCominsLazyLoadCleanup,
  createCominsLazyLoadSettledHandler,
  observeCominsFontChanges,
  createCominsRowFontChangeHandler,
  observeCominsViewport,
  useCominsCellTooltip,
  useCominsCellFill,
  useCominsTreeDrag,
  useCominsRowDetailToggleOwner,
  useCominsViewportRequests,
  watchCominsTableTransfer,
});
