<script setup lang="ts">
import { createCominsTableTransferCoordinator, type CominsTableProps } from 'comins-table/vue';
type Row = { id: string; rowName: string; groupId: string };
type Group = { id: string; groupTitle: string; budget: number };
type Grouping = NonNullable<CominsTableProps<Row, Group>['rowGrouping']>;
type OtherGroup = { id: string; unrelated: boolean };
const coordinator = createCominsTableTransferCoordinator<Row, OtherGroup>({ onTransfer: () => undefined });
const config: NonNullable<CominsTableProps<Row, Group>['tableTransfer']> = { coordinator, scope: 'bad', tableId: 'bad' };
void config;
</script>
<template><span>Independent Group type rejection</span></template>
