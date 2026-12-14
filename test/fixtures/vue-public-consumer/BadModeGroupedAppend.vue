<script setup lang="ts">
import { CominsTable, type CominsTableColumn, type CominsTableProps } from 'comins-table/vue';
type Row = { id: string; name: string; groupId: string };
const data: Row[] = [], columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name' }];
const base = { data, columns, getRowId: (row: Row) => row.id };
const rowGrouping: NonNullable<CominsTableProps<Row>['rowGrouping']> = { groups: [], getGroupId: () => 'one', getRowGroupId: row => row.groupId };
</script>
<template><CominsTable v-bind="base" :row-grouping="rowGrouping" :on-lazy-load="() => undefined" /></template>
