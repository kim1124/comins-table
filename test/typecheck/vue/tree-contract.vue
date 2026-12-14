<script setup lang="ts">
import { CominsTable, type CominsTableColumn, type CominsTableProps, type CominsTreeSlotPayload } from '../../../src/vue';
type Row = { id: string; name: string };
const columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name' }];
const nodes = [{ item: { id: 'root', name: 'Root' } }];
const getRowId = (row: Row) => row.id;
const label = (payload: CominsTreeSlotPayload<Row>) => `${payload.item.name}:${payload.path.join('.')}:${payload.depth}`;
const before: NonNullable<CominsTableProps<Row>['onBeforeRowDrag']> = ({ event }) => event instanceof KeyboardEvent ? event.key !== 'Escape' : event.button === 0;
</script>
<template>
  <CominsTable :data="[]" :columns="columns" :get-row-id="getRowId" :tree="{ nodes, rowDrag: { allowReparent: true } }" :on-before-row-drag="before">
    <template #tree-leading="payload"><span :title="label(payload)">{{ payload.item.name }}</span></template>
    <template #tree-content="{ item, DefaultContent, defaultContent }">
      {{ item.name.toUpperCase() }}<component :is="DefaultContent" /><component :is="() => defaultContent" />
      <!-- @vue-expect-error Tree slot rows retain their caller's Row fields. -->
      {{ item.missing }}
    </template>
    <template #tree-trailing="{ rowId, path }"><button type="button">{{ rowId }}:{{ path.join('.') }}</button></template>
  </CominsTable>
  <CominsTable :data="[]" :columns="columns" :get-row-id="getRowId" :tree="{ nodes }">
    <!-- @vue-expect-error Only the three explicit Tree named slots are supported. -->
    <template #tree-footer>Unsupported</template>
  </CominsTable>
  <!-- @vue-expect-error Tree decoration uses named slots, not a duplicate treeSlots prop. -->
  <CominsTable :data="[]" :columns="columns" :get-row-id="getRowId" :tree="{ nodes }" :tree-slots="{}" />
</template>
