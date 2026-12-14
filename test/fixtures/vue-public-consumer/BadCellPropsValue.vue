<script setup lang="ts">
import type { CominsTableColumn } from 'comins-table/vue';
type Row = { id: string; score: number };
const column: CominsTableColumn<Row> = { field: 'score', label: 'Score', cell: { props: ({ value }) => ({ class: value.toUpperCase() }) } };
void column;
</script>
<template><span /></template>
