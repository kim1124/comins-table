<script setup lang="ts">
import type { CominsTableProps } from 'comins-table/vue';
type Row = { id: string; name: string };
const filtering: NonNullable<CominsTableProps<Row>['columnFiltering']> = { model: [], onChangeOpenColumnId: (columnId: number) => { void columnId; } };
void filtering;
</script>
<template><span /></template>
