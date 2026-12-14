<script setup lang="ts">
import { CominsTable, type CominsTableColumn } from 'comins-table/vue';
type Row = { id: string; name: string };
const columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name' }];
const nodes = [{ item: { id: 'root', name: 'Root' } }];
const getRowId = (row: Row) => row.id;
</script>
<template><CominsTable :data="[]" :columns="columns" :get-row-id="getRowId" :tree="{ nodes }"><template #tree-content="{ item }">{{ item.missing }}</template></CominsTable></template>
