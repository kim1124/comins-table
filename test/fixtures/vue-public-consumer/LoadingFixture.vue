<script setup lang="ts">
import { CominsTable, type CominsTableColumn, type CominsTableProps } from 'comins-table/vue';
type Row = { id: number; name: string };
const data: Row[] = [], columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name' }];
const getRowId = (row: Row) => row.id;
const loading: Pick<CominsTableProps<Row>, 'persistHeaderWhenEmpty' | 'skeletonRowCount'> = { persistHeaderWhenEmpty: true, skeletonRowCount: 5 };
const load: NonNullable<CominsTableProps<Row>['onLazyLoad']> = ({ offset, limit, reason, signal }) => { const count: number = offset + limit; const native: AbortSignal = signal; const kind: 'initial' | 'scroll' | 'refresh' = reason; void count; void native; void kind; };
</script>
<template><CominsTable :data="data" :columns="columns" :get-row-id="getRowId" v-bind="loading" :loading="true" :lazy-load="true" :on-lazy-load="load" /></template>
