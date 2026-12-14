import type { CSSProperties, VNodeChild } from 'vue';
import type { CominsRowId } from '../model';
import type { CominsCellRenderPayload, CominsRowEventPayload, CominsTableColumn } from './types';
export type VueColumnFiltering = { model: import('../core/rows/filtering').CominsColumnFilterModel; onChangeModel?: (model: import('../core/rows/filtering').CominsColumnFilterRule[]) => void; openColumnId?: string | null; onChangeOpenColumnId?: (columnId: string | null) => void };
export type VueRowProps<TData extends object> = { disabled?: boolean | ((row: TData, index: number) => boolean); class?: string | ((row: TData, index: number) => string | undefined); style?: CSSProperties | ((row: TData, index: number) => CSSProperties | undefined); draggable?: boolean | ((row: TData, index: number) => boolean) };
export type VueRowDragTarget = { rowId?: CominsRowId; dataIndex?: number; groupId?: CominsRowId; tableId?: string; valid: boolean; tree?: import('../tree').CominsTreeMoveDestination & { position: import('../tree').CominsTreeDropPosition } };
type VueDragSource = { sourceGroupId?: CominsRowId; sourceTableId?: string };
export type VueRowDragPayload<TData extends object> = CominsRowEventPayload<TData, PointerEvent | KeyboardEvent> & VueDragSource & { target: VueRowDragTarget };
export type VueAfterRowDragPayload<TData extends object> = CominsRowEventPayload<TData, PointerEvent | KeyboardEvent | null> & VueDragSource & {
  target?: VueRowDragTarget;
  result: 'moved' | 'cancelled' | 'rejected';
  reason: 'drop' | 'unchanged' | 'escape' | 'blur' | 'pointer-cancel' | 'invalid-target' | 'stale-target' | 'duplicate-id';
};
export type VueSummary<TData extends object> = { columns: Partial<Record<string, import('../core/rows/summary').CominsSummaryBuiltin | { aggregate: import('../core/rows/summary').CominsSummaryBuiltin | ((params: { rows: readonly TData[]; values: readonly unknown[]; column: CominsTableColumn<TData> }) => VNodeChild); format?: (params: { value: VNodeChild; values: readonly unknown[]; rows: readonly TData[]; column: CominsTableColumn<TData> }) => VNodeChild; colSpan?: number; class?: string; style?: CSSProperties }>>; label?: VNodeChild; class?: string; style?: CSSProperties };
export type VueRowDetail<TData> = { row: { data: TData; dataIndex: number; id: CominsRowId; index: number } };
export type VueCellProps<TData extends object, TValue> = { disabled?: boolean | ((payload: CominsCellRenderPayload<TData,TValue>) => boolean); copyable?: boolean | ((payload: CominsCellRenderPayload<TData,TValue>) => boolean); pasteable?: boolean | ((payload: CominsCellRenderPayload<TData,TValue>) => boolean); class?: string | ((payload: CominsCellRenderPayload<TData,TValue>) => string | undefined); style?: CSSProperties | ((payload: CominsCellRenderPayload<TData,TValue>) => CSSProperties | undefined); colSpan?: number };
type GroupRenderParams<TGroup> = {
  aggregateValues: Readonly<Record<string, number | null>>;
  expanded: boolean;
  group: TGroup;
  groupId: CominsRowId;
  groupIndex: number;
  isEmpty: boolean;
  rowCount: number;
};
export type VueGrouping<TData, TGroup = unknown> = {
  groups: readonly TGroup[];
  getGroupId: (group: TGroup) => CominsRowId;
  getGroupLabel?: (group: TGroup) => VNodeChild;
  getGroupRowProps?: (params: GroupRenderParams<TGroup>) => { class?: string; style?: CSSProperties } | undefined;
  getRowGroupId: (row: TData, index: number) => CominsRowId;
  groupDraggable?: boolean;
  onChangeGroups?: (groups: TGroup[], details: {fromIndex:number;toIndex:number;groupId:CominsRowId;targetGroupId:CominsRowId;reason:'move'})=>void;
  expandedGroupIds?: readonly CominsRowId[];
  onChangeExpandedGroupIds?: (ids: CominsRowId[]) => void;
  aggregations?: Partial<Record<string, import('../core/rows/grouping').CominsRowGroupAggregation>>;
  setRowGroupId?: (params: { row: TData; rowId: CominsRowId; fromGroupId: CominsRowId; toGroupId: CominsRowId }) => TData;
  renderGroupContent?: (params: GroupRenderParams<TGroup>) => VNodeChild;
};
