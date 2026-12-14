<script setup lang="ts">
import { createCominsTableTransferCoordinator, type CominsTableProps } from 'comins-table/vue';
type Row = { id: string; rowName: string; groupId: string };
type Group = { id: string; groupTitle: string; budget: number };
type Grouping = NonNullable<CominsTableProps<Row, Group>['rowGrouping']>;
const membership: Grouping['getRowGroupId'] = (group: Group) => group.id;
void membership;
</script>
<template><span>Independent Group type rejection</span></template>
