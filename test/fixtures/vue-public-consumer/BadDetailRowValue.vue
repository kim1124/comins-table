<script setup lang="ts">
import { CominsTable, type CominsTableColumn, type CominsTableProps } from 'comins-table/vue';
type Row = { id: string; name: string };
const data: Row[] = [], columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name' }];
const props = { data, columns, getRowId: (row: Row) => row.id,
  rowDetailHeight: ({ row }) => row.data.missing,
} satisfies CominsTableProps<Row>;
</script>
<template><CominsTable v-bind="props" /></template>
