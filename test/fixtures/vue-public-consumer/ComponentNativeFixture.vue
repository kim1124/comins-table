<script setup lang="ts">
import { CominsTable, type CominsTableColumn } from 'comins-table/vue';
type Row = { id: string; score: number };
const data: Row[] = [{ id: 'a', score: 3 }];
const columns: CominsTableColumn<Row>[] = [{ field: 'score', label: 'Score', cell: { components: [
  { type: 'input', props: ({ value }) => ({ type: 'number', value, required: true, min: 1, max: '9', step: 2,
    'aria-invalid': false, 'data-custom': 'packed', onFocus: (event: FocusEvent) => event.preventDefault() }) },
  { type: 'checkbox', props: { checked: true, required: true, 'data-custom': 'checkbox' } },
  { type: 'select', options: [{ label: 'Three', value: 3 }], props: { required: true, 'aria-invalid': false } },
  { type: 'radio', options: [{ label: 'Three', value: 3 }], props: { 'data-custom': 'radio' } },
  { type: 'progress', props: { value: 3, max: 9, 'data-custom': 'progress' } },
  { type: 'virtual-list', items: [{ label: 'Three', value: 3 }], props: { 'data-custom': 'list', height: 120 } },
] }, header: { components: [
  { type: 'button', props: { children: 'Action', 'aria-pressed': false, 'data-custom': 'button' } },
  { type: 'menu', items: [{ label: 'Three', value: 3 }], props: { 'data-custom': 'menu' } },
] } }];
const getRowId = (row: Row) => row.id;
</script>
<template><CominsTable :data="data" :columns="columns" :get-row-id="getRowId" /></template>
