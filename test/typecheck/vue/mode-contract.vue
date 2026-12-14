<script setup lang="ts">
import { CominsTable, createCominsTableTransferCoordinator, type CominsTableColumn, type CominsTableProps } from '../../../src/vue';
import { createCominsViewportData } from '../../../src/core/viewport/data';
type Row = { id: string; name: string; groupId: string };
const data: Row[] = [], columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name' }];
const getRowId = (row: Row) => row.id;
const base = { data, columns, getRowId };
const tree = { nodes: [{ item: { id: 'a', name: 'Alpha', groupId: 'one' } }] };
const rowGrouping: NonNullable<CominsTableProps<Row>['rowGrouping']> = {
  groups: [{ id: 'one' }], getGroupId: group => (group as { id: string }).id,
  getRowGroupId: row => row.groupId, groupDraggable: true, onChangeGroups: () => undefined,
};
const columnFiltering = { model: [] };
const coordinator = createCominsTableTransferCoordinator<Row>({ onTransfer: () => undefined });
const tableTransfer = { coordinator, scope: 'mode-types', tableId: 'one' };
const viewportDatasource = { data: createCominsViewportData<Row>({ revision: 'types', rowCount: 0 }),
  indices: [], onRequest: () => undefined, onChangeData: () => undefined };
const accepted: CominsTableProps<Row>[] = [
  { ...base, pagination: { pageIndex: 1, pageSize: 2 }, tableTransfer, rowProps: { draggable: true } },
  { ...base, columnFiltering, pagination: { pageSize: 2 }, renderRowDetail: () => 'Detail' },
  { ...base, rowGrouping, tableTransfer, renderRowDetail: () => 'Detail' },
  { ...base, rowGrouping, columnFiltering },
  { ...base, tree }, { ...base, viewportDatasource, virtualized: true, lazyLoadBatchSize: 10 },
  { ...base, pagination: { pageSize: 2 }, infiniteScroll: true, onLoadMore: () => undefined },
];
// @ts-expect-error Tree cannot enable append loading.
const treeAppend: CominsTableProps<Row> = { ...base, tree, lazyLoad: true };
// @ts-expect-error A defined callback is an append contract even without its flag.
const groupCallback: CominsTableProps<Row> = { ...base, rowGrouping, onLazyLoad: () => undefined };
// @ts-expect-error Filtered tables cannot declare Row drag.
const filteredDrag: CominsTableProps<Row> = { ...base, columnFiltering, rowProps: { draggable: true } };
// @ts-expect-error React-compatible Filtered types forbid even explicit false; JS remains tolerant.
const filteredFalseDrag: CominsTableProps<Row> = { ...base, columnFiltering, rowProps: { draggable: false } };
// @ts-expect-error Group and Filter together still forbid Row drag.
const filteredGroupDrag: CominsTableProps<Row> = { ...base, rowGrouping, columnFiltering, rowProps: { draggable: true } };
// @ts-expect-error Grouped pagination is unavailable.
const groupedPage: CominsTableProps<Row> = { ...base, rowGrouping, pagination: { pageSize: 2 } };
// @ts-expect-error Transfer cannot carry append loading state.
const transferLoading: CominsTableProps<Row> = { ...base, tableTransfer, loadingMore: true };
// @ts-expect-error React-compatible restricted types forbid explicit false append props.
const groupFalseAppend: CominsTableProps<Row> = { ...base, rowGrouping, lazyLoad: false };
// @ts-expect-error Tree cannot carry append tuning configuration.
const treeTuning: CominsTableProps<Row> = { ...base, tree, lazyLoadBatchSize: 10 };
// @ts-expect-error Viewport cannot use pagination.
const viewportPage: CominsTableProps<Row> = { ...base, viewportDatasource, pagination: { pageSize: 2 } };
// @ts-expect-error Viewport cannot carry an append callback.
const viewportAppend: CominsTableProps<Row> = { ...base, viewportDatasource, onLoadMore: () => undefined };
// @ts-expect-error Tree cannot carry Detail state without a renderer either.
const treeDetail: CominsTableProps<Row> = { ...base, tree, expandedRowIds: ['a'] };
// @ts-expect-error Tree and Group are mutually exclusive.
const treeGroup: CominsTableProps<Row> = { ...base, tree, rowGrouping };
// @ts-expect-error Filtered tables cannot participate in Transfer.
const filterTransfer: CominsTableProps<Row> = { ...base, columnFiltering, tableTransfer };
void [accepted, treeAppend, groupCallback, filteredDrag, filteredFalseDrag, filteredGroupDrag, groupedPage,
  transferLoading, groupFalseAppend, treeTuning, viewportPage, viewportAppend, treeDetail, treeGroup, filterTransfer];
</script>
<template>
  <CominsTable v-bind="base" :pagination="{ pageIndex: 1, pageSize: 2 }" :table-transfer="tableTransfer" />
  <CominsTable v-bind="base" :row-grouping="rowGrouping" :column-filtering="columnFiltering" />
  <!-- @vue-expect-error Tree and Lazy are incompatible in actual SFC props. -->
  <CominsTable v-bind="base" :tree="tree" :lazy-load="true" />
  <!-- @vue-expect-error Group cannot silently accept an unused Lazy callback. -->
  <CominsTable v-bind="base" :row-grouping="rowGrouping" :on-lazy-load="() => undefined" />
  <!-- @vue-expect-error Filtered leaf dragging is unavailable. -->
  <CominsTable v-bind="base" :column-filtering="columnFiltering" :row-props="{ draggable: true }" />
  <!-- @vue-expect-error Transfer cannot carry loadingMore. -->
  <CominsTable v-bind="base" :table-transfer="tableTransfer" :loading-more="true" />
  <!-- @vue-expect-error Viewport cannot use pagination. -->
  <CominsTable v-bind="base" :viewport-datasource="viewportDatasource" :pagination="{ pageSize: 2 }" />
</template>
