<script setup lang="ts">
import { CominsTable, createCominsTableTransferCoordinator, type CominsTableColumn } from 'comins-table/vue';
type Row = { id: string; name: string };
const data: Row[] = [], columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name' }];
const base = { data, columns, getRowId: (row: Row) => row.id };
const coordinator = createCominsTableTransferCoordinator<Row>({ onTransfer: () => undefined });
const tableTransfer = { coordinator, scope: 'packed-modes', tableId: 'one' };
</script>
<template><CominsTable v-bind="base" :table-transfer="tableTransfer" :loading-more="true" /></template>
