<script setup lang="ts">
import type { CominsTableProps } from 'comins-table/vue';
type Row = { id: string; name: string };
const filtering: NonNullable<CominsTableProps<Row>['columnFiltering']> = { model: [], openColumnId: 7 };
void filtering;
</script>
<template><span /></template>
