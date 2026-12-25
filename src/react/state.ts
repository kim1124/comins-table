import type { CominsColumnLayout, CominsSelectionState, CominsSortModel, CominsSortState } from "../model";
import type { CominsTableState, CominsTableStateInput } from "../react-types";
import { normalizeColumns, normalizeColumnGroups } from "../core/layout/columns";
import { reconcileNormalizedTableState, type CoreReconciliationOptions } from "../core/state/reconcile";
import { getCoreStateChanges } from "../core/state/changes";
import { serializeCominsColumnLayout } from "./core-compat";

type ReactReconciliationOptions<TData> = Omit<CoreReconciliationOptions<TData>, "current" | "nextInput"> & {
  current: CominsTableState<TData>;
  nextInput: Pick<CominsTableStateInput<TData>, "columnGroups" | "columns" | "rows" | "getRowId" | "pagination" | "showHeader">;
};

export function reconcileReactState<TData>(options: ReactReconciliationOptions<TData>) {
  const columns = normalizeColumns(options.nextInput.columns);
  const columnGroups = normalizeColumnGroups(columns, options.nextInput.columnGroups);
  const result = reconcileNormalizedTableState({
    ...options,
    columns, columnGroups,
  });
  return { ...result, state: { ...result.state, columns, columnGroups, theme: options.current.theme } };
}

type ChangeCallbacks<TData> = {
  onChangeData?: (data: TData[]) => void;
  onChangeSelection?: (selection: CominsSelectionState) => void;
  onChangeColumnLayout?: (layout: CominsColumnLayout) => void;
  onChangeSort?: (sort: CominsSortState | null) => void;
  onChangeSortModel?: (sortModel: CominsSortModel) => void;
};

/** 앞선 콜백이 표를 다시 바꿨으면 그 변경이 이미 알린 값을 이전 값으로 덮지 않는다. */
function isStillLatest<TData>(next: CominsTableState<TData>, latest: CominsTableState<TData>, key: "selection" | "sort" | "sortModel") {
  return latest === next || !getCoreStateChanges(next, latest)[key];
}

export function notifyReactStateChanges<TData>(
  current: CominsTableState<TData>, next: CominsTableState<TData>, callbacks: ChangeCallbacks<TData>,
  options: { columnLayoutChanged?: boolean } = {}, getLatest = () => next,
) {
  const changes = getCoreStateChanges(current, next, options);
  if (changes.data) callbacks.onChangeData?.(next.rows);
  if (changes.selection && isStillLatest(next, getLatest(), "selection")) callbacks.onChangeSelection?.(next.selection);
  if (changes.columnLayout) callbacks.onChangeColumnLayout?.(serializeCominsColumnLayout(next));
  if (changes.sort && isStillLatest(next, getLatest(), "sort")) callbacks.onChangeSort?.(next.sort);
  if (changes.sortModel && isStillLatest(next, getLatest(), "sortModel")) callbacks.onChangeSortModel?.(next.sortModel);
}

/** Prop synchronization deliberately does not notify data or column layout. */
export function notifyReactInputChanges<TData>(
  current: CominsTableState<TData>, next: CominsTableState<TData>, callbacks: ChangeCallbacks<TData>, getLatest = () => next,
) {
  // 입력 변경을 구독하지 않으면 선택·정렬 비교도 수행하지 않는다.
  if (!callbacks.onChangeSelection && !callbacks.onChangeSort && !callbacks.onChangeSortModel) return;
  const changes = getCoreStateChanges(current, next);
  if (changes.selection) callbacks.onChangeSelection?.(next.selection);
  if (changes.sort && isStillLatest(next, getLatest(), "sort")) callbacks.onChangeSort?.(next.sort);
  if (changes.sortModel && isStillLatest(next, getLatest(), "sortModel")) callbacks.onChangeSortModel?.(next.sortModel);
}
