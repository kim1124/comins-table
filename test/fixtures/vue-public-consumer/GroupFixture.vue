<script setup lang="ts">
import { h, ref, shallowRef } from 'vue';
import { CominsTable, type CominsTableColumn, type CominsTableColumnGroup, type CominsTableRef } from 'comins-table/vue';
type Row = { id: number; name: string; score: number };
const table = ref<CominsTableRef<Row>>();
const actions = ref(0);
const selected = ref('');
const context = ref('');
const getRowId = (row: Row) => row.id;
const data = shallowRef<Row[]>([{ id: 1, name: 'Alpha', score: 3 }]);
const columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name', width: 160 }, { field: 'score', label: 'Score', width: 160, cell: { parseClipboard: ({ text }) => Number(text) } }, { field: 'id', id: 'middle', label: 'Middle', width: 400 }, { field: 'id', label: 'ID', width: 100, pinned: 'right' }];
const groups: CominsTableColumnGroup[] = [{ id: 'pair', pinned: 'left', children: ['name', 'score'], label: h('button', { onClick: () => actions.value++ }, 'Group action') }];
function hide() {
  const layout = table.value!.getColumnLayout();
  layout.groups = { pair: { ...layout.groups?.pair, hidden: layout.groups?.pair?.hidden !== true } };
  table.value!.setColumnLayout(layout);
}
</script>
<template>
  <button data-testid="packed-group-toggle" @click="hide">Toggle group</button>
  <output data-testid="packed-group-actions">{{ actions }}</output>
  <button data-testid="packed-selection-read" @click="selected = JSON.stringify(table?.getSelectedCells())">Read cells</button>
  <output data-testid="packed-selected-cells">{{ selected }}</output>
  <output data-testid="packed-context-payload">{{ context }}</output>
  <CominsTable @context-menu-cell="payload => { payload.event.preventDefault(); context = JSON.stringify({ id: payload.row.id, dataIndex: payload.row.dataIndex, index: payload.index, column: payload.column.id, value: payload.value }); }" ref="table" clipboard clipboard-paste @change-data="data = $event" data-testid="packed-groups" :data="data" :columns="columns" :column-groups="groups" :get-row-id="getRowId" />
</template>
