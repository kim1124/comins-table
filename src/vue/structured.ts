import { flattenCominsTree, type CominsTreeNode } from '../tree';
import { getSortedCoreTree } from '../core/rows/projection';
import { createCominsGroupModel, getCominsAggregateValue, normalizeCominsRowGrouping, orderCominsGroupModel, projectCominsGroups } from '../core/rows/grouping';
import { projectVueRows } from './rows';
import type { CominsTableProps } from './types';
import type { CominsTableState } from '../core/model';
export function vueTreeItems<T>(nodes: readonly CominsTreeNode<T>[]): T[] { return nodes.flatMap(node => [node.item, ...vueTreeItems(node.children ?? [])]); }
export function projectVueEntries<T extends object, TGroup = unknown>(state: CominsTableState<T>, input: CominsTableProps<T, TGroup>, treeNodes = input.tree?.nodes) {
  type Entry = ReturnType<typeof projectVueRows<T>>[number] & { group?: { id: import('../model').CominsRowId; label: import('vue').VNodeChild; custom: boolean; props?: { class?: string; style?: import('vue').CSSProperties }; expanded: boolean; count: number; aggregateValues: Record<string, number | null> }; absoluteIndex?: number; placeholder?: boolean; tree?: import('../tree').CominsVisibleTreeRow<T> };
  const flat = projectVueRows(state, input);
  if (treeNodes) {
    const indexes = new Map(state.rows.map((row,index)=>[row,index]));
    return flattenCominsTree(getSortedCoreTree(treeNodes,state.columns,state.sortModel), (row,index) => state.rowIds[indexes.get(row)!] ?? input.getRowId(row,index), {defaultExpandAll:input.tree?.defaultExpandAll}).map((row,index):Entry=>({kind:'data',key:`data:${typeof row.rowId}:${encodeURIComponent(String(row.rowId))}`,row:row.item,rowId:row.rowId,dataIndex:indexes.get(row.item)!,visibleLeafIndex:index,visibleIndex:index,tree:row}));
  }
  if(input.viewportDatasource)return flat.map((row):Entry=>({...row,visibleIndex:input.viewportDatasource!.indices[row.dataIndex]!,absoluteIndex:input.viewportDatasource!.indices[row.dataIndex]!}));
  const config = input.rowGrouping;
  if (!config) return flat as Entry[];
  const normalized = normalizeCominsRowGrouping({columns:state.columns,config});
  const model = createCominsGroupModel({...normalized,getRowGroupId:config.getRowGroupId,rows:flat.map(row=>({data:row.row,dataIndex:row.dataIndex,id:row.rowId}))});
  const ordered = orderCominsGroupModel({model,columns:state.columns,rows:state.rows,sortModel:state.sortModel});
  const expanded = config.expandedGroupIds ?? normalized.groupIds;
  const projection = projectCominsGroups({model:ordered,rowIds:state.rowIds,expandedGroupIds:expanded});
  return projection.entries.map((entry):Entry=>{
    if(entry.kind==='data')return {...entry,row:state.rows[entry.dataIndex]!,visibleIndex:entry.visibleLeafIndex};
    const group = model.groupsById.get(entry.groupId)!;
    const aggregateValues = Object.fromEntries([...group.aggregationState].map(([key,value])=>[key,getCominsAggregateValue(value)]));
    const params = {group:group.group,groupId:entry.groupId,groupIndex:group.groupIndex,isEmpty:group.leafSourceIndexes.length===0,rowCount:group.leafSourceIndexes.length,expanded:expanded.includes(entry.groupId),aggregateValues};
    const custom = typeof config.renderGroupContent === 'function';
    // This private shared envelope carries an unused row placeholder for Group entries.
    // getRows filters Group entries; rendering/measurement/drag guard group before Row callbacks.
    // Public Group callbacks above keep the original TGroup without this storage bridge.
    return {kind:'data',key:entry.key,row:group.group as T & TGroup,rowId:entry.groupId,dataIndex:-1,visibleLeafIndex:-1,visibleIndex:-1,group:{id:entry.groupId,
      label:custom ? config.renderGroupContent!(params) : config.getGroupLabel?.(group.group) ?? String(entry.groupId),custom,props:config.getGroupRowProps?.(params),
      expanded:params.expanded,count:params.rowCount,aggregateValues}};
  });
}
