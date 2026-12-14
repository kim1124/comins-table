<script setup lang="ts">
import { CominsTable, type CominsTableColumn, type CominsTableProps } from '../../../src/vue';
type Row = { id: number; name: string };
const data: Row[] = [], columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name' }];
const getRowId = (row: Row) => row.id;
const loading: Pick<CominsTableProps<Row>, 'persistHeaderWhenEmpty' | 'skeletonRowCount'> = { persistHeaderWhenEmpty: true, skeletonRowCount: 5 };
const load: NonNullable<CominsTableProps<Row>['onLazyLoad']> = ({ offset, limit, reason, signal }) => { const count: number = offset + limit; const native: AbortSignal = signal; const kind: 'initial' | 'scroll' | 'refresh' = reason; void count; void native; void kind; };
</script>
<template>
  <CominsTable :data="data" :columns="columns" :get-row-id="getRowId" v-bind="loading" :loading="true" :lazy-load="true" :on-lazy-load="load" />
  <!-- @vue-expect-error Header persistence remains strictly Boolean. -->
  <CominsTable :data="data" :columns="columns" :get-row-id="getRowId" :persist-header-when-empty="'yes'" />
  <!-- @vue-expect-error Skeleton count remains numeric. -->
  <CominsTable :data="data" :columns="columns" :get-row-id="getRowId" :skeleton-row-count="'five'" />
</template>
