<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsTableColumn, CominsTableProps } from '../../src/vue/types';
import type { CominsColumnFilterRule } from '../../src/core/rows/filtering';
import type { PlaygroundLocale } from '../src/i18n/types';
import FeatureSample from './FeatureSample.vue';
import { dataExamples } from './data-examples';

type Row = { id: string; name: string; amount: number; joinedAt: string; active: boolean; region: string; status: string };
type Group = { id: string; label: string };
const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const rows: Row[] = [
  { active: true, amount: 120, id: 'filter-a', joinedAt: '2026-01-12', name: 'Alpha', region: 'east', status: 'Active' },
  { active: false, amount: 80, id: 'filter-b', joinedAt: '2026-02-03', name: 'Beta', region: 'west', status: 'Review' },
  { active: true, amount: 210, id: 'filter-c', joinedAt: '2026-02-18', name: 'Gamma', region: 'east', status: 'Active' },
  { active: false, amount: 140, id: 'filter-d', joinedAt: '2026-03-02', name: 'Delta', region: 'west', status: 'Paused' },
  { active: true, amount: 95, id: 'filter-e', joinedAt: '2026-03-15', name: 'Epsilon', region: 'west', status: 'Active' },
  { active: true, amount: 180, id: 'filter-f', joinedAt: '2026-04-09', name: 'Zeta', region: 'east', status: 'Review' },
];
const performanceFixture = new URLSearchParams(window.location.search).get('fixture') === 'large';
const largeRows: Row[] = performanceFixture ? Array.from({ length: 100_000 }, (_, index) => ({
  active: index % 2 === 0, amount: (index % 100) + 1, id: `filter-virtual-${index + 1}`,
  joinedAt: `2026-${String((index % 12) + 1).padStart(2, '0')}-01`, name: `Virtual filtered row ${index + 1}`,
  region: index % 2 === 0 ? 'east' : 'west', status: index % 3 === 0 ? 'Active' : 'Review',
})) : [];
const initialGroups: Group[] = [{ id: 'east', label: 'East' }, { id: 'empty', label: 'Empty' }, { id: 'west', label: 'West' }];
const groups = shallowRef(initialGroups);
const expanded = ref<Array<string | number>>(['east', 'empty', 'west']);
const models = ref<Record<string, CominsColumnFilterRule[]>>({
  'column-filtering-controlled': [],
  'column-filtering-grouping': [{ columnId: 'status', operator: 'equals', value: 'Active' }],
  'column-filtering-virtual': [{ columnId: 'amount', operator: 'greaterThan', value: 98 }],
});
const columns = computed<CominsTableColumn<Row>[]>(() => [
  { field: 'name', label: 'name', minWidth: 150, sort: true, filter: { kind: 'text' } },
  { field: 'amount', label: 'amount', minWidth: 120, sort: true, filter: { kind: 'number' } },
  { field: 'joinedAt', label: 'joinedAt', minWidth: 140, sort: true, filter: { kind: 'date' } },
  { field: 'active', label: 'active', minWidth: 125, sort: true, filter: { kind: 'boolean' },
    cell: { format: ({ value }) => value ? text('활성', 'Active') : text('비활성', 'Inactive') } },
  { field: 'status', label: 'status', minWidth: 125, sort: true, filter: { kind: 'text' } },
]);
const cards = computed(() => dataExamples['column-filtering'].filter(card => card.id !== 'column-filtering-virtual' || performanceFixture));
const getRowId = (row: Row) => row.id;
const getGroupId = (group: Group) => group.id;
const getGroupLabel = (group: Group) => group.label;
const getRowGroupId = (row: Row) => row.region;
function grouping(id: string): CominsTableProps<Row, Group>['rowGrouping'] {
  if (id === 'column-filtering-controlled') return undefined;
  return {
    groups: id === 'column-filtering-grouping' ? groups.value : initialGroups,
    getGroupId, getGroupLabel, getRowGroupId, aggregations: { amount: 'sum' },
    expandedGroupIds: id === 'column-filtering-grouping' ? expanded.value : ['east', 'empty', 'west'],
    ...(id === 'column-filtering-grouping' ? {
      groupDraggable: true,
      onChangeExpandedGroupIds: (ids: Array<string | number>) => { expanded.value = ids; },
      onChangeGroups: (next: Group[]) => { groups.value = next; },
    } : {}),
  };
}
</script>

<template>
  <div data-testid="vue-playground-table">
    <FeatureSample v-for="card in cards" :key="card.id" :id="card.id" :title="card[locale].title" :description="card[locale].description">
      <pre class="state-output" :data-testid="card.id === 'column-filtering-controlled' ? 'column-filtering-model' : 'column-filtering-grouped-model'">{{ JSON.stringify(models[card.id], null, 2) }}</pre>
      <p v-if="card.id === 'column-filtering-virtual'" data-testid="column-filtering-virtual-count">{{ largeRows.length }} source rows</p>
      <CominsTable class="example-table" :data-testid="`vue-${card.id}`" :columns="columns" :data="card.id === 'column-filtering-virtual' ? largeRows : rows"
        :get-row-id="getRowId" :multi-sort="true" :theme="{ density: 'compact' }" :body="{ height: 360 }"
        :column-filtering="{ model: models[card.id] ?? [], onChangeModel: next => { models[card.id] = next; } }"
        :row-grouping="grouping(card.id)" :virtualized="card.id === 'column-filtering-virtual'"
        :summary="card.id === 'column-filtering-controlled' ? { columns: { name: 'count', amount: 'sum' } } : undefined" />
    </FeatureSample>
  </div>
</template>
