<script setup lang="ts">
import type { CominsTableColumn } from 'comins-table/vue';
type Row = { id: string; name: string };
const column: CominsTableColumn<Row> = { field: 'name', label: 'Name', cell: { props: { style: ({ value }) => ({ color: value.toFixed(1) }) } } };
void column;
</script>
<template><span /></template>
