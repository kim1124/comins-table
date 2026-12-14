<script setup lang="ts">
import { computed, h, ref, shallowRef } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import { createCominsTableTransferCoordinator } from '../../src/vue/transfer-coordinator';
import type { VueTransferConfig } from '../../src/vue/transfer-types';
import type { VueGrouping } from '../../src/vue/feature-types';
import type { CominsRowId } from '../../src/model';
import type { CominsTableColumn } from '../../src/vue/types';
import type { PlaygroundLocale } from '../src/i18n/types';
import { dataExamples } from './data-examples';
import FeatureSample from './FeatureSample.vue';
type Row = { groupId: string; id: string; name: string; status: string };
type Group = { id: string; label: string };
type Endpoint = { data: Row[]; groups?: Group[] };
const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const initial = (): Record<string, Endpoint> => ({
  'flat-left': { data: [{ groupId: '', id: 'flat-a', name: 'Alpha', status: 'Ready' }, { groupId: '', id: 'shared', name: 'Shared from left', status: 'Review' }] },
  'flat-right': { data: [{ groupId: '', id: 'flat-b', name: 'Beta', status: 'Ready' }, { groupId: '', id: 'shared', name: 'Shared from right', status: 'Blocked' }, ...Array.from({ length: 20 }, (_, index) => ({ groupId: '', id: `queue-${index + 1}`, name: `Queue ${index + 1}`, status: index % 2 === 0 ? 'Ready' : 'Review' }))] },
  'group-left': { data: [{ groupId: 'left-a', id: 'group-a', name: 'Group Alpha', status: 'Ready' }], groups: [{ id: 'left-a', label: 'Left A' }, { id: 'left-empty', label: 'Left Empty' }] },
  'group-right': { data: [{ groupId: 'right-a', id: 'group-b', name: 'Group Beta', status: 'Review' }], groups: [{ id: 'right-a', label: 'Right A' }, { id: 'right-empty', label: 'Right Empty' }] },
});
const endpoints = shallowRef(initial()), collapsed = ref<Record<string, CominsRowId[]>>({});
const conflictPolicy = ref<'reject' | 'overwrite'>('reject'), epoch = ref(0), transfers = ref(0), log = ref('');
const showRight = ref(true);
const columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'name', minWidth: 180 }, { field: 'status', label: 'status', minWidth: 120 }];
const getRowId = (row: Row) => row.id;
const groupId = (group: Group) => group.id;
function coordinator() {
  return createCominsTableTransferCoordinator<Row, Group>({ onTransfer: result => {
    // Coordinator가 전달한 양쪽 snapshot을 하나의 ref 교체로 원자적으로 반영한다.
    endpoints.value = { ...endpoints.value,
      [result.source.tableId]: { data: result.source.data, groups: result.source.groups },
      [result.target.tableId]: { data: result.target.data, groups: result.target.groups },
    };
    const next = { ...collapsed.value };
    for (const endpoint of [result.source, result.target]) {
      const ids = new Set(endpoint.groups?.map(group => group.id));
      next[endpoint.tableId] = (next[endpoint.tableId] ?? []).filter(id => ids.has(String(id)));
    }
    collapsed.value = next; transfers.value++; log.value = `Transferred ${result.kind}`;
  }, onTransferRejected: () => { log.value = 'Transfer rejected'; } });
}
const flatCoordinator = coordinator(), groupedCoordinator = coordinator();
const transfer = (tableId: string): VueTransferConfig<Row, Group> => ({
  coordinator: tableId.startsWith('flat') ? flatCoordinator : groupedCoordinator,
  scope: tableId.startsWith('flat') ? 'flat-example' : 'group-example', tableId,
  resolveConflict: () => conflictPolicy.value,
  rejectionFeedback: { duration: 2400, renderTooltip: rejection => {
    const duplicate = rejection.conflict.kind === 'group' ? rejection.conflict.groupId : rejection.conflict.rowId;
    return [h('strong', 'Duplicate ID'), h('span', text(`"${String(duplicate)}" ID가 이미 존재합니다.`, `The ID "${String(duplicate)}" already exists.`))];
  } },
});
const grouping = (tableId: string): VueGrouping<Row, Group> => {
  const groups = endpoints.value[tableId]!.groups!;
  return { groups, getGroupId: groupId, getGroupLabel: group => group.label, getRowGroupId: row => row.groupId,
    groupDraggable: true, expandedGroupIds: groups.map(group => group.id).filter(id => !collapsed.value[tableId]?.includes(id)),
    onChangeExpandedGroupIds: ids => { collapsed.value = { ...collapsed.value, [tableId]: groups.map(group => group.id).filter(id => !ids.includes(id)) }; },
    onChangeGroups: next => { endpoints.value = { ...endpoints.value, [tableId]: { ...endpoints.value[tableId]!, groups: next } }; },
    setRowGroupId: ({ row, toGroupId }) => ({ ...row, groupId: String(toGroupId) }),
  };
};
const models = computed(() => Object.fromEntries(Object.entries(endpoints.value).map(([id, endpoint]) => [id, {
  groups: endpoint.groups?.map(group => group.id), rows: endpoint.data.map(row => ({ groupId: row.groupId, id: row.id, name: row.name, status: row.status })),
}])));
function changeData(tableId: string, data: Row[]) { endpoints.value = { ...endpoints.value, [tableId]: { ...endpoints.value[tableId]!, data } }; }
function reset() { endpoints.value = initial(); collapsed.value = {}; conflictPolicy.value = 'reject'; transfers.value = 0; log.value = ''; showRight.value = true; epoch.value++; }
</script>
<template>
  <div data-testid="vue-playground-table">
    <FeatureSample v-for="(card, cardIndex) in dataExamples['cross-table-drag']" :key="card.id" :id="card.id" :title="card[locale].title" :description="card[locale].description">
      <template v-if="cardIndex === 0">
        <div class="table-toolbar">
          <button type="button" class="ui-button ui-button--outline" aria-describedby="cross-table-conflict-help" @click="conflictPolicy = conflictPolicy === 'reject' ? 'overwrite' : 'reject'">{{ conflictPolicy === 'reject' ? text('중복 ID: 이동 거부', 'Duplicate IDs: Reject') : text('중복 ID: 덮어쓰기', 'Duplicate IDs: Overwrite') }}</button>
        </div>
        <div class="table-toolbar" role="group" :aria-label="text('추가 예제 조작', 'Additional example controls')">
          <span>{{ text('추가 예제 조작', 'Additional example controls') }}</span>
          <button type="button" class="ui-button ui-button--primary" @click="reset">{{ text('초기화', 'Reset') }}</button>
          <button type="button" class="ui-button ui-button--outline" :aria-pressed="showRight" @click="showRight = !showRight">{{ text('오른쪽 Table 표시', 'Show right tables') }}</button>
        </div>
        <p id="cross-table-conflict-help" class="cross-table-conflict-help" aria-live="polite">{{ conflictPolicy === 'reject' ? text('대상에 같은 ID가 있으면 이동을 거부하고 양쪽 데이터를 유지합니다.', 'If the target already has the same ID, the move is rejected and both tables keep their data.') : text('대상의 같은 ID 행·그룹을 이동한 데이터로 교체하고 원본에서 제거합니다.', 'The moved data replaces the target Row or Group with the same ID and is removed from the source.') }}</p>
        <p class="cross-table-conflict-help">{{ text('왼쪽 Shared from left 행을 오른쪽 Table로 드래그하여 비교합니다. 설정은 두 예제에 적용되며 버튼 변경만으로 데이터가 바뀌지는 않습니다.', 'Drag Shared from left into the right Table to compare. The setting applies to both examples; changing the button alone does not change data.') }}</p>
        <output data-testid="vue-data-event">{{ log }}</output>
        <output data-testid="cross-table-transfer-count">{{ transfers }}</output>
        <pre class="state-output" data-testid="cross-table-models">{{ JSON.stringify(models) }}</pre>
      </template>
      <div class="cross-table-grid">
        <template v-for="side in ['left', 'right']" :key="side">
          <div v-if="side === 'left' || showRight">
            <strong>{{ `${cardIndex === 0 ? 'flat' : 'group'}-${side}` }}</strong>
            <CominsTable :key="epoch" class="example-table" :data-testid="`cross-table-${cardIndex === 0 ? 'flat' : 'group'}-${side}`" :data="endpoints[`${cardIndex === 0 ? 'flat' : 'group'}-${side}`]!.data" :columns="columns" :get-row-id="getRowId" :row-props="{ draggable: true }" :row-grouping="cardIndex === 1 ? grouping(`group-${side}`) : undefined" :table-transfer="transfer(`${cardIndex === 0 ? 'flat' : 'group'}-${side}`)" @change-data="changeData(`${cardIndex === 0 ? 'flat' : 'group'}-${side}`, $event)" />
            <pre class="state-output" :data-testid="`cross-table-${cardIndex === 0 ? 'flat' : 'group'}-${side}-state`">{{ JSON.stringify(models[`${cardIndex === 0 ? 'flat' : 'group'}-${side}`]) }}</pre>
          </div>
        </template>
      </div>
    </FeatureSample>
  </div>
</template>
