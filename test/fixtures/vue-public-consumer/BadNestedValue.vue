<script setup lang="ts">
import { CominsTable, type CominsTableColumn } from 'comins-table/vue';
type Row = { id: string; profile: { score: number } };
const data: Row[] = [{ id: 'a', profile: { score: 42 } }];
const columns: CominsTableColumn<Row>[] = [{ field: 'profile.score', label: 'Score',
  cell: { format: ({ value }) => value.toUpperCase() } }];
const getRowId = (row: Row) => row.id;
</script>
<template><CominsTable :data="data" :columns="columns" :get-row-id="getRowId" /></template>
