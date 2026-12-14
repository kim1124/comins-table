<script setup lang="ts">
import { CominsTable, useCominsViewport, type CominsTableColumn } from 'comins-table/vue';
type Row = { id: string; name: string };
const columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name' }];
const viewport = useCominsViewport<Row>(() => ({ rowCount: 0, queryKey: 'packed-modes',
  getRowId: (row: Row) => row.id, getRows: () => [] }));
</script>
<template><CominsTable v-bind="viewport.tableProps.value" :columns="columns" :pagination="{ pageSize: 2 }" /></template>
