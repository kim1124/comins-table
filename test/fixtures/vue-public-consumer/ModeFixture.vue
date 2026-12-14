<script setup lang="ts">
import { CominsTable, createCominsTableTransferCoordinator, useCominsViewport, type CominsTableColumn, type CominsTableProps } from 'comins-table/vue';
type Row = { id: string; name: string; groupId: string };
const data: Row[] = [], columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name' }];
const base = { data, columns, getRowId: (row: Row) => row.id };
const rowGrouping: NonNullable<CominsTableProps<Row>['rowGrouping']> = { groups: [{ id: 'one' }],
  getGroupId: group => (group as { id: string }).id, getRowGroupId: row => row.groupId,
  groupDraggable: true, onChangeGroups: () => undefined };
const coordinator = createCominsTableTransferCoordinator<Row>({ onTransfer: () => undefined });
const tableTransfer = { coordinator, scope: 'packed-modes', tableId: 'one' };
// sparse snapshot은 Vue 공개 controller에서 얻고 비공개 Core helper를 가져오지 않는다.
const viewport = useCominsViewport<Row>(() => ({ rowCount: 0, queryKey: 'packed-modes',
  getRowId: base.getRowId, getRows: () => [] }));
const accepted: CominsTableProps<Row>[] = [
  { ...base, pagination: { pageIndex: 1, pageSize: 2 }, tableTransfer },
  { ...base, rowGrouping, tableTransfer, renderRowDetail: () => 'Detail' },
  { ...base, rowGrouping, columnFiltering: { model: [] } },
  { ...base, columnFiltering: { model: [] }, pagination: { pageSize: 2 }, renderRowDetail: () => 'Detail' },
  { ...base, tree: { nodes: [] } },
  { ...base, ...viewport.tableProps.value, lazyLoadBatchSize: 10 },
  { ...base, pagination: { pageSize: 2 }, infiniteScroll: true, onLoadMore: () => undefined },
];
void accepted;
</script>
<template>
  <CominsTable v-bind="base" :table-transfer="tableTransfer" :pagination="{ pageIndex: 1, pageSize: 2 }" />
  <CominsTable v-bind="base" :row-grouping="rowGrouping" :column-filtering="{ model: [] }" />
  <CominsTable v-bind="viewport.tableProps.value" :columns="columns" :lazy-load-batch-size="10" />
</template>
