import type React from "react";
import { useEffect, version as reactVersion } from "react";
import type {
  CominsHeaderCell,
  CominsHeaderComponent,
  CominsHeaderComponentPayload,
  CominsTableRuntimeColumn,
  CominsTableRuntimeColumnGroup,
  CominsTableState,
} from "../react-types";
import type {
  CominsColumnFilterKind,
  CominsColumnFilterRule,
  CominsColumnFilterOptionsInput,
  CominsColumnFilteringConfig,
  CominsNormalizedColumnFilterRule,
} from "../filtering";
import type { CominsColumnPinningBlock, CominsResolvedColumnPinning, CominsColumnPinned } from "../column-pinning";
import { getCominsPinnedBlockResizeMaxWidth } from "../column-pinning";
import { getEffectiveColumnMaxWidth, getEffectiveColumnMinWidth, setColumnWidthInsideParentGroup } from "../column-layout";
import { getCominsElementRect } from "../browser/measurements";
import { getSortRule } from "../table-state";
import { setCominsColumnGroupWidth } from "./core-compat";
import { CominsColumnFilterControl } from "../column-filter";
import { cominsColumnMoveIcon, cominsHeaderSortIcons } from "../table-icons";

type HeaderState<TData> = Pick<CominsTableState<TData>, "columns" | "columnState" | "columnGroupState" | "sortModel">;
type MutableRef<T> = { current: T };
type HeaderRendererBody = { body: React.ReactNode; renderer: unknown; kind: "render" | "legacy" };
type PointerGestureCleanup = (unmounting?: boolean) => void;

const columnMoveHandlePointerEvents = new WeakSet<React.PointerEvent<HTMLElement>>();

function markColumnMoveHandlePointerDown(event: React.PointerEvent<HTMLElement>) {
  event.preventDefault();
  columnMoveHandlePointerEvents.add(event);
}

function stopColumnMoveHandleClick(event: React.MouseEvent<HTMLElement>) {
  event.stopPropagation();
}

// React 18 treats inert as an unknown attribute and drops boolean values.
const inertHeaderAttributes = reactVersion.startsWith("18.")
  ? { ["inert" as string]: "" }
  : { inert: true };

function captureVisibleWidths<TData>(
  header: HTMLDivElement | null,
  columns: readonly CominsTableRuntimeColumn<TData>[],
  state: HeaderState<TData>,
) {
  const cells = new Map<string, HTMLTableCellElement>();
  for (const cell of header?.querySelectorAll<HTMLTableCellElement>("[data-comins-column-id]") ?? []) {
    const id = cell.dataset.cominsColumnId;
    if (id !== undefined && !cells.has(id)) cells.set(id, cell);
  }
  return new Map(columns.map(column => {
    const width = getCominsElementRect(cells.get(column.id))?.width;
    const fallback = state.columnState[column.id]?.width ?? column.width ?? 160;
    return [column.id, width && Number.isFinite(width) ? width : fallback] as const;
  }));
}

function applyVisibleWidths<TData>(
  state: CominsTableState<TData>,
  widths: ReadonlyMap<string, number>,
): CominsTableState<TData> {
  const columnState = { ...state.columnState };
  const columnIds = new Set(state.columns.map(column => column.id));
  for (const [id, width] of widths) {
    // 크기를 조절하는 동안 사라진 열은 되살리지 않는다.
    if (!columnIds.has(id)) continue;
    Object.defineProperty(columnState, id, {
      value: { ...columnState[id], width }, enumerable: true, writable: true, configurable: true,
    });
  }
  return { ...state, columnState };
}

/** 크기 조절 리스너가 부르는 최신 커밋의 동작. */
export type CominsColumnResizeActions<TData> = {
  commitState: (updater: CominsTableState<TData> | ((current: CominsTableState<TData>) => CominsTableState<TData>), options?: { columnLayoutChanged?: boolean }) => void;
  hasResizeTarget: (kind: "column" | "group", id: string) => boolean;
  suppressSortClickAfterResize: (columnId: string) => void;
};

/** 리스너가 렌더의 열 정의와 데이터를 잡지 않도록 시작할 때 정한 값만 받는다. */
function createCominsColumnResizeGesture<TData>({
  ownerRef, activePointerGestureCleanupRef, setResizingColumnId, kind, id, startX, startWidth, minWidth, maxWidth, widthSnapshot,
}: {
  ownerRef: MutableRef<CominsColumnResizeActions<TData> | null>;
  activePointerGestureCleanupRef: MutableRef<PointerGestureCleanup | null>;
  setResizingColumnId: React.Dispatch<React.SetStateAction<string | null>>;
  kind: "column" | "group";
  id: string;
  startX: number;
  startWidth: number;
  minWidth: number;
  maxWidth: number;
  widthSnapshot: ReadonlyMap<string, number>;
}) {
  const handlePointerMove = (moveEvent: PointerEvent) => {
    const owner = ownerRef.current;
    if (!owner?.hasResizeTarget(kind, id)) return;

    owner.commitState(
      (current) => {
        const next = applyVisibleWidths(current, widthSnapshot);
        const width = Math.min(maxWidth, Math.max(minWidth, startWidth + moveEvent.clientX - startX));

        return kind === "group"
          ? setCominsColumnGroupWidth(next, id, width)
          : setColumnWidthInsideParentGroup(next, id, width);
      },
      { columnLayoutChanged: true },
    );
  };
  const cleanup: PointerGestureCleanup = (unmounting = false) => {
    window.removeEventListener("pointermove", handlePointerMove);
    window.removeEventListener("pointerup", handlePointerUp);
    window.removeEventListener("pointercancel", handlePointerCancel);
    window.removeEventListener("blur", handlePointerCancel);

    if (activePointerGestureCleanupRef.current === cleanup) {
      activePointerGestureCleanupRef.current = null;
    }
    // Another gesture can replace this one. Unmounting must not schedule a render.
    if (!unmounting) setResizingColumnId(null);
  };
  const handlePointerUp = () => {
    cleanup();
    if (kind === "column") {
      // Releasing away from the handle makes the browser click the header itself.
      ownerRef.current?.suppressSortClickAfterResize(id);
    }
  };
  const handlePointerCancel = () => cleanup();
  const attach = () => {
    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerCancel);
    window.addEventListener("blur", handlePointerCancel);
  };

  return { attach, cleanup };
}

/** Per-render input only. No module cache, renderer factory, or deferred action publication. */
export type CominsHeaderRenderEnvironment<TData> = {
  state: HeaderState<TData>;
  visibleColumns: CominsTableRuntimeColumn<TData>[];
  columnMoveTarget: { kind: "column" | "group"; id: string; status: "invalid" | "neutral" | "valid" } | null;
  movingGroupId: string | null;
  movingColumnId: string | null;
  movingGroup: CominsTableRuntimeColumnGroup | undefined;
  resizingColumnId: string | null;
  showColumnMoveHandle: boolean;
  getPinnedColumnAttributes: (columnId: string) => { boundary?: boolean; pinned?: CominsColumnPinned; style?: React.CSSProperties };
  getCominsColumnPlaceholderText: (label: React.ReactNode, fallback: string) => string;
  COMINS_COLUMN_PLACEHOLDER_INTERACTION_PROPS: React.HTMLAttributes<HTMLElement>;
  beginGroupPointerInteraction: (event: React.PointerEvent<HTMLElement>, group: CominsTableRuntimeColumnGroup, activateImmediately?: boolean) => void;
  beginHeaderPointerInteraction: (event: React.PointerEvent<HTMLElement>, cell: Extract<CominsHeaderCell<TData>, { kind: "column" }>, activateImmediately?: boolean) => void;
  headerRef: MutableRef<HTMLDivElement | null>;
  tableRootRef: MutableRef<HTMLDivElement | null>;
  stateRef: MutableRef<CominsTableState<TData>>;
  columnPinningBlocks: CominsColumnPinningBlock[];
  columnPinning: CominsResolvedColumnPinning;
  containerWidth: number;
  setResizingColumnId: React.Dispatch<React.SetStateAction<string | null>>;
  gestureOwnerRef: MutableRef<CominsColumnResizeActions<TData> | null>;
  activePointerGestureCleanupRef: MutableRef<PointerGestureCleanup | null>;
  registerActivePointerGesture: (cleanup: PointerGestureCleanup) => boolean;
  createHeaderComponentPayload: (state: HeaderState<TData>, column: CominsTableRuntimeColumn<TData>, columnIndex: number, sortRule: ReturnType<typeof getSortRule>) => CominsHeaderComponentPayload<TData>;
  headerRendererBodyRef: MutableRef<Map<string, HeaderRendererBody> | null>;
  renderedHeaderRendererBodies: Map<string, HeaderRendererBody> | null;
  renderCominsComponentSlots: (components: readonly CominsHeaderComponent<TData>[] | undefined, payload: CominsHeaderComponentPayload<TData>, direction: "left" | "right") => React.ReactNode[];
  filteringRequested: boolean;
  normalizedColumnFilterById: Map<string, CominsNormalizedColumnFilterRule<TData>>;
  consumeSuppressedSortClick: (columnId: string) => boolean;
  activateHeaderSort: (column: CominsTableRuntimeColumn<TData>, additive: boolean) => void;
  filterSourceRows: CominsColumnFilterOptionsInput<TData>["rows"];
  columnFiltering: CominsColumnFilteringConfig | undefined;
  changeColumnFilterRule: (columnId: string, rule: CominsColumnFilterRule | null) => void;
};

/** Direct module function: its function object does not capture a Table render context. */
export function renderCominsHeaderCell<TData>(
  env: CominsHeaderRenderEnvironment<TData>,
  cell: CominsHeaderCell<TData>,
  fallbackIndex: number,
) {
  const {
    columnMoveTarget,
    movingGroupId,
    state,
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
  } = env;
  if (cell.kind === "group") {
    const isDropTarget = columnMoveTarget?.kind === "group" && columnMoveTarget.id === cell.groupId;
    const isGroupPlaceholder = movingGroupId === cell.groupId;
    const groupPositionLocked =
      cell.group.lockPosition === true ||
      state.columnGroupState[cell.groupId]?.pinned !== undefined;
    const groupColumnIds = visibleColumns
      .map((column) => column.id)
      .filter((columnId) => cell.group.children.includes(columnId));
    const firstGroupPin = groupColumnIds[0]
      ? getPinnedColumnAttributes(groupColumnIds[0])
      : undefined;
    const lastGroupPin = groupColumnIds.at(-1)
      ? getPinnedColumnAttributes(groupColumnIds.at(-1)!)
      : undefined;
    const groupPinned = firstGroupPin?.pinned && groupColumnIds.every(
      (columnId) => getPinnedColumnAttributes(columnId).pinned === firstGroupPin.pinned,
    )
      ? firstGroupPin.pinned
      : undefined;
    const groupPinStyle = groupPinned === "left"
      ? firstGroupPin?.style
      : groupPinned === "right"
        ? lastGroupPin?.style
        : undefined;
    const groupPinBoundary = groupPinned === "left"
      ? lastGroupPin?.boundary
      : groupPinned === "right"
        ? firstGroupPin?.boundary
        : undefined;
    const groupPlaceholderLabel = isGroupPlaceholder
      ? getCominsColumnPlaceholderText(cell.group.label, cell.groupId)
      : cell.groupId;
    return (
      <th
        aria-label={isGroupPlaceholder ? groupPlaceholderLabel : undefined}
        className={[
          "comins-table__th comins-table__group-th px-3 py-2 text-left font-semibold",
          isGroupPlaceholder ? "comins-column-moving" : undefined,
        ]
          .filter(Boolean)
          .join(" ")}
        colSpan={cell.colSpan}
        data-column-drop-target={isDropTarget ? "true" : undefined}
        data-column-drop-valid={
          isDropTarget && columnMoveTarget.status !== "neutral"
            ? columnMoveTarget.status === "valid"
              ? "true"
              : "false"
            : undefined
        }
        data-column-moving={isGroupPlaceholder ? "true" : undefined}
        data-column-placeholder={isGroupPlaceholder ? "true" : undefined}
        data-column-position-locked={groupPositionLocked ? "true" : undefined}
        data-comins-column-depth="0"
        data-comins-column-group-id={cell.groupId}
        data-comins-column-end={groupColumnIds.at(-1) === visibleColumns.at(-1)?.id ? "true" : undefined}
        data-comins-pin-boundary={groupPinBoundary ? "true" : undefined}
        data-comins-pinned={groupPinned}
        data-testid={`header-group-${cell.groupId}`}
        key={`group-${cell.groupId}`}
        onPointerDown={(event) => beginGroupPointerInteraction(event, cell.group)}
        rowSpan={cell.rowSpan}
        scope="colgroup"
        style={groupPinStyle}
      >
        <span aria-hidden="true" className="comins-column-drop-marker" />
        <span
          {...(isGroupPlaceholder ? { ...COMINS_COLUMN_PLACEHOLDER_INTERACTION_PROPS, ...inertHeaderAttributes } : {})}
          aria-hidden={isGroupPlaceholder ? "true" : undefined}
          className="comins-table__header-content"
          data-comins-header-body="true"
        >
          {showColumnMoveHandle && !groupPositionLocked ? (
            <span
              aria-hidden="true"
              className="comins-column-move-handle"
              data-comins-column-move-handle="true"
              data-testid={`column-group-move-handle-${cell.groupId}`}
              draggable={false}
              onClick={(event) => event.stopPropagation()}
              onPointerDown={(event) => {
                event.preventDefault();
                event.stopPropagation();
                beginGroupPointerInteraction(event, cell.group, true);
              }}
            >
              {cominsColumnMoveIcon}
            </span>
          ) : null}
          <span className="comins-table__header-label">{isGroupPlaceholder ? null : cell.group.label}</span>
        </span>
        {isGroupPlaceholder ? (
          <span aria-hidden="true" className="comins-column-placeholder-label">
            {groupPlaceholderLabel}
          </span>
        ) : null}
        <span
          aria-hidden="true"
          className="comins-table__resize"
          data-resizing={resizingColumnId === cell.groupId ? "true" : undefined}
          data-testid={`resize-group-${cell.groupId}`}
          onClick={(event) => event.stopPropagation()}
          onPointerDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
            const startX = event.clientX;
            const measuredWidth = getCominsElementRect(event.currentTarget.closest<HTMLTableCellElement>("th"))?.width;
            const groupChildren = new Set(cell.group.children);
            const visibleWidthSnapshot = captureVisibleWidths(
              headerRef.current, visibleColumns.filter(column => groupChildren.has(column.id)), stateRef.current,
            );

            const fallbackGroupWidth = [...visibleWidthSnapshot.values()].reduce((sum, width) => sum + width, 0);
            const startWidth =
              measuredWidth && Number.isFinite(measuredWidth) ? measuredWidth : Math.max(1, fallbackGroupWidth);
            const resizeMaxWidth = getCominsPinnedBlockResizeMaxWidth(
              columnPinningBlocks,
              columnPinning,
              `group:${cell.groupId}`,
              containerWidth,
            );
            const { attach, cleanup } = CominsLifetime.createCominsColumnResizeGesture({
              ownerRef: gestureOwnerRef,
              activePointerGestureCleanupRef,
              setResizingColumnId,
              kind: "group",
              id: cell.groupId,
              startX,
              startWidth,
              minWidth: Number.NEGATIVE_INFINITY,
              maxWidth: resizeMaxWidth ?? Number.POSITIVE_INFINITY,
              widthSnapshot: visibleWidthSnapshot,
            });
            if (!registerActivePointerGesture(cleanup)) return;

            setResizingColumnId(cell.groupId);
            attach();
          }}
        >
          <span className="comins-table__resize-line" />
        </span>
      </th>
    );
  }

  const column = cell.column;
  const index = visibleColumns.findIndex((visibleColumn) => visibleColumn.id === column.id);
  const safeIndex = index >= 0 ? index : fallbackIndex;
  const columnState = state.columnState[column.id];
  const pinnedColumn = getPinnedColumnAttributes(column.id);
  const headerProps = column.header?.props ?? {};
  const sortCount = state.sortModel.length;
  const sortRule = sortCount === 0 ? null : getSortRule(state.sortModel, column.id);
  const sortIndicatorState = sortRule?.rule.direction ?? "none";
  const ariaSort = !sortRule
    ? sortCount > 1 ? undefined : "none"
    : sortRule.priority === 1 ? sortRule.rule.direction === "asc" ? "ascending" : "descending" : undefined;
  const sortIndicatorVisible = sortIndicatorState === "asc" || sortIndicatorState === "desc";
  const showSortPriority = sortRule !== null && sortCount > 1;
  const isMovingGroupChild = Boolean(movingGroup?.children.includes(column.id));
  const isColumnPlaceholder = movingColumnId === column.id || isMovingGroupChild;
  const columnFilterKind = column.filter?.kind;
  const columnFilterable =
    filteringRequested &&
    (columnFilterKind === "boolean" ||
      columnFilterKind === "date" ||
      columnFilterKind === "number" ||
      columnFilterKind === "text");
  const columnPlaceholderLabel = isColumnPlaceholder || column.sort || columnFilterable
    ? getCominsColumnPlaceholderText(column.label, column.id)
    : column.id;
  const headerClassName = [
    "comins-table__th px-3 py-2 text-left font-semibold",
    movingColumnId === column.id ? "comins-column-moving" : undefined,
    headerProps.className,
  ]
    .filter(Boolean)
    .join(" ");
  let headerPayload: CominsHeaderComponentPayload<TData> | undefined;
  const headerRenderer = column.header?.render ?? column.header?.renderer;
  const headerRendererKind = column.header?.render ? "render" : "legacy";
  const cachedHeaderRendererBody = headerRenderer ? headerRendererBodyRef.current?.get(column.id) : undefined;

  const shouldRefreshHeaderRendererBody =
    Boolean(headerRenderer) && (!isColumnPlaceholder || cachedHeaderRendererBody?.renderer !== headerRenderer || cachedHeaderRendererBody?.kind !== headerRendererKind);
  const headerRendererBody = headerRenderer
    ? shouldRefreshHeaderRendererBody
      ? headerRenderer(headerPayload = createHeaderComponentPayload(state, column, safeIndex, sortRule))
      : cachedHeaderRendererBody?.body
    : null;

  if (headerRenderer && shouldRefreshHeaderRendererBody) {
    (env.renderedHeaderRendererBodies ??= new Map()).set(column.id, { body: headerRendererBody, renderer: headerRenderer, kind: headerRendererKind });
  } else if (headerRenderer && cachedHeaderRendererBody) {
    (env.renderedHeaderRendererBodies ??= new Map()).set(column.id, cachedHeaderRendererBody);
  }
  const useDefaultHeader = !headerRenderer || (headerRendererKind === "render" && headerRendererBody === undefined);
  const headerComponents = column.header?.components;
  const slotPayload = useDefaultHeader && headerComponents != null
    ? headerPayload ?? createHeaderComponentPayload(state, column, safeIndex, sortRule)
    : undefined;
  const headerLeftSlots = slotPayload
    ? renderCominsComponentSlots(headerComponents, slotPayload, "left")
    : [];
  const headerRightSlots = slotPayload
    ? renderCominsComponentSlots(headerComponents, slotPayload, "right")
    : [];
  const hasHeaderComponents = headerLeftSlots.length > 0 || headerRightSlots.length > 0;
  const isDropTarget = columnMoveTarget?.kind === "column" && columnMoveTarget.id === column.id;
  const columnPositionLocked =
    column.lockPosition === true ||
    (!cell.groupId && columnState?.pinned !== undefined);

  return (
    <th
      {...headerProps}
      aria-label={isColumnPlaceholder ? columnPlaceholderLabel : headerProps["aria-label"] ?? (column.sort ? columnPlaceholderLabel : undefined)}
      aria-labelledby={isColumnPlaceholder ? undefined : headerProps["aria-labelledby"]}
      className={headerClassName}
      colSpan={cell.colSpan}
      data-column-drop-target={isDropTarget ? "true" : undefined}
      data-column-drop-valid={
        isDropTarget && columnMoveTarget.status !== "neutral"
          ? columnMoveTarget.status === "valid"
            ? "true"
            : "false"
          : undefined
      }
      data-column-moving={movingColumnId === column.id ? "true" : undefined}
      data-column-placeholder={isColumnPlaceholder ? "true" : undefined}
      data-column-position-locked={columnPositionLocked ? "true" : undefined}
      data-comins-column-depth={cell.groupId ? "1" : "0"}
      data-comins-column-id={column.id}
      data-comins-column-end={column.id === visibleColumns.at(-1)?.id ? "true" : undefined}
      data-comins-column-index={safeIndex}
      data-comins-column-parent-group-id={cell.groupId}
      data-comins-pin-boundary={pinnedColumn.boundary ? "true" : undefined}
      data-comins-pinned={pinnedColumn.pinned}
      data-sort-count={sortRule ? state.sortModel.length : undefined}
      data-sort-direction={sortRule?.rule.direction}
      data-sort-priority={sortRule?.priority}
      data-sortable={column.sort ? "true" : "false"}
      data-filter-active={normalizedColumnFilterById.has(column.id) ? "true" : undefined}
      data-testid={`header-${column.id}`}
      aria-sort={column.sort ? ariaSort : undefined}
      key={`column-${column.id}`}
      onClick={(event) => {
        if (isColumnPlaceholder) {
          event.preventDefault();
          return;
        }

        headerProps.onClick?.(event);

        if (event.defaultPrevented || !column.sort) {
          return;
        }

        if (consumeSuppressedSortClick(column.id)) {
          return;
        }

        activateHeaderSort(column, event.shiftKey);
      }}
      onKeyDown={(event) => {
        if (isColumnPlaceholder) {
          event.preventDefault();
          return;
        }

        headerProps.onKeyDown?.(event);

        if (event.defaultPrevented || !column.sort) {
          return;
        }

        if (event.key === "Enter" || event.key === " " || event.key === "Spacebar") {
          event.preventDefault();
          activateHeaderSort(column, event.shiftKey);
        }
      }}
      onPointerDown={(event) => {
        const fromMoveHandle = columnMoveHandlePointerEvents.delete(event);
        if (fromMoveHandle) {
          event.stopPropagation();
        }
        beginHeaderPointerInteraction(event, cell, fromMoveHandle);
      }}
      rowSpan={cell.rowSpan}
      scope="col"
      style={{ width: columnState?.width ?? column.width, ...headerProps.style, ...pinnedColumn.style }}
      tabIndex={column.sort && !isColumnPlaceholder ? 0 : undefined}
    >
      <span aria-hidden="true" className="comins-column-drop-marker" />
      <span
        {...(isColumnPlaceholder ? { ...COMINS_COLUMN_PLACEHOLDER_INTERACTION_PROPS, ...inertHeaderAttributes } : {})}
        aria-hidden={isColumnPlaceholder ? "true" : undefined}
        className="comins-table__header-content"
        data-comins-header-body="true"
        data-comins-header-components={hasHeaderComponents ? "true" : undefined}
        data-comins-sort-indicator-visible={sortIndicatorVisible ? "true" : undefined}
      >
        <span className="comins-table__header-slot" data-comins-header-slot="left">
          {showColumnMoveHandle && !columnPositionLocked ? (
            <span
              aria-hidden="true"
              className="comins-column-move-handle"
              data-comins-column-move-handle="true"
              data-testid={`column-move-handle-${column.id}`}
              draggable={false}
              onClick={stopColumnMoveHandleClick}
              onPointerDown={markColumnMoveHandlePointerDown}
            >
              {cominsColumnMoveIcon}
            </span>
          ) : null}
          {headerLeftSlots.length ? headerLeftSlots : null}
        </span>
        <span className="comins-table__header-label">
          {!useDefaultHeader ? headerRendererBody : isColumnPlaceholder ? null : column.label}
        </span>
        <span className="comins-sort-meta" data-sort-visible={sortIndicatorVisible ? "true" : undefined}>
          {column.sort ? <button
            aria-label={`Sort ${columnPlaceholderLabel}`}
            className="comins-table-icon-button comins-sort-indicator"
            data-sort-state={sortIndicatorState}
            data-sort-visible={sortIndicatorVisible ? "true" : undefined}
            data-testid={`sort-indicator-${column.id}`}
            onPointerDown={event => event.stopPropagation()}
            onKeyDown={event => event.stopPropagation()}
            type="button"
          >
            {cominsHeaderSortIcons[sortIndicatorState]}
          </button> : null}
          {showSortPriority ? (
            <span
              aria-hidden="true"
              className="comins-sort-priority"
              data-testid={`sort-priority-${column.id}`}
            >
              {sortRule.priority}
            </span>
          ) : null}
        </span>
        {showSortPriority ? (
          <span className="comins-table__sort-status">
            {`Sorted ${sortRule.rule.direction === "asc" ? "ascending" : "descending"}, priority ${sortRule.priority} of ${state.sortModel.length}`}
          </span>
        ) : null}
        <span className="comins-table__header-slot" data-comins-header-slot="right">
          {columnFilterable && !isColumnPlaceholder ? (
            <CominsColumnFilterControl
              column={column}
              valueSource={{ columns: state.columns, rows: filterSourceRows, model: columnFiltering?.model ?? [], columnId: column.id }}
              onChangeModel={columnFiltering?.onChangeModel}
              getPortalContainer={() => tableRootRef.current}
              columnId={column.id}
              columnLabel={columnPlaceholderLabel}
              kind={columnFilterKind as CominsColumnFilterKind}
              onChangeRule={typeof columnFiltering?.onChangeModel === "function"
                ? (nextRule) => changeColumnFilterRule(column.id, nextRule)
                : undefined}
              onOpenChange={typeof columnFiltering?.onChangeOpenColumnId === "function"
                ? columnFiltering.onChangeOpenColumnId
                : undefined}
              open={columnFiltering?.openColumnId === column.id}
              rule={normalizedColumnFilterById.get(column.id)}
            />
          ) : null}
          {headerRightSlots.length ? headerRightSlots : null}
        </span>
      </span>
      {isColumnPlaceholder ? (
        <span aria-hidden="true" className="comins-column-placeholder-label">
          {columnPlaceholderLabel}
        </span>
      ) : null}
      <span
        aria-hidden="true"
        className="comins-table__resize"
        data-resizing={resizingColumnId === column.id ? "true" : undefined}
        data-testid={`resize-${column.id}`}
        onClick={(event) => event.stopPropagation()}
        onPointerDown={(event) => {
          event.preventDefault();
          event.stopPropagation();
          const startX = event.clientX;
          const measuredWidth = getCominsElementRect(event.currentTarget.closest<HTMLTableCellElement>("th"))?.width;
          const visibleWidthSnapshot = captureVisibleWidths(headerRef.current, visibleColumns, stateRef.current);

          const startWidth =
            visibleWidthSnapshot.get(column.id) ??
            (measuredWidth && Number.isFinite(measuredWidth) ? measuredWidth : (columnState?.width ?? column.width ?? 160));
          const resizeMaxWidth = cell.groupId
            ? undefined
            : getCominsPinnedBlockResizeMaxWidth(
                columnPinningBlocks,
                columnPinning,
                `column:${column.id}`,
                containerWidth,
              );
          const { attach, cleanup } = CominsLifetime.createCominsColumnResizeGesture({
            ownerRef: gestureOwnerRef,
            activePointerGestureCleanupRef,
            setResizingColumnId,
            kind: "column",
            id: column.id,
            startX,
            startWidth,
            minWidth: getEffectiveColumnMinWidth(column),
            maxWidth: Math.min(resizeMaxWidth ?? Number.POSITIVE_INFINITY, getEffectiveColumnMaxWidth(column)),
            widthSnapshot: visibleWidthSnapshot,
          });
          if (!registerActivePointerGesture(cleanup)) return;

          setResizingColumnId(column.id);
          attach();
        }}
      >
        <span className="comins-table__resize-line" />
      </span>
    </th>
  );
}

function HeaderRendererCachePublisher({
  headerRendererBodyRef,
  bodies,
}: {
  headerRendererBodyRef: MutableRef<Map<string, HeaderRendererBody> | null>;
  bodies: Map<string, HeaderRendererBody>;
}) {
  useEffect(() => {
    headerRendererBodyRef.current = bodies;
    return () => {
      if (headerRendererBodyRef.current === bodies) headerRendererBodyRef.current = null;
    };
  }, [bodies, headerRendererBodyRef]);
  return null;
}

export function renderCominsHeaderRows<TData>(
  env: CominsHeaderRenderEnvironment<TData>,
  headerRows: CominsHeaderCell<TData>[][],
) {
  const rows: React.ReactNode[] = [];
  for (let rowIndex = 0; rowIndex < headerRows.length; rowIndex++) {
    const headerRow = headerRows[rowIndex]!;
    const cells: React.ReactNode[] = [];
    for (let cellIndex = 0; cellIndex < headerRow.length; cellIndex++) {
      cells.push(renderCominsHeaderCell(env, headerRow[cellIndex]!, cellIndex));
    }
    rows.push(<tr key={`header-row-${rowIndex}`}>{cells}</tr>);
  }
  if (env.renderedHeaderRendererBodies) {
    rows.push(<HeaderRendererCachePublisher
      key="header-renderer-cache"
      headerRendererBodyRef={env.headerRendererBodyRef}
      bodies={env.renderedHeaderRendererBodies}
    />);
  }
  return rows;
}

/** Module-level sizing JSX without a Table-render map callback in its stack. */
export function renderCominsColumnSizing<TData>(
  visibleColumns: readonly Pick<CominsTableRuntimeColumn<TData>, "id">[],
  columnWidths: readonly (number | string | undefined)[],
) {
  const columns: React.ReactNode[] = [];
  for (let index = 0; index < visibleColumns.length; index++) {
    const column = visibleColumns[index]!;
    columns.push(<col key={column.id} style={{ width: columnWidths[index] }} />);
  }
  return <colgroup>{columns}</colgroup>;
}

// 압축기가 리스너를 헤더 렌더 안으로 합치지 못하게 한다. src/index.tsx의 CominsLifetime과 같은 이유다.
const CominsLifetime = Object.freeze({ createCominsColumnResizeGesture });
