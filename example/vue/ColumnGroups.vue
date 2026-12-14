<script setup lang="ts">
import { computed, h, ref, shallowRef } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsColumnLayout, CominsTableColumn, CominsTableColumnGroup, CominsTableRef } from '../../src/vue';
import { createExampleRows, type PersonRow } from '../src/fixtures/people';
import type { PlaygroundLocale } from '../src/i18n/types';
import FeatureSample from './FeatureSample.vue';
import MultiSelect from './MultiSelect.vue';
const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const data = shallowRef(createExampleRows(30));
const dynamicData = shallowRef(createExampleRows(30));
const table = ref<CominsTableRef<PersonRow>>();
const layout = ref<CominsColumnLayout>({ columns: {}, groups: {}, order: ['name', 'age', 'active', 'locked', 'role'] });
const ids = ['name', 'age', 'active', 'locked', 'role'] as const;
const dynamicIds = ref<string[]>([...ids]);
const visibleGroups = ref(['profile', 'status']);
const rich = new URLSearchParams(location.search).get('fixture') === 'rich-header-label';
const actions = ref({ column: 0, group: 0 });
const columns = computed<CominsTableColumn<PersonRow>[]>(() => ids.map(field => ({ field, label: rich && field === 'name'
  ? h('span', ['name ', h('button', { type: 'button', 'aria-label': 'Rich column label action', onClick: () => actions.value.column++ }, 'action')]) : field,
  width: field === 'name' || field === 'age' ? 160 : 140, minWidth: 100, sort: field === 'name' || field === 'age' })));
const groups = computed<CominsTableColumnGroup[]>(() => [{ id: 'profile', children: ['name', 'age'], label: rich
  ? h('span', [text('Header 그룹 1', 'Header Group 1'), h('button', { type: 'button', 'aria-label': 'Rich group label action', onClick: () => actions.value.group++ }, 'action')])
  : text('Header 그룹 1', 'Header Group 1') }, { id: 'status', children: ['active', 'locked'], label: text('Header 그룹 2', 'Header Group 2') }]);
const dynamicColumns = computed(() => columns.value.filter(column => dynamicIds.value.includes(column.field)
  && groups.value.every(group => !group.children.includes(column.field) || visibleGroups.value.includes(group.id))));
function toggleGroup(id: string) {
  const next = table.value!.getColumnLayout();
  next.groups = { ...next.groups, [id]: { hidden: next.groups?.[id]?.hidden !== true } };
  table.value!.setColumnLayout(next);
}
function reset() { table.value?.setColumnLayout({ columns: {}, groups: {}, order: [...ids] }); }
const getRowId = (row: PersonRow) => row.id;
</script>
<template>
  <div class="header-example-showcase" data-testid="vue-playground-table">
    <section data-testid="header-example-groups">
      <FeatureSample id="header-groups" :title="text('Header 그룹 기본', 'Header group basics')" :description="text('2Depth Header의 parent 이동, parent 리사이즈, Header 그룹 표시/숨김을 확인합니다.', 'Move and resize parent headers and show or hide Header groups in a two-level Header.')">
        <div class="feature-controls" data-testid="feature-controls"><div class="feature-control-row" data-testid="feature-control-row">
          <span class="feature-control-group" data-testid="feature-options"><button type="button" v-for="(group, index) in groups" :key="group.id" class="ui-button ui-button--outline ui-button--default" :aria-pressed="layout.groups?.[group.id]?.hidden !== true" @click="toggleGroup(group.id)">{{ text(`Header 그룹 ${index + 1} 표시`, `Show Header group ${index + 1}`) }}</button></span>
          <span class="feature-control-group" data-testid="feature-actions"><button type="button" class="ui-button ui-button--primary ui-button--default feature-action-button" data-action-tone="primary" @click="reset">{{ text('초기화', 'Reset') }}</button></span>
        </div></div>
        <output v-if="rich" aria-label="Rich header label actions">group:{{ actions.group }},column:{{ actions.column }}</output>
        <output v-if="rich" aria-label="Rich header layout order">{{ layout.order.join(',') }}</output>
        <CominsTable ref="table" class="example-table header-example-table" data-testid="header-groups-viewport" :data="data" :columns="columns" :column-groups="groups" :get-row-id="getRowId" :row-props="{ draggable: true }" :body="{ height: 360 }" :theme="{ density: 'compact' }" @change-data="data = $event" @change-column-layout="layout = $event" />
      </FeatureSample>
    </section>
    <section data-testid="column-group-dynamic-columns">
      <FeatureSample id="column-group-dynamic-columns" :title="text('Header 그룹 동적 표시', 'Dynamic Header groups')" :description="text('SelectBox에서 선택한 자식 column id만 columns prop에 전달해 columnGroups normalize 결과를 확인합니다.', 'Pass only child column IDs selected in the SelectBox to columns and inspect the normalized columnGroups result.')">
        <div class="feature-controls" data-testid="feature-controls"><div class="feature-control-row" data-testid="feature-control-row"><span class="feature-control-group" data-testid="feature-options">
          <MultiSelect :label="text('컬럼 선택', 'Select columns')" test-id="column-group-column-select" :options="ids.map(value => ({ label: value, value }))" :values="dynamicIds" @change="dynamicIds = $event" />
          <button type="button" v-for="(group, index) in groups" :key="group.id" class="ui-button ui-button--outline ui-button--default" :aria-pressed="visibleGroups.includes(group.id)" @click="visibleGroups = visibleGroups.includes(group.id) ? visibleGroups.filter(id => id !== group.id) : [...visibleGroups, group.id]">{{ text(`Header 그룹 ${index + 1} 표시`, `Show Header Group ${index + 1}`) }}</button>
        </span></div></div>
        <section class="header-dynamic-grid" data-testid="dynamic-group-table"><CominsTable class="example-table header-example-table" data-testid="dynamic-group-viewport" :data="dynamicData" :columns="dynamicColumns" :column-groups="groups" :get-row-id="getRowId" :body="{ height: 360 }" :theme="{ density: 'compact' }" @change-data="dynamicData = $event" /></section>
      </FeatureSample>
    </section>
  </div>
</template>
