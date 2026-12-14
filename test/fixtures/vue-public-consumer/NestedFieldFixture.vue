<script setup lang="ts">
import { CominsTable, type CominsTableColumn } from 'comins-table/vue';
type Row = { id: string; profile: { score: number; name: string }; optional?: { score: number } | null };
const data: Row[] = [{ id: 'a', profile: { score: 42, name: 'Alpha' } }];
const columns: CominsTableColumn<Row>[] = [
  { field: 'id', label: 'ID', cell: { format: ({ value }) => value.toUpperCase() } },
  { field: 'profile.score', label: 'Score', sort: (left, right) => left - right,
    filter: { kind: 'number', getValue: ({ value }) => value.toFixed(0) }, cell: {
      format: ({ value }) => value.toFixed(0), render: ({ value }) => value.toFixed(1),
      tooltip: ({ value }) => value.toFixed(2), parseClipboard: ({ text }) => Number(text),
      props: { class: ({ value }) => value > 0 ? 'positive' : undefined },
    } },
  { field: 'profile.name', label: 'Name', cell: { format: ({ value }) => value.toUpperCase() } },
  { field: 'optional.score', label: 'Optional', cell: { format: ({ value }) => value?.toFixed(0) } },
];
const getRowId = (row: Row) => row.id;
</script>
<template><CominsTable :data="data" :columns="columns" :get-row-id="getRowId" /></template>
