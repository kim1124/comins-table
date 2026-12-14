<script setup lang="ts">
import { computed, ref } from 'vue';
import { CominsTable, type CominsTableColumn, type CominsTableProps } from '../../../src/vue';
type Row = { id: string; name: string; amount: number };
const data: Row[] = [{ id: 'a', name: 'Alpha', amount: 30 }];
const columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name', filter: { kind: 'text' } }, { field: 'amount', label: 'Amount', filter: { kind: 'number' } }];
const openColumnId = ref<string | null>(null), getRowId = (row: Row) => row.id;
const props = computed<CominsTableProps<Row>>(() => ({ data, columns, getRowId, columnFiltering: {
  model: [], openColumnId: openColumnId.value,
  onChangeOpenColumnId: (columnId: string | null) => { openColumnId.value = columnId; },
} }));
const uncontrolled: NonNullable<CominsTableProps<Row>['columnFiltering']> = {
  model: [], onChangeOpenColumnId: (columnId: string | null) => { const typed: string | null = columnId; void typed; },
};
// @ts-expect-error Popup IDs are strings or explicit null, not numeric row IDs.
const badId: NonNullable<CominsTableProps<Row>['columnFiltering']> = { model: [], openColumnId: 7 };
// @ts-expect-error Popup callbacks must accept string and null rather than numeric IDs.
const badCallback: NonNullable<CominsTableProps<Row>['columnFiltering']> = { model: [], onChangeOpenColumnId: (columnId: number) => { void columnId; } };
void [uncontrolled, badId, badCallback];
</script>
<template><CominsTable v-bind="props" /></template>
