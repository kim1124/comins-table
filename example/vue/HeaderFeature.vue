<script setup lang="ts">
import { computed, nextTick, ref } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsColumnLayout, CominsTableColumn, CominsTableRef } from '../../src/vue';
import type { CominsSortModel } from '../../src/model';
import { createExampleRows, type PersonRow } from '../src/fixtures/people';
import type { PlaygroundLocale } from '../src/i18n/types';
import FeatureSample from './FeatureSample.vue';
import MultiSelect from './MultiSelect.vue';

const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const rows = createExampleRows(30);
const getRowId = (row: PersonRow) => row.id;
const basic = ref<CominsTableRef<PersonRow>>();
const layoutTable = ref<CominsTableRef<PersonRow>>();
const multi = ref<CominsTableRef<PersonRow>>();
const basicColumns: CominsTableColumn<PersonRow>[] = [
  { field: 'name', label: 'name', minWidth: 100, sort: true },
  { field: 'age', label: 'age', minWidth: 100, sort: true },
  { field: 'role', label: 'role', minWidth: 100 },
];
const ids = ['name', 'age', 'active', 'locked', 'role'] as const;
const options = ids.map(value => ({ label: value, value }));
const extraColumns: CominsTableColumn<PersonRow>[] = ids.map(field => ({ field, label: field,
  minWidth: 100, width: field === 'name' || field === 'age' ? 160 : 140, sort: field === 'name' || field === 'age' }));
const visibilityIds = ref<string[]>([...ids]);
const layoutIds = ref<string[]>([...ids]);
const showHeader = ref(true);
const visibilityColumns = computed(() => extraColumns.filter(column => visibilityIds.value.includes(column.field)));
const layoutColumns = computed(() => extraColumns.filter(column => layoutIds.value.includes(column.field)));
const initialLayout = (): CominsColumnLayout => ({ columns: {}, groups: {}, order: [...ids] });
const layout = ref<CominsColumnLayout>(initialLayout());
const saved = ref('');
const basicSelection = ref<Array<string | number>>([]);
const sortModel = ref<CominsSortModel>([]);
const multiRows: PersonRow[] = [
  { age: 31, id: 'multi-1', name: 'Beta', role: 'Owner' },
  { age: 31, id: 'multi-2', name: 'Alpha', role: 'Owner' },
  { age: 27, id: 'multi-3', name: 'Gamma', role: 'Owner' },
  { age: 42, id: 'multi-4', name: 'Delta', role: 'Editor' },
  { age: 42, id: 'multi-5', name: 'Charlie', role: 'Editor' },
  { age: 20, id: 'multi-6', name: 'Echo', role: 'Viewer' },
];
const multiColumns: CominsTableColumn<PersonRow>[] = [
  { field: 'role', label: 'role', minWidth: 120, sort: true },
  { field: 'age', label: 'age', minWidth: 100, sort: true },
  { field: 'name', label: 'name', minWidth: 140, sort: true },
];
const multiGroups = computed(() => [{ id: 'work', children: ['role', 'age'], label: text('업무 프로필', 'Work profile') }]);
function save() { saved.value = JSON.stringify({ columnIds: [...layoutIds.value], layout: layoutTable.value?.getColumnLayout() ?? layout.value }, null, 2); }
async function restore() {
  if (!saved.value) return;
  const snapshot = JSON.parse(saved.value) as { columnIds: string[]; layout: CominsColumnLayout };
  layoutIds.value = snapshot.columnIds.filter(id => ids.some(allowed => id === allowed));
  await nextTick();
  layoutTable.value?.setColumnLayout(snapshot.layout); layout.value = snapshot.layout;
}
async function resetLayout() {
  saved.value = ''; layoutIds.value = [...ids]; await nextTick();
  const next = initialLayout(); layoutTable.value?.setColumnLayout(next); layout.value = next;
}
</script>
<template>
  <div class="header-example-showcase" data-testid="vue-header-showcase">
    <section data-testid="header-example-basic">
      <FeatureSample id="header-basic" :title="text('Header 기본 기능', 'Header basics')" :description="text(
        '헤더를 수평으로 6px 이상 드래그하면 placeholder, ghost, drop marker가 즉시 표시됩니다.',
        'Drag a header horizontally by at least 6px to show the placeholder, ghost, and drop marker immediately.')">
        <div class="feature-controls"><div class="feature-control-row"><span class="feature-control-group">
          <button type="button" class="ui-button ui-button--primary ui-button--default feature-action-button" @click="basic?.setColumnLayout({ columns: {}, groups: {}, order: ['name', 'age', 'role'] })">{{ text('초기화', 'Reset') }}</button>
        </span></div></div>
        <CominsTable ref="basic" class="example-table header-example-table" data-testid="vue-playground-table" :data="rows" :columns="basicColumns"
          :get-row-id="getRowId" :pagination="{ pageIndex: 0, pageSize: 30 }" :body="{ height: 300 }" :theme="{ density: 'compact' }"
          @change-selection="basicSelection = [...$event.rowIds]" />
        <output data-testid="vue-selection">{{ text('선택 ID', 'Selected IDs') }}: {{ JSON.stringify(basicSelection) }}</output>
      </FeatureSample>
    </section>
    <section data-testid="header-example-visibility">
      <FeatureSample id="header-visibility" :title="text('Header 숨김 / 표시', 'Show / hide Header')" :description="text(
        'Header 전체를 표시하거나 숨기는 showHeader 동작과 동적 column 선택을 확인합니다.',
        'Use showHeader to show or hide the entire header and select dynamic columns.')">
        <div class="feature-controls"><div class="feature-control-row"><span class="feature-control-group">
          <MultiSelect test-id="header-visibility-column-select" :label="text('컬럼 선택', 'Select columns')" :options="options" :values="visibilityIds" @change="visibilityIds = $event" />
          <button type="button" class="ui-button ui-button--outline ui-button--default" :aria-pressed="showHeader" @click="showHeader = !showHeader">{{ text('Header 표시', 'Show Header') }}</button>
        </span></div></div>
        <CominsTable class="example-table header-example-table" data-testid="header-visibility-viewport" :data="rows" :columns="visibilityColumns"
          :get-row-id="getRowId" :show-header="showHeader" :pagination="{ pageIndex: 0, pageSize: 30 }" :body="{ height: 300 }" :theme="{ density: 'compact' }" />
      </FeatureSample>
    </section>
    <section data-testid="header-example-layout">
      <FeatureSample id="header-layout" :title="text('컬럼 설정 저장 / 불러오기', 'Save / restore column settings')" :description="text(
        '선택한 columns와 컬럼 이동·리사이즈 결과를 저장하고 다시 불러오는 layout persistence를 확인합니다.',
        'Save and restore selected columns and the results of moving and resizing columns.')">
        <div class="feature-controls"><div class="feature-control-row"><span class="feature-control-group">
          <MultiSelect test-id="header-layout-column-select" :label="text('컬럼 선택', 'Select columns')" :options="options" :values="layoutIds" @change="layoutIds = $event" />
          <button type="button" class="ui-button ui-button--outline ui-button--default" @click="save">{{ text('저장', 'Save') }}</button>
          <button type="button" class="ui-button ui-button--outline ui-button--default" @click="restore">{{ text('불러오기', 'Restore') }}</button>
          <button type="button" class="ui-button ui-button--primary ui-button--default feature-action-button" @click="resetLayout">{{ text('초기화', 'Reset') }}</button>
        </span></div></div>
        <pre class="state-output" data-testid="saved-layout-json">{{ saved || text('저장된 레이아웃 없음', 'No saved layout') }}</pre>
        <CominsTable ref="layoutTable" class="example-table header-example-table" data-testid="header-layout-viewport" :data="rows" :columns="layoutColumns"
          :get-row-id="getRowId" :pagination="{ pageIndex: 0, pageSize: 30 }" :body="{ height: 300 }" :theme="{ density: 'compact' }" @change-column-layout="layout = $event" />
        <output class="state-output" data-testid="vue-column-layout">{{ JSON.stringify(layout) }}</output>
      </FeatureSample>
    </section>
    <section data-testid="header-example-multi-sort">
      <FeatureSample id="header-multi-sort" :title="text('다중 컬럼 정렬', 'Multi-column Sort')" :description="text(
        '일반 클릭은 단일 정렬을 유지하고 Shift+클릭 또는 Shift+Enter/Space는 하위 Column 정렬 조건을 우선순위 순서로 추가합니다.',
        'A regular click keeps a single sort. Shift+click or Shift+Enter/Space adds subordinate column sorts in priority order.')">
        <div class="feature-controls"><div class="feature-control-row"><span class="feature-control-group">
          <button type="button" class="ui-button ui-button--primary ui-button--default feature-action-button" @click="multi?.clearSort()">{{ text('Sort 초기화', 'Reset sort') }}</button>
        </span></div></div>
        <pre class="state-output" data-testid="multi-sort-model-json">{{ sortModel.length ? JSON.stringify(sortModel, null, 2) : text('활성화된 정렬 조건 없음', 'No active sort') }}</pre>
        <CominsTable ref="multi" class="example-table header-example-table" data-testid="header-multi-sort-viewport" :data="multiRows" :columns="multiColumns"
          :column-groups="multiGroups" :get-row-id="getRowId" :multi-sort="true" :pagination="{ pageIndex: 0, pageSize: 30 }" :body="{ height: 300 }"
          :theme="{ density: 'compact' }" @change-sort-model="sortModel = $event" />
      </FeatureSample>
    </section>
  </div>
</template>
