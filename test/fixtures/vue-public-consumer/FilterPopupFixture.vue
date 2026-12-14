<script setup lang="ts">
import { computed, ref } from 'vue';
import { CominsTable, type CominsTableColumn, type CominsTableProps } from 'comins-table/vue';
type Row = { id: string; name: string; amount: number };
const data: Row[] = [{ id: 'a', name: 'Alpha', amount: 30 }];
const columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name', filter: { kind: 'text' } }, { field: 'amount', label: 'Amount', filter: { kind: 'number' } }];
const open = ref<string | null | undefined>(null), getRowId = (row: Row) => row.id;
const props = computed<CominsTableProps<Row>>(() => ({ data, columns, getRowId, columnFiltering: {
  model: [], openColumnId: open.value,
  onChangeOpenColumnId: columnId => { const typed: string | null = columnId; open.value = typed; },
} }));
const uncontrolled: NonNullable<CominsTableProps<Row>['columnFiltering']> = { model: [], onChangeOpenColumnId: columnId => { const typed: string | null = columnId; void typed; } };
void uncontrolled;
</script>
<template><CominsTable v-bind="props" /></template>
