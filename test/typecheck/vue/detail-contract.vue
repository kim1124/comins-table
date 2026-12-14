<script setup lang="ts">
import { h } from 'vue';
import { CominsTable, useCominsViewport, type CominsTableColumn, type CominsTableProps } from '../../../src/vue';
type Row = { id: string; name: string };
const data: Row[] = [{ id: 'a', name: 'Alpha' }], columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name' }];
const getRowId = (row: Row) => row.id;
const base = { data, columns, getRowId };
const props = { ...base, estimatedRowDetailHeight: 180, expandedRowIds: ['a'],
  rowDetailHeight: ({ row }) => row.data.name.length > 0 ? 'auto' : 240,
  renderRowDetail: ({ row }) => h('strong', `${row.id}:${row.index}:${row.dataIndex}:${row.data.name}`),
} satisfies CominsTableProps<Row>;
const numericFallback = { ...base, rowDetailHeight: NaN, estimatedRowDetailHeight: Infinity } satisfies CominsTableProps<Row>;
// @ts-expect-error A Detail estimate remains numeric.
const wrongEstimate: CominsTableProps<Row> = { ...base, estimatedRowDetailHeight: '180' };
// @ts-expect-error Tree mode cannot declare a dormant Detail estimate.
const treeEstimate: CominsTableProps<Row> = { ...base, tree: { nodes: [] }, estimatedRowDetailHeight: 180 };
const viewport = useCominsViewport<Row>(() => ({ rowCount: 0, queryKey: 'detail-estimate-types',
  getRows: () => [], getRowId }));
const viewportDatasource = viewport.tableProps.value.viewportDatasource;
const validViewport = { ...base, data: [], viewportDatasource } satisfies CominsTableProps<Row>;
// @ts-expect-error Sparse Viewport mode cannot declare a Detail estimate.
const viewportEstimate: CominsTableProps<Row> = { ...base, viewportDatasource, estimatedRowDetailHeight: 180 };
const badRow: CominsTableProps<Row> = { ...base, rowDetailHeight: ({ row }) => {
  // @ts-expect-error Detail payload retains the consumer's Row data.
  row.data.missing;
  return 'auto';
} };
void [numericFallback, wrongEstimate, treeEstimate, validViewport, viewportEstimate, badRow];
</script>
<template>
  <CominsTable v-bind="props" @change-expanded-row-ids="ids => ids.map(id => String(id))" />
</template>
