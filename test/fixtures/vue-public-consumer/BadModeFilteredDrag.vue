<script setup lang="ts">
import { CominsTable, type CominsTableColumn } from 'comins-table/vue';
type Row = { id: string; name: string };
const data: Row[] = [], columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name' }];
const base = { data, columns, getRowId: (row: Row) => row.id };
</script>
<template><CominsTable v-bind="base" :column-filtering="{ model: [] }" :row-props="{ draggable: true }" /></template>
