import { onScopeDispose, shallowRef, watch } from 'vue';
import type { CominsColumnLayout, CominsSelectionState, CominsSortModel, CominsSortState } from '../model';
import type { CominsTableState } from '../core/model';
import { applyCominsColumnLayout, serializeCominsColumnLayout } from '../core/layout/columns';
import { getCoreStateChanges } from '../core/state/changes';
import { reconcileCoreState } from '../core/state/reconcile';
import {
  clearCominsSortState, createCominsTableState, defaultGetRowId,
  setCominsSortModel, setCominsSortState, getCominsSortedRowIndexes,
} from '../core/state/table';
import { getCominsVisibleColumns } from '../core/layout/columns';
import { getCominsCellValue } from '../core/state/table';
import { createEmptySelection, getCominsSelectedCellRange, selectRows } from '../core/selection/state';
import { normalizeVueColumns, projectVueColumn, projectVueColumnGroups, validateVueTableInput, validateVuePinned } from './model';
import { reduceCominsViewportData } from '../core/viewport/data';
import { projectVueEntries, vueTreeItems } from './structured';
import { flattenCominsTree, moveCominsTreeNode, toggleCominsTreeNode, updateCominsTreeItem, type CominsTreeNode } from '../tree';
import { fillCominsCellRange } from '../core/editing/clipboard';
import { projectVueClipboardState } from './clipboard-bridge';
import { resolveCoreTreeDropContext } from '../core/selection/navigation';
import { moveCominsRowGroup } from '../core/rows/grouping';
import { moveCominsRowToGroup, moveCominsRow } from '../core/state/table';
import { createVueClipboardBridge } from './clipboard-bridge';
import { projectVueRows } from './rows';
import type { CominsTableProps, CominsTableRef } from './types';
import { canPreserveSelection } from '../table-state';

export type VueStateCallbacks<TData extends object> = {
  isEditable?: () => boolean;
  onChangeTreeData?: (nodes: CominsTreeNode<TData>[]) => void;
  onClipboardError?: (error: Error) => void;
  onChangeData?: (data: TData[]) => void;
  onChangeSelection?: (selection: CominsSelectionState) => void;
  onChangeColumnLayout?: (layout: CominsColumnLayout) => void;
  onChangeSort?: (sort: CominsSortState | null) => void;
  onChangeSortModel?: (sortModel: CominsSortModel) => void;
};

function snapshotLayout<TData>(state: CominsTableState<TData>): CominsColumnLayout {
  const layout = serializeCominsColumnLayout(state);
  return { ...layout, ...(layout.groups ? { groups: Object.fromEntries(Object.entries(layout.groups).map(([id, value]) => [id, { ...value }])) } : {}), columns: Object.fromEntries(Object.entries(layout.columns).map(([id, value]) => [id, { ...value }])) };
}

function normalizeInputColumns<TData extends object, TGroup = unknown>(input: CominsTableProps<TData, TGroup>) {
  return normalizeVueColumns(input.columns).map((column, index) =>
    input.tree && index === 0 ? { ...column, lockPosition: true } : column);
}

/** Notifications share the Core comparator and the established React order. */
export function notifyVueStateChanges<TData extends object>(
  current: CominsTableState<TData>, next: CominsTableState<TData>,
  callbacks: VueStateCallbacks<TData>, options: { inputChange?: boolean; columnLayoutChanged?: boolean } = {},
) {
  const changes = getCoreStateChanges(current, next, options);
  if (!options.inputChange && changes.data) callbacks.onChangeData?.(next.rows);
  if (changes.selection) callbacks.onChangeSelection?.(next.selection);
  if (!options.inputChange && changes.columnLayout) callbacks.onChangeColumnLayout?.(snapshotLayout(next));
  if (changes.sort) callbacks.onChangeSort?.(next.sort);
  if (changes.sortModel) callbacks.onChangeSortModel?.(next.sortModel);
}

/** Keep only external reference snapshots. No deep watch or proxy unwrapping. */
export function createVueStateBridge<TData extends object, TGroup = unknown>(
  initialInput: CominsTableProps<TData, TGroup>, initialCallbacks: VueStateCallbacks<TData> = {},
) {
  validateVueTableInput(initialInput);
  const initialViewport = Boolean(initialInput.viewportDatasource);
  let settings = { ...initialInput };
  const localGroups = shallowRef<readonly import('../model').CominsRowId[] | undefined>(initialInput.rowGrouping?.expandedGroupIds);
  const treeNodes = shallowRef(initialInput.tree?.nodes);
  let entriesCache: { keys: readonly unknown[]; value: ReturnType<typeof projectVueEntries<TData, TGroup>> } | undefined;
  const getEntries = (current = state.value) => {
    const keys = [current.rows,current.rowIds,current.columns,current.sortModel,current.columnOrder,settings,treeNodes.value,localGroups.value];
    if(entriesCache && keys.every((value,index)=>value===entriesCache!.keys[index]))return entriesCache.value;
    const effective=settings.rowGrouping && settings.rowGrouping.expandedGroupIds===undefined && localGroups.value ? {...settings,rowGrouping:{...settings.rowGrouping,expandedGroupIds:localGroups.value}} : settings;
    const value=projectVueEntries(current,effective,treeNodes.value);entriesCache={keys,value};return value;
  };
  const getRows = (current = state.value) => getEntries(current).filter(row => !row.group);
  let input: Pick<CominsTableProps<TData, TGroup>, 'data' | 'columns' | 'columnGroups' | 'getRowId' | 'showHeader' | 'tree'> | null = {
    data: initialInput.data, columns: initialInput.columns, columnGroups: initialInput.columnGroups,
    tree: initialInput.tree, getRowId: initialInput.getRowId, showHeader: initialInput.showHeader,
  };
  let callbacks: VueStateCallbacks<TData> = initialCallbacks;
  const columns = shallowRef(normalizeInputColumns(initialInput));
  const state = shallowRef(createCominsTableState({
    columnGroups: projectVueColumnGroups(initialInput.columnGroups),
    rows: initialInput.tree ? vueTreeItems(initialInput.tree.nodes) : initialInput.data, columns: columns.value.map(column => initialViewport ? {...projectVueColumn(column),sort:false,filter:undefined}:projectVueColumn(column)),
    getRowId: initialInput.getRowId, showHeader: initialInput.showHeader,
  }));
  let columnOrderHistory = [...state.value.columnOrder];

  function reconcileTreeSelection(current: CominsTableState<TData>, previousRowIds: readonly import('../model').CominsRowId[]) {
    if (!settings.tree) return current;
    const selection = current.selection;
    if ((!selection.rowIds.length && !selection.cell && !selection.cells?.length && !selection.range)
      || canPreserveSelection({ ...current, rowIds: previousRowIds }, { columns: current.columns, rowIds: getRows(current).map(row => row.rowId) })) return current;
    return { ...current, selection: createEmptySelection() };
  }

  function applyTreeNodes(nodes: readonly CominsTreeNode<TData>[]) {
    const current = state.value, previousRowIds = getRows(current).map(row => row.rowId);
    treeNodes.value = nodes;
    const next = reconcileTreeSelection(current, previousRowIds);
    if (next !== current) {
      state.value = next;
      callbacks.onChangeSelection?.(next.selection);
    }
  }

  function assertActive() {
    if (!input) throw new Error('Vue Table state bridge is disposed');
  }

  function commit(update: (current: CominsTableState<TData>) => CominsTableState<TData>,
    options: { columnLayoutChanged?: boolean } = {}) {
    assertActive();
    const current = state.value;
    const next = update(current);
    // Write before calling the parent. A following command, even inside a
    // callback, must calculate from this result rather than the last props.
    state.value = next;
    notifyVueStateChanges(current, next, { ...callbacks, onChangeData: rows => {
      const viewport=settings.viewportDatasource;
      if(viewport){const changes=rows.flatMap((row,index)=>row!==current.rows[index] && viewport.indices[index]!==undefined?[{index:viewport.indices[index]!,row}]:[]);if(changes.length)viewport.onChangeData(reduceCominsViewportData(viewport.data,{type:'patch',changes}));}
      else if(treeNodes.value){let nodes=[...treeNodes.value];rows.forEach((row,index)=>{if(row!==current.rows[index])nodes=updateCominsTreeItem(nodes,current.rowIds[index]!,settings.getRowId,()=>row);});treeNodes.value=nodes;callbacks.onChangeTreeData?.(nodes);}
      else callbacks.onChangeData?.(rows);
    } }, options);
  }

  function syncInput(nextInput: CominsTableProps<TData, TGroup>) {
    assertActive();
    validateVueTableInput(nextInput);
    const previousInput = input!;
    const previousRowIds = settings.tree ? getRows().map(row => row.rowId) : [];
    const nextColumns = normalizeInputColumns(nextInput);
    const current = state.value;
    const result = reconcileCoreState({
      current,
      nextInput: {
        columnGroups: projectVueColumnGroups(nextInput.columnGroups),
        rows: nextInput.tree ? vueTreeItems(nextInput.tree.nodes) : nextInput.data, columns: nextColumns.map(column=>nextInput.viewportDatasource?{...projectVueColumn(column),sort:false,filter:undefined}:projectVueColumn(column)),
        getRowId: nextInput.getRowId, showHeader: nextInput.showHeader,
      },
      columnOrderHistory,
      dataChanged: nextInput.data !== previousInput.data || nextInput.tree?.nodes !== previousInput.tree?.nodes,
      getRowIdChanged: nextInput.getRowId !== previousInput.getRowId,
    });
    if (nextInput.tree?.nodes !== previousInput.tree?.nodes) treeNodes.value = nextInput.tree?.nodes;
    settings = { ...nextInput };
    input = { data: nextInput.data, columns: nextInput.columns, columnGroups: nextInput.columnGroups,
      getRowId: nextInput.getRowId, showHeader: nextInput.showHeader, tree: nextInput.tree };
    columnOrderHistory = result.columnOrderHistory;
    columns.value = nextColumns;
    const next = reconcileTreeSelection(result.state, previousRowIds);
    state.value = next;
    notifyVueStateChanges(current, next, callbacks, { inputChange: true });
  }

  function setSelectedRows(indexes: readonly number[]) {
    commit(current => {
      const rows = getRows(current);
      return selectRows(current, indexes.flatMap(index => {
        const row = rows[index];
        const disabled=settings.rowProps?.disabled;return row && !(typeof disabled==='function'?disabled(row.row,row.visibleIndex):disabled) ? [row.rowId] : [];
      }));
    });
  }

  const absoluteIndex=(id:import('../model').CominsRowId)=>settings.viewportDatasource?.indices[state.value.rowIds.indexOf(id)];
  const isRowDisabled=(row:TData,index:number)=>{const value=settings.rowProps?.disabled;return typeof value==='function'?value(row,settings.viewportDatasource?.indices[index]??index):value===true;};
  function assertLoaded(range:import('../model').CominsCellRange){if(!settings.viewportDatasource)return;const first=state.value.rowIds.indexOf(range.anchor.rowId),last=state.value.rowIds.indexOf(range.focus.rowId),indices=settings.viewportDatasource.indices;for(let index=Math.min(first,last)+1;index<=Math.max(first,last);index++)if(indices[index]!==indices[index-1]!+1)throw new Error('Fill requires a contiguous loaded Viewport range');}
  const clipboard = createVueClipboardBridge({ getState: () => { assertActive(); return state.value; }, getColumns: () => columns.value, getRows, isRowDisabled, absoluteIndex, commit, report: error => callbacks.onClipboardError?.(error) });

  function moveTree(sourceId: import('../model').CominsRowId,targetId: import('../model').CominsRowId,position: import('../tree').CominsTreeDropPosition) {
    if(!treeNodes.value)return false;
    const entries=flattenCominsTree(treeNodes.value,settings.getRowId,{defaultExpandAll:settings.tree?.defaultExpandAll});
    const context=resolveCoreTreeDropContext({entries,sourceId,targetId,position});if(!context || settings.tree?.rowDrag?.canDrop?.(context)===false)return false;
    const nodes=moveCominsTreeNode(treeNodes.value,sourceId,context.destination,settings.getRowId,{allowReparent:settings.tree?.rowDrag?.allowReparent});
    if(nodes===treeNodes.value)return false;applyTreeNodes(nodes);callbacks.onChangeTreeData?.([...nodes]);return true;
  }
  function moveGroup(sourceId: import('../model').CominsRowId,targetId: import('../model').CominsRowId) {
    const config=settings.rowGrouping;if(!config?.groupDraggable || !config.onChangeGroups)return false;
    const groups=moveCominsRowGroup({groups:config.groups,getGroupId:config.getGroupId,sourceGroupId:sourceId,targetGroupId:targetId,position:'before'});
    config.onChangeGroups(groups,{groupId:sourceId,targetGroupId:targetId,fromIndex:config.groups.findIndex(group=>config.getGroupId(group)===sourceId),toIndex:groups.findIndex(group=>config.getGroupId(group)===sourceId),reason:'move'});return true;
  }
  function toggleTree(id: import('../model').CominsRowId) {
    if (!treeNodes.value) return;
    applyTreeNodes(toggleCominsTreeNode(treeNodes.value,id,settings.getRowId,{defaultExpandAll:settings.tree?.defaultExpandAll}));
    callbacks.onChangeTreeData?.([...treeNodes.value]);
  }
  function treeExpand(ids: readonly import('../model').CominsRowId[] | undefined, expanded: boolean) {
    if(!treeNodes.value)return;
    type RowId = import('../model').CominsRowId;
    type Entry = { node: CominsTreeNode<TData>; id: RowId; ancestors: readonly RowId[] };
    const entries: Entry[] = [], byNode = new Map<CominsTreeNode<TData>, RowId>();
    let index = 0;
    const collect = (nodes: readonly CominsTreeNode<TData>[], ancestors: readonly RowId[]) => {
      for (const node of nodes) {
        const id = settings.getRowId(node.item, index++);
        entries.push({ node, id, ancestors }); byNode.set(node, id);
        if (node.children?.length) collect(node.children, [...ancestors, id]);
      }
    };
    collect(treeNodes.value, []);
    const chosen = ids ? new Set(ids) : null;
    const targets = entries.filter(entry => entry.node.children?.length && (!chosen || chosen.has(entry.id)));
    const targetIds = new Set(targets.map(entry => entry.id));
    const effective = new Map(entries.map(entry => [entry.id, entry.node.expand ?? settings.tree?.defaultExpandAll ?? false]));
    const changes = new Map<RowId, boolean>();
    for (const entry of targets) {
      // Targeted expansion cannot silently open a descendant beneath a folded
      // ancestor. An explicit parent+child request may open that complete path.
      const reachable = !expanded || !chosen || entry.ancestors.every(id => effective.get(id) === true || targetIds.has(id));
      if (reachable && effective.get(entry.id) !== expanded) changes.set(entry.id, expanded);
    }
    if (!changes.size) return;
    const visit = (nodes: readonly CominsTreeNode<TData>[]): readonly CominsTreeNode<TData>[] => {
      let changed = false;
      const next = nodes.map(node => {
        const id = byNode.get(node), expand = id === undefined ? undefined : changes.get(id);
        const children = node.children ? visit(node.children) : node.children;
        if (expand === undefined && children === node.children) return node;
        changed = true;
        return { ...node, children, ...(expand === undefined ? {} : { expand }) };
      });
      return changed ? next : nodes;
    };
    applyTreeNodes(visit(treeNodes.value)); callbacks.onChangeTreeData?.([...treeNodes.value]);
  }
  function groupExpand(ids: readonly import('../model').CominsRowId[] | undefined, expanded: boolean) {
    const config=settings.rowGrouping;if(!config)return;
    const all=config.groups.map(config.getGroupId),current=new Set(config.expandedGroupIds ?? localGroups.value ?? all);
    for(const id of ids ?? all)if(expanded)current.add(id);else current.delete(id);
    if(config.expandedGroupIds===undefined)localGroups.value=[...current];
    config.onChangeExpandedGroupIds?.([...current]);
  }
  function toggleGroup(id:import('../model').CominsRowId){const config=settings.rowGrouping;if(!config)return;const all=config.groups.map(config.getGroupId),expanded=config.expandedGroupIds??localGroups.value??all;groupExpand([id],!expanded.includes(id));}
  function moveRowToGroup(sourceRowId: import('../model').CominsRowId, targetGroupId: import('../model').CominsRowId) {
    const config = settings.rowGrouping;
    if (!config || !config.groups.some(group => config.getGroupId(group) === targetGroupId)) return false;
    const before = state.value.rows;
    // 그룹 헤더에는 데이터 행이 없으므로 행 인덱스 대신 그룹 ID를 Core에 전달한다.
    commit(current => moveCominsRowToGroup(current, { getRowGroupId: config.getRowGroupId,
      setRowGroupId: config.setRowGroupId, sourceRowId, targetGroupId }));
    return state.value.rows !== before;
  }
  // Expose completed commands only; unsupported modes fail before committing.
  const ref: CominsTableRef<TData> = {
    expand: ids=>treeExpand(ids,true), fold: ids=>treeExpand(ids,false), expandGroups: ids=>groupExpand(ids,true), foldGroups: ids=>groupExpand(ids,false),
    copySelection: clipboard.copySelection,
    setMoveTargetRow: (targetIdx, sourceIdx) => {
      // Filtered Group도 leaf 이동을 허용하지 않으므로 구조별 분기 전에 차단한다.
      if (settings.viewportDatasource || settings.columnFiltering) return;
      if (settings.tree || settings.rowGrouping) {
        const rows = getRows(), source = rows[sourceIdx], target = rows[targetIdx];
        if (!source || !target) return;
        if (settings.tree) { moveTree(source.rowId, target.rowId, 'before'); return; }
        const config = settings.rowGrouping!;
        commit(current => moveCominsRowToGroup(current, { getRowGroupId: config.getRowGroupId,
          setRowGroupId: config.setRowGroupId, sourceRowId: source.rowId, targetRowId: target.rowId,
          targetGroupId: config.getRowGroupId(target.row, target.dataIndex) }));
        return;
      }
      commit(current => {
        if (targetIdx < 0 || sourceIdx < 0) return current;
        const visible = getRows(current), source = visible[sourceIdx], target = visible[targetIdx];
        if (!source || !target) return current;
        const order = getCominsSortedRowIndexes(current);
        const targetPosition = order.findIndex(index => current.rowIds[index] === target.rowId);
        if (targetPosition < 0) return current;
        const ordered = { ...current, rows: order.map(index => current.rows[index]!),
          rowIds: order.map(index => current.rowIds[index]!), sort: null, sortModel: [] };
        // Core performs the immutable move; the adapter supplies the displayed
        // order and clears sorting, matching the public React Ref semantics.
        const next = moveCominsRow(ordered, source.rowId, targetPosition);
        return { ...next, selection: current.selection };
      });
    },
    fillSelection: direction => {
      if (!['down', 'right'].includes(direction)) throw new Error('Invalid fill direction');
      if (settings.loading || settings.loadingMore || settings.cellSelection === false || !callbacks.onChangeData || callbacks.isEditable?.() === false) return false;
      let changed = false;
      try { commit(current => {
        const range = current.selection.range; if (!range) return current; assertLoaded(range);
        const order = getRows(current).map(row => row.rowId), columnsInOrder = getCominsVisibleColumns(current);
        const y = [order.indexOf(range.anchor.rowId), order.indexOf(range.focus.rowId)].sort((a,b) => a-b);
        const x = [columnsInOrder.findIndex(column => column.id === range.anchor.columnId), columnsInOrder.findIndex(column => column.id === range.focus.columnId)].sort((a,b) => a-b);
        if (x[0]! < 0 || y[0]! < 0) return current;
        const source = { anchor: { rowId: order[y[0]!]!, columnId: columnsInOrder[x[0]!]!.id }, focus: { rowId: order[direction === 'down' ? y[0]! : y[1]!]!, columnId: columnsInOrder[direction === 'right' ? x[0]! : x[1]!]!.id } };
        const projected = projectVueClipboardState(current, columns.value, order, isRowDisabled, absoluteIndex);
        const next = fillCominsCellRange(projected, { source, target: range }, order);
        changed = next.rows !== current.rows; return changed ? { ...next, columns: current.columns } : current;
      }); } catch (error) { callbacks.onClipboardError?.(error instanceof Error ? error : new Error('Fill failed')); }
      return changed;
    },
    getColumnLayout: () => snapshotLayout(state.value),
    setColumnLayout: layout => {
      for (const column of Object.values(layout.columns)) validateVuePinned(column.pinned);
      for (const group of Object.values(layout.groups ?? {})) validateVuePinned(group.pinned);
      commit(current => applyCominsColumnLayout(current, layout), { columnLayoutChanged: true });
    },
    clearSort: () => commit(clearCominsSortState),
    getSortModel: () => state.value.sortModel.map(rule => ({ ...rule })),
    getSortState: () => state.value.sort ? { ...state.value.sort } : null,
    setSortModel: sortModel => commit(current => setCominsSortModel(current, sortModel)),
    setSortState: sort => commit(current => setCominsSortState(current, sort)),
    getSelectedCells: () => {
      const current = state.value;
      const cells = current.selection.range
        ? getCominsSelectedCellRange(current, current.selection.range, getRows(current).map(row => row.rowId))
        : current.selection.cells ?? (current.selection.cell ? [current.selection.cell] : []);
      const rows = new Map(current.rowIds.map((id, index) => [id, current.rows[index]]));
      const visible = new Set(getCominsVisibleColumns(current).map(column => column.id));
      return cells.flatMap(cell => {
        const row = rows.get(cell.rowId);
        return row === undefined || !visible.has(cell.columnId) ? [] : [{ ...cell, value: getCominsCellValue(current, row, cell.columnId) }];
      });
    },
    getSelectedRows: () => {
      const selected = new Set(state.value.selection.rowIds);
      return state.value.rows.filter((_row, index) => selected.has(state.value.rowIds[index]!));
    },
    getSelection: () => {
      const selection = state.value.selection;
      return { ...selection, rowIds: [...selection.rowIds],
        cell: selection.cell ? { ...selection.cell } : null,
        cells: selection.cells?.map(cell => ({ ...cell })),
        range: selection.range ? { anchor: { ...selection.range.anchor }, focus: { ...selection.range.focus } } : null };
    },
    setSelectedRow: index => setSelectedRows([index]),
    setSelectedRows,
  };

  function fill(source: import('../model').CominsCellRange, target: import('../model').CominsCellRange) {
    let changed = false;
    if (settings.loading || settings.loadingMore || settings.cellSelection === false || !callbacks.onChangeData || callbacks.isEditable?.() === false) return false;
    try { commit(current => { assertLoaded(target);const order = getRows(current).map(row => row.rowId); const projected = projectVueClipboardState(current, columns.value, order, isRowDisabled, absoluteIndex); const next = fillCominsCellRange(projected, {source,target}, order); changed = current.rows !== next.rows; return changed ? {...next,columns:current.columns} : current; }); } catch(error) { callbacks.onClipboardError?.(error instanceof Error ? error : new Error('Fill failed')); }
    return changed;
  }
  function dispose() {
    if (!input) return;
    input = null;
    settings = {data:[],columns:[],getRowId:defaultGetRowId};
    treeNodes.value = undefined;
    localGroups.value = undefined;
    callbacks = {};
    entriesCache = undefined;
    columnOrderHistory = [];
    columns.value = [];
    state.value = { ...state.value, rows: [], rowIds: [], columns: [], columnGroups: [],
      columnOrder: [], columnState: {}, columnGroupState: {}, getRowId: defaultGetRowId,
      selection: createEmptySelection(), sort: null, sortModel: [] };
  }

  return { state, columns, ref, fill, getEntries, toggleTree, toggleGroup, moveTree, moveGroup, moveRowToGroup, commit, clipboard, syncInput, getRows: () => getRows(), getTreeNodes: () => treeNodes.value, dispose };
}

/** Component integration tracks replacement-based inputs synchronously. */
export function useVueStateBridge<TData extends object, TGroup = unknown>(
  getInput: () => CominsTableProps<TData, TGroup>, callbacks: VueStateCallbacks<TData> = {}, flush: 'sync' | 'pre' = 'sync',
) {
  const bridge = createVueStateBridge(getInput(), callbacks);
  const stop = watch(() => {
    const input = getInput();
    return [input.data, input.columns, input.columnGroups, input.getRowId, input.showHeader, input.virtualized, input.pagination, input.columnFiltering, input.tree, input.rowGrouping, input.rowProps] as const;
  }, () => bridge.syncInput(getInput()), { flush });
  onScopeDispose(() => { stop(); bridge.dispose(); });
  return bridge;
}
