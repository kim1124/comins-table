<script setup lang="ts">
import { createCominsTableTransferCoordinator, type CominsTableProps } from 'comins-table/vue';
type Row = { id: string; rowName: string; groupId: string };
type Group = { id: string; groupTitle: string; budget: number };
type Grouping = NonNullable<CominsTableProps<Row, Group>['rowGrouping']>;
const rows: Row[] = [{ id: 'r', rowName: 'Name', groupId: 'g' }];
const grouping: Grouping = { groups: rows, getGroupId: group => group.id, getRowGroupId: row => row.groupId };
void grouping;
</script>
<template><span>Independent Group type rejection</span></template>
