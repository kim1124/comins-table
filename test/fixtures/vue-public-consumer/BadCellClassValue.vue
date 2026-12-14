<script setup lang="ts">
import { CominsTable, type CominsTableColumn } from 'comins-table/vue';
type Row = { id: string; score: number };
const data: Row[] = [{ id: 'a', score: 42 }];
const columns: CominsTableColumn<Row>[] = [{ field: 'score', label: 'Score', cell: { props: { class: ({ value }) => value.toUpperCase() } } }];
const getRowId = (row: Row) => row.id;
</script>
<template><CominsTable :data="data" :columns="columns" :get-row-id="getRowId" /></template>
