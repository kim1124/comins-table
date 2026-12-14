<script setup lang="ts">
import { h, shallowRef } from 'vue';
import { CominsTable, createCominsTableTransferCoordinator, type CominsTableColumn, type CominsTableProps } from 'comins-table/vue';
type Row = { id: string; rowName: string; groupId: string };
type Group = { id: string; groupTitle: string; budget: number };
const data: Row[] = [{ id: 'r', rowName: 'Alpha', groupId: 'g' }];
const groups = shallowRef<Group[]>([{ id: 'g', groupTitle: 'Team', budget: 500 }]);
const columns: CominsTableColumn<Row>[] = [{ field: 'rowName', label: 'Name', cell: { format: ({ value }) => value.toUpperCase() } }];
const getRowId = (row: Row) => row.id;
const coordinator = createCominsTableTransferCoordinator<Row, Group>({ onTransfer: result => {
  const next: Group[] | undefined = result.target.groups; if (next) groups.value = next;
}, onTransferRejected: payload => {
  const conflict = payload.rejection?.conflict;
  if (conflict?.kind === 'group') conflict.source.group.groupTitle.toUpperCase();
} });
const grouping: NonNullable<CominsTableProps<Row, Group>['rowGrouping']> = {
  groups: groups.value, getGroupId: group => group.id, getGroupLabel: group => group.groupTitle,
  getRowGroupId: row => row.groupId, onChangeGroups: next => { groups.value = next; },
  getGroupRowProps: ({ group }) => ({ class: group.groupTitle }),
  renderGroupContent: ({ group }) => h('strong', `${group.groupTitle}/${group.budget.toFixed(0)}`),
};
const typedProps: CominsTableProps<Row, Group> = { data, columns, getRowId, rowGrouping: grouping,
  tableTransfer: { coordinator, scope: 'groups', tableId: 'typed' } };
function renderTypedGroups() { return h(CominsTable<Row, Group>, typedProps); }
const legacy: CominsTableProps<Row> = { data, columns, getRowId, rowGrouping: {
  groups: groups.value, getGroupId: group => typeof group === 'object' && group !== null && 'id' in group && typeof group.id === 'string' ? group.id : '',
  getRowGroupId: row => row.groupId,
} };
const legacyCoordinator = createCominsTableTransferCoordinator<Row>({ onTransfer: result => {
  const untyped: unknown[] | undefined = result.target.groups; void untyped;
} });
void [renderTypedGroups, legacy, legacyCoordinator];
function rowName(row: Row) { return row.rowName; }
</script>
<template>
  <CominsTable v-bind="typedProps" />
  <!-- Existing Row slots must remain Row-valued when the component infers TGroup. -->
  <CominsTable :data="data" :columns="columns" :get-row-id="getRowId" :row-grouping="grouping"
    :table-transfer="{ coordinator, scope: 'groups', tableId: 'source' }">
    <template #cell="{ row, DefaultContent }"><span>{{ rowName(row.data) }}</span><component :is="DefaultContent" /></template>
    <template #header="{ column, DefaultContent }"><span>{{ column.field }}</span><component :is="DefaultContent" /></template>
  </CominsTable>
  <CominsTable :data="data" :columns="columns" :get-row-id="getRowId" :row-grouping="{
    groups, getGroupId: group => group.id, getGroupLabel: group => group.groupTitle,
    getRowGroupId: row => row.groupId, onChangeGroups: next => { groups = next; },
    getGroupRowProps: ({ group }) => ({ class: group.groupTitle }),
    renderGroupContent: ({ group }) => h('strong', group.budget.toFixed(0)),
  }" />
  <CominsTable :data="[]" :columns="columns" :get-row-id="getRowId" :tree="{ nodes: [{ item: data[0]! }] }">
    <template #tree-content="{ item, DefaultContent }"><span>{{ rowName(item) }}</span><component :is="DefaultContent" /></template>
  </CominsTable>
</template>
