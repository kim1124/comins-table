<script setup lang="ts">
import { createCominsTableTransferCoordinator, type CominsTableProps } from 'comins-table/vue';
type Row = { id: string; rowName: string; groupId: string };
type Group = { id: string; groupTitle: string; budget: number };
type Grouping = NonNullable<CominsTableProps<Row, Group>['rowGrouping']>;
const label: Grouping['getGroupLabel'] = group => group.missing;
void label;
</script>
<template><span>Independent Group type rejection</span></template>
