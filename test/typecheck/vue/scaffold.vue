<script setup lang="ts">
import { CominsTable, type CominsTableColumn } from '../../../src/vue';
type Row = { id: string; name: string };
const data: Row[] = [{ id: 'a', name: 'Alpha' }];
const columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name' }];
const getRowId = (row: Row) => row.id;
</script>
<template>
  <CominsTable :data="data" :columns="columns" :get-row-id="getRowId" :virtualized="false">
    <template #cell="{ row, value }">{{ row.data.name.toUpperCase() }} {{ typeof value === 'string' ? value.toUpperCase() : String(value) }}</template>
  </CominsTable>
</template>
