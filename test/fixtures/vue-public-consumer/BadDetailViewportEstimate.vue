<script setup lang="ts">
import { CominsTable, useCominsViewport, type CominsTableColumn, type CominsTableProps } from 'comins-table/vue';
type Row = { id: string; name: string };
const data: Row[] = [], columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name' }];
const base = { data, columns, getRowId: (row: Row) => row.id };
const viewport = useCominsViewport<Row>(() => ({ rowCount: 0, queryKey: 'detail-estimate-negative',
  getRows: () => [], getRowId: base.getRowId }));
const validViewport = { ...base, viewportDatasource: viewport.tableProps.value.viewportDatasource } satisfies CominsTableProps<Row>;
</script>
<template><CominsTable v-bind="validViewport" :estimated-row-detail-height="180" /></template>
