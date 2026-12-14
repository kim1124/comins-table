<script setup lang="ts">
import type { CominsTableColumn } from 'comins-table/vue';
type Row = { id: string; score: number };
const column: CominsTableColumn<Row> = { field: 'score', label: 'Score', header: { props: { style: () => ({ color: 'red' }) } } };
void column;
</script>
<template><span /></template>
