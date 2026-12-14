<script setup lang="ts">
import { h, ref, shallowRef, watch } from 'vue';
import { CominsTable, type CominsColumnLayout, type CominsCellEventPayload, type CominsTableColumn, type CominsTableRef } from 'comins-table/vue';
import RenderFixture from './RenderFixture.vue';
import VirtualFixture from './VirtualFixture.vue';
import GroupFixture from './GroupFixture.vue';
import ComponentFixture from './ComponentFixture.vue';
import BatchFixture from './BatchFixture.vue';

type Row = { id: string | number; name: string; score: number };
const initial: Row[] = [
  { id: 1, name: 'Alpha', score: 3 }, { id: '1', name: 'Beta', score: 1 }, { id: 'c', name: 'Gamma', score: 2 },
];
const data = shallowRef(initial);
const first = ref<CominsTableRef<Row>>();
const second = ref<CominsTableRef<Row>>();
const mounted = ref(true);
const loading = ref(false);
const slotSuffix = ref('slot-a');
const formatLabel = ref('format-a');
const clicked = shallowRef<CominsCellEventPayload<Row>>();
const rowClick = ref('none');
let initialRef: CominsTableRef<Row> | undefined;
let initialMethods: unknown[] = [];
const refIdentity = ref('unchecked');
const savedLayout = ref<CominsColumnLayout>();
function applyLayout() { savedLayout.value = first.value?.getColumnLayout(); first.value?.setColumnLayout({ order: ['score', 'name'], columns: { name: { width: 280 }, score: { hidden: true } } }); }
const methods = ['copySelection', 'getColumnLayout', 'setColumnLayout', 'clearSort', 'getSortModel', 'getSortState', 'setSortModel', 'setSortState', 'getSelectedRows', 'getSelectedCells', 'getSelection', 'setSelectedRow', 'setSelectedRows'] as const;
watch(first, value => {
  if (value && !initialRef) { initialRef = value; initialMethods = methods.map(name => value[name]); }
});
function checkRefIdentity() {
  const current = first.value;
  refIdentity.value = String(Boolean(current && current === initialRef && methods.every((name, index) => current[name] === initialMethods[index])));
}
const getRowId = (row: Row) => row.id;
function createColumns(): CominsTableColumn<Row>[] {
  return [
    { field: 'name', label: 'Name', sort: true, width: 240,
      cell: { format: ({ row, value }) => h(RenderFixture, { initial: value,
        label: `${formatLabel.value}:${row.data.name}`,
        'data-testid': `editor-${typeof row.id}-${String(row.id)}` }) } },
    { field: 'score', label: 'Score', sort: true, width: 120,
      cell: { render: () => undefined } },
  ];
}
const columns = shallowRef(createColumns());
function replaceData() { data.value = data.value.map(row => ({ ...row, name: `Updated ${row.name}` })); }
function reorderColumns() { columns.value = [...columns.value].reverse(); }
function replaceFormat() { columns.value = createColumns(); formatLabel.value = 'format-replaced'; }
</script>

<template>
  <main>
    <h1>Comins Table Vue minimum consumer</h1>
    <nav aria-label="Consumer controls">
      <button data-testid="apply-layout" @click="applyLayout">Apply layout</button>
      <button data-testid="restore-layout" @click="savedLayout && first?.setColumnLayout(savedLayout)">Restore layout</button>
      <button data-testid="sort-first" @click="first?.setSortState({ columnId: 'score', direction: 'asc' })">Sort first</button>
      <button data-testid="select-first" @click="first?.setSelectedRow(0)">Select first visible row</button>
      <button data-testid="replace-data" @click="replaceData">Replace data</button>
      <button data-testid="reorder-columns" @click="reorderColumns">Reorder columns</button>
      <button data-testid="replace-format" @click="replaceFormat">Replace format callback</button>
      <button data-testid="change-format-state" @click="formatLabel = 'format-reactive'">Change format state</button>
      <button data-testid="change-slot" @click="slotSuffix = 'slot-b'">Change slot state</button>
      <button data-testid="toggle-loading" @click="loading = !loading">Toggle loading</button>
      <button data-testid="empty-data" @click="data = []">Empty data</button>
      <button data-testid="restore-data" @click="data = [...initial]">Restore data</button>
      <button data-testid="toggle-first" @click="mounted = !mounted">Toggle first mount</button>
      <button data-testid="check-ref" @click="checkRefIdentity">Check ref identity</button>
    </nav>
    <output data-testid="first-selection">{{ JSON.stringify(first?.getSelection().rowIds ?? []) }}</output>
    <output data-testid="second-selection">{{ JSON.stringify(second?.getSelection().rowIds ?? []) }}</output>
    <output data-testid="cell-coordinates">{{ clicked ? `${typeof clicked.row.id}:${String(clicked.row.id)}:${clicked.index}:${clicked.row.dataIndex}:${clicked.column.id}` : 'none' }}</output>
    <output data-testid="row-coordinates">{{ rowClick }}</output>
    <output data-testid="ref-identity">{{ refIdentity }}</output>

    <CominsTable v-if="mounted" ref="first" data-testid="vue-first" :data="data" :columns="columns"
      :get-row-id="getRowId" :loading="loading" :multi-sort="true" :theme="{ density: 'compact' }"
      @click-cell="clicked = $event">
      <template #cell="{ row, DefaultContent }">
        <span :data-slot-row="`${typeof row.id}:${String(row.id)}`"><component :is="DefaultContent" /> {{ slotSuffix }}</span>
      </template>
      <template #header="{ DefaultContent }"><component :is="DefaultContent" /></template>
      <template #loading="{ DefaultContent }"><component :is="DefaultContent" /> Loading rows</template>
      <template #empty>Nothing to display</template>
    </CominsTable>
    <CominsTable ref="second" data-testid="vue-second" :data="data" :columns="columns" :get-row-id="getRowId"
      @click-row="rowClick = `${typeof $event.row.id}:${String($event.row.id)}:${$event.index}:${$event.row.dataIndex}`" />
    <VirtualFixture />
    <GroupFixture />
    <ComponentFixture />
    <BatchFixture />
  </main>
</template>
