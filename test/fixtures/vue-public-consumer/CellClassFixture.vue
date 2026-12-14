<script setup lang="ts">
import { CominsTable, type CominsTableColumn } from 'comins-table/vue';
type Row = { id: string; role: string; score: number };
const data: Row[] = [{ id: 'a', role: 'Owner', score: 42 }];
const columns: CominsTableColumn<Row>[] = [
  { field: 'role', label: 'Role', cell: { props: { class: ({ value, row, column }) => `${value.toUpperCase()}-${row.data.score}-${row.index}-${row.dataIndex}-${column.id}` } } },
  { field: 'score', label: 'Score', cell: { props: { class: ({ value }) => value > 0 ? 'positive' : undefined } } },
];
const getRowId = (row: Row) => row.id;
</script>
<template><CominsTable :data="data" :columns="columns" :get-row-id="getRowId" /></template>
