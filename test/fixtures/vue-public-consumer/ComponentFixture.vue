<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import { CominsTable, type CominsTableColumn, type CominsTableRef } from 'comins-table/vue';
type Row = { id: string | number; name: string; enabled: boolean; score: number };
const table = ref<CominsTableRef<Row>>();
const actions = ref(0);
const menuResult = ref('');
const allowMenu = ref(false);
const data = shallowRef<Row[]>([
  { id: 1, name: 'Alpha', enabled: false, score: 30 },
  { id: '1', name: 'Beta', enabled: true, score: 70 },
]);
const getRowId = (row: Row) => row.id;
function patch(id: Row['id'], change: Partial<Row>) {
  data.value = data.value.map(row => row.id === id ? { ...row, ...change } : row);
}
const columns: CominsTableColumn<Row>[] = [
  { field: 'name', label: 'Name', width: 180,
    header: { components: [{ type: 'button', props: { children: 'Packed header action' }, onClick: () => actions.value++ },
      { type: 'menu', props: { children: 'Packed menu', 'aria-label': 'Packed menu' }, items: [{ label: 'Numeric action', value: 7 }, { label: 'Disabled', value: 'disabled', disabled: true }], onBeforeChange: () => allowMenu.value, onSelect: ({ value }) => { menuResult.value = JSON.stringify({ value, type: typeof value }); } }] },
    cell: { components: [{ type: 'input', props: ({ value }) => ({ value, 'aria-label': 'Packed name' }), onValueChange: ({ row, value }) => patch(row.id, { name: value }) }] } },
  { field: 'enabled', label: 'Enabled', width: 120,
    cell: { components: [{ type: 'checkbox', props: ({ value }) => ({ checked: value, 'aria-label': 'Packed enabled' }), onCheckedChange: ({ row, checked }) => patch(row.id, { enabled: checked }) }] } },
  { field: 'score', label: 'Score', width: 120,
    cell: { components: [{ type: 'progress', props: ({ value }) => ({ value, max: 100 }) }] } },
];
</script>
<template>
  <button data-testid="packed-components-select" @click="table?.setSelectedRow(0)">Select component row</button>
  <label><input v-model="allowMenu" type="checkbox" data-testid="packed-menu-allow" />Allow menu changes</label>
  <output data-testid="packed-menu-result">{{ menuResult }}</output>
  <output data-testid="packed-component-actions">{{ actions }}</output>
  <output data-testid="packed-component-data">{{ JSON.stringify(data) }}</output>
  <CominsTable ref="table" data-testid="packed-components" :data="data" :columns="columns" :get-row-id="getRowId" />
</template>
