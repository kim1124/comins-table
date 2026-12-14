import * as core from "./core/selection/copy";
import { projectReactState } from "./react/model";
import type { CominsRowId } from "./model";
import type { CominsTableState } from "./react-types";
export type { CominsSelectedCell, CominsCopyTarget, CominsSelectionCopy } from "./core/selection/copy";

export function selectedRowData<T>(state: CominsTableState<T>): T[] { return core.selectedRowData(projectReactState(state).core); }
export function selectedCellValues<T>(state: CominsTableState<T>, order: readonly CominsRowId[] = state.rowIds) {
  return core.selectedCellValues(projectReactState(state).core, order);
}
export function copySelectionData<T>(state: CominsTableState<T>, target: core.CominsCopyTarget = "auto", order: readonly CominsRowId[] = state.rowIds) {
  return core.copySelectionData(projectReactState(state).core, target, order);
}
