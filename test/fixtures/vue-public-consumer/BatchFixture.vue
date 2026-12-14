<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import { CominsTable, useCominsViewport, type CominsTableColumn, type CominsTableRef, type CominsTableProps } from 'comins-table/vue';
type Row={id:string;name:string;score:number};
const rows=shallowRef<Row[]>([{id:'a',name:'Alpha',score:1},{id:'b',name:'Beta',score:2},{id:'c',name:'Gamma',score:3}]);
const columns:CominsTableColumn<Row>[]=[{field:'name',label:'Name',filter:{kind:'text'}},{field:'score',label:'Score',filter:{kind:'number'}}];
const table=ref<CominsTableRef<Row>>(),page=ref(0),mode=ref<'flat'|'tree'|'group'>('flat');
const expanded=ref<(string|number)[]>([]),groups=ref<(string|number)[]>(['all']);
const nodes=shallowRef<NonNullable<CominsTableProps<Row>['tree']>['nodes']>([{item:rows.value[0]!,children:rows.value.slice(1).map(item=>({item}))}]);
const getRowId=(row:Row)=>row.id;
const options = computed<CominsTableProps<Row>>(() => {
  const base = { data: rows.value, columns, getRowId, fillHandle: true, clipboard: true, clipboardPaste: true };
  // 모드별 완성 객체로 공개 union의 배타 관계와 Tree의 Detail 금지를 보존한다.
  if (mode.value === 'tree') return { ...base, data: [], tree: { nodes: nodes.value } };
  if (mode.value === 'group') return { ...base, rowGrouping: {
    groups: ['all', 'empty'], getGroupId: (group: unknown) => String(group), getRowGroupId: () => 'all',
    expandedGroupIds: groups.value, onChangeExpandedGroupIds: value => { groups.value = value; }, aggregations: { score: 'sum' },
  } };
  return { ...base, pagination: { pageIndex: page.value, pageSize: 1 },
    renderRowDetail: ({ row }) => `Detail ${row.data.name}`, expandedRowIds: expanded.value,
    rowDetailHeight: 80, summary: { columns: { score: 'sum' } },
  };
});
const query=ref(1);
const viewport=useCominsViewport<Row>(()=>({rowCount:1000000,queryKey:query.value,getRowId,blockSize:20,getRows:request=>Array.from({length:request.endIndex-request.startIndex},(_,offset)=>({id:`viewport-${request.startIndex+offset}`,name:`Row ${request.startIndex+offset}`,score:request.startIndex+offset}))}));
</script>
<template>
  <button data-testid="packed-page-next" @click="page=1">Next</button>
  <button data-testid="packed-mode-tree" @click="mode='tree'">Tree</button><button data-testid="packed-mode-group" @click="mode='group'">Group</button>
  <button data-testid="packed-tree-expand" @click="table?.expand()">Expand</button>
  <CominsTable ref="table" v-bind="options" data-testid="packed-batch" @change-data="rows=$event" @change-expanded-row-ids="expanded=$event" @change-tree-data="nodes=$event" />
  <CominsTable v-bind="viewport.tableProps.value" :columns="columns" :body="{height:180}" data-testid="packed-viewport" />
</template>
