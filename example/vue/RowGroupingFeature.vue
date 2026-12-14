<script setup lang="ts">
import { computed, h, ref, shallowRef } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsRowId } from '../../src/model';
import type { CominsTableColumn, CominsTableRef } from '../../src/vue/types';
import type { VueGrouping } from '../../src/vue/feature-types';
import type { PlaygroundLocale } from '../src/i18n/types';
import { dataExamples } from './data-examples';
import FeatureSample from './FeatureSample.vue';
type Row = { id: string; name: string; amount: number; region: string; team: string; status: string };
type Group = { id: string; label: string };
type VirtualRow = { id: string; name: string; amount: number };
const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const initial: Row[] = [
  { amount: 120, id: 'group-a', name: 'Alpha', region: 'east', status: 'Active', team: 'platform' },
  { amount: 80, id: 'group-b', name: 'Beta', region: 'west', status: 'Review', team: 'product' },
  { amount: 210, id: 'group-c', name: 'Gamma', region: 'east', status: 'Active', team: 'platform' },
  { amount: 140, id: 'group-d', name: 'Delta', region: 'east', status: 'Paused', team: 'product' },
  { amount: 95, id: 'group-e', name: 'Epsilon', region: 'west', status: 'Active', team: 'product' },
  { amount: 180, id: 'group-f', name: 'Zeta', region: 'west', status: 'Review', team: 'platform' },
  { amount: 160, id: 'group-g', name: 'Eta', region: 'east', status: 'Active', team: 'product' },
  { amount: 70, id: 'group-h', name: 'Theta', region: 'west', status: 'Paused', team: 'platform' },
];
const regionInitial: Group[] = [{ id: 'east', label: 'East' }, { id: 'empty', label: 'Empty' }, { id: 'west', label: 'West' }];
const teamInitial: Group[] = [{ id: 'product', label: 'Product' }, { id: 'platform', label: 'Platform' }, { id: 'unassigned', label: 'Unassigned' }];
const createVirtualRows = (): VirtualRow[] => Array.from({ length: 100_000 }, (_, index) => ({ amount: index % 100 + 1, id: `grouping-virtual-${index + 1}`, name: `Virtual grouped row ${index + 1}` }));
const rows = shallowRef([...initial]), regions = shallowRef([...regionInitial]), teams = shallowRef([...teamInitial]);
const virtualRows = shallowRef(createVirtualRows());
const singleExpanded = ref<CominsRowId[]>([]), customExpanded = ref<CominsRowId[]>([]), virtualExpanded = ref<CominsRowId[]>([]), detailIds = ref<CominsRowId[]>([]);
const movementAllowed = ref(true), epoch = ref(0);
const table = ref<CominsTableRef<Row>>();
const captureTable = (instance: unknown) => { table.value = instance as CominsTableRef<Row> | undefined; };
const columns: CominsTableColumn<Row>[] = [
  { field: 'name', label: 'name', minWidth: 180, sort: true }, { field: 'region', label: 'region', minWidth: 130, sort: true },
  { field: 'team', label: 'team', minWidth: 140, sort: true }, { field: 'amount', label: 'amount', minWidth: 120, sort: true }, { field: 'status', label: 'status', minWidth: 130, sort: true },
];
const virtualColumns: CominsTableColumn<VirtualRow>[] = [
  { field: 'name', label: 'name', minWidth: 260, sort: true }, { field: 'amount', label: 'amount', minWidth: 140, sort: true }, { field: 'id', label: 'id', minWidth: 220 },
];
const groupId = (group: Group) => group.id, groupLabel = (group: Group) => group.label;
const getRowId = (row: Row | VirtualRow) => row.id;
const singleGrouping = computed<VueGrouping<Row, Group>>(() => ({
  groups: regions.value, getGroupId: groupId, getGroupLabel: groupLabel, getRowGroupId: row => row.region,
  groupDraggable: movementAllowed.value, expandedGroupIds: singleExpanded.value, aggregations: { amount: 'sum', status: 'count' },
  onChangeGroups: next => { regions.value = next; }, onChangeExpandedGroupIds: ids => { singleExpanded.value = ids; },
  setRowGroupId: ({ row, toGroupId }) => ({ ...row, region: String(toGroupId) }),
}));
const customGrouping = computed<VueGrouping<Row, Group>>(() => ({
  groups: teams.value, getGroupId: groupId, getGroupLabel: groupLabel, getRowGroupId: row => row.team,
  expandedGroupIds: customExpanded.value, aggregations: { amount: 'avg', status: 'count' },
  onChangeExpandedGroupIds: ids => { customExpanded.value = ids; },
  getGroupRowProps: ({ group, isEmpty }) => ({ class: 'row-grouping-custom-group-row', style: {
    '--comins-table-group-row-background': isEmpty ? '#e2e8f0' : groupId(group) === 'product' ? '#cbd5e1' : '#dbeafe',
    '--comins-table-group-row-color': '#0f172a',
  } }),
  renderGroupContent: ({ aggregateValues, group, groupIndex, rowCount }) => {
    const current = group;
    return h('span', { 'data-testid': `custom-group-content-${current.id}` }, [
      h('strong', `${groupIndex + 1}. ${current.label}`), ` · ${rowCount} Rows · Avg ${String(aggregateValues.amount ?? '-')}`,
      h('button', { type: 'button', 'data-testid': `rename-group-${current.id}`, onClick: () => {
        teams.value = teams.value.map(candidate => candidate.id === current.id ? { ...candidate, label: `${candidate.label}*` } : candidate);
      } }, text('이름 변경', 'Rename')),
    ]);
  },
}));
const virtualGrouping = computed<VueGrouping<VirtualRow, Group>>(() => ({ groups: [{ id: 'all', label: 'All rows' }],
  getGroupId: groupId, getGroupLabel: groupLabel, getRowGroupId: () => 'all', aggregations: { amount: 'sum', id: 'count' },
  expandedGroupIds: virtualExpanded.value, onChangeExpandedGroupIds: ids => { virtualExpanded.value = ids; },
}));
const renderDetail = ({ row }: { row: { id: CominsRowId; data: Row } }) => h('div', {
  'data-testid': `row-grouping-detail-${row.id}`, style: { display: 'grid', gap: '6px', padding: '12px' },
}, [h('strong', row.data.name), h('span', `${row.data.region} / ${row.data.team} / ${row.data.status}`)]);
function reset() {
  // 데이터·그룹·확장 ID와 인스턴스를 함께 복원하여 이전 gesture가 새 모델을 쓰지 못하게 한다.
  rows.value = [...initial]; regions.value = [...regionInitial]; teams.value = [...teamInitial]; virtualRows.value = createVirtualRows();
  singleExpanded.value = []; customExpanded.value = []; virtualExpanded.value = []; detailIds.value = []; movementAllowed.value = true; epoch.value++;
}
</script>
<template>
  <div data-testid="vue-playground-table">
    <FeatureSample v-for="(card, index) in dataExamples['row-grouping']" :key="card.id" :id="card.id" :title="card[locale].title" :description="card[locale].description">
      <template v-if="index === 0">
        <div class="table-toolbar" style="flex-wrap: wrap">
          <button type="button" class="ui-button ui-button--outline" @click="table?.expandGroups()">{{ text('모든 Group 펼치기', 'Expand all groups') }}</button>
          <button type="button" class="ui-button ui-button--outline" @click="table?.foldGroups()">{{ text('모든 Group 접기', 'Collapse all groups') }}</button>
          <button type="button" class="ui-button ui-button--outline" @click="!regions.some(group => group.id === 'archived') && (regions = [...regions, { id: 'archived', label: 'Archived' }])">{{ text('빈 Group 추가', 'Add empty group') }}</button>
          <button type="button" class="ui-button ui-button--outline" @click="regions = regions.map(group => group.id === 'empty' ? { ...group, label: group.label === 'Empty' ? 'Renamed' : 'Empty' } : group)">{{ text('빈 Group 이름 변경', 'Rename empty group') }}</button>
          <button type="button" class="ui-button ui-button--outline" @click="regions = regions.filter(group => group.id !== 'archived')">{{ text('추가 Group 삭제', 'Delete added group') }}</button>
          <button type="button" class="ui-button ui-button--outline" :aria-pressed="movementAllowed" @click="movementAllowed = !movementAllowed">{{ text('Row·Group 이동 허용', 'Allow Row and Group movement') }}</button>
        </div>
        <div class="table-toolbar" role="group" :aria-label="text('추가 예제 조작', 'Additional example controls')">
          <span>{{ text('추가 예제 조작', 'Additional example controls') }}</span>
          <button type="button" class="ui-button ui-button--primary" @click="reset">{{ text('초기화', 'Reset') }}</button>
        </div>
        <pre class="state-output" data-testid="row-grouping-single-state">{{ JSON.stringify(singleExpanded) }}</pre>
        <pre class="state-output" data-testid="row-grouping-single-groups">{{ JSON.stringify(regions.map(group => group.id)) }}</pre>
        <CominsTable :key="epoch" :ref="captureTable" class="example-table" data-testid="row-grouping-single-viewport" :data="rows" :columns="columns" :get-row-id="getRowId" :row-grouping="singleGrouping" :row-props="{ draggable: movementAllowed }" multi-sort :theme="{ density: 'compact' }" @change-data="rows = $event" />
      </template>
      <template v-else-if="index === 1">
        <div class="table-toolbar" role="group" :aria-label="text('추가 예제 조작', 'Additional example controls')">
          <span>{{ text('추가 예제 조작', 'Additional example controls') }}</span>
          <button type="button" class="ui-button ui-button--outline" @click="detailIds = []">{{ text('모든 Detail 접기', 'Collapse all Details') }}</button>
        </div>
        <CominsTable :key="epoch" class="example-table" data-testid="row-grouping-nested-viewport" :data="rows" :columns="columns" :get-row-id="getRowId" :row-grouping="customGrouping" :expanded-row-ids="detailIds" :render-row-detail="renderDetail" multi-sort :theme="{ density: 'compact' }" @change-expanded-row-ids="detailIds = $event" />
      </template>
      <template v-else>
        <div data-testid="row-grouping-virtual-count">{{ text('100000개 leaf', '100000 leaves') }}</div>
        <div style="height: 420px"><CominsTable :key="epoch" class="example-table row-grouping-virtual-table" data-testid="row-grouping-virtual-viewport" :data="virtualRows" :columns="virtualColumns" :get-row-id="getRowId" :row-grouping="virtualGrouping" :row-props="{ draggable: true }" :row-height="36" :buffer-size="4" virtualized @change-data="virtualRows = $event" /></div>
      </template>
    </FeatureSample>
  </div>
</template>
