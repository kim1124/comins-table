<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsTableColumn, CominsTableRef } from '../../src/vue/types';
import type { CominsColumnLayout, CominsSelectionState, CominsSortModel } from '../../src/model';
import { createExampleRows, type PersonRow } from '../src/fixtures/people';
import type { PlaygroundLocale } from '../src/i18n/types';
import FeatureSample from './FeatureSample.vue';

const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const table = ref<CominsTableRef<PersonRow>>();
const rows = shallowRef(createExampleRows(30));
const selection = ref<CominsSelectionState>({ cell: null, range: null, rowIds: [] });
const sortModel = ref<CominsSortModel>([]);
const savedLayout = ref<CominsColumnLayout | null>(null);
const columns: CominsTableColumn<PersonRow>[] = [
  { field: 'name', label: 'name', minWidth: 100, sort: true },
  { field: 'age', label: 'age', minWidth: 100, sort: true },
  { field: 'role', label: 'role', minWidth: 100, sort: true },
];
const changedLayout: CominsColumnLayout = {
  columns: { age: { width: 110 }, name: { width: 180 }, role: { width: 150 } },
  order: ['role', 'name', 'age'],
};
const rowProps = { draggable: true };
const pagination = { pageIndex: 0, pageSize: 30 };
const body = { height: 300 };
const getRowId = (row: PersonRow) => row.id;
function applySort() { table.value?.setSortModel([{ columnId: 'role', direction: 'asc' }, { columnId: 'age', direction: 'desc' }]); }
function save() { savedLayout.value = table.value?.getColumnLayout() ?? null; }
function restore() { if (savedLayout.value) table.value?.setColumnLayout(savedLayout.value); }
</script>
<template>
  <div data-testid="vue-playground-table">
    <FeatureSample id="ref-api" :title="text('Flat Table Ref API', 'Flat Table Ref API')" :description="text(
      '현재 visible index 기준 selection, sort, Column layout, Row 이동을 CominsTableRef로 제어합니다.',
      'Control selection, sort, Column layout, and Row movement by current visible index through CominsTableRef.')">
      <div class="table-toolbar">
        <button class="ui-button ui-button--outline ui-button--default" type="button" @click="table?.setSelectedRow(1)">{{ text('Row 2 선택', 'Select Row 2') }}</button>
        <button class="ui-button ui-button--outline ui-button--default" type="button" @click="table?.setSelectedRows([0, 2])">{{ text('Rows 1·3 선택', 'Select Rows 1 and 3') }}</button>
        <button class="ui-button ui-button--outline ui-button--default" type="button" @click="applySort">{{ text('2개 정렬 적용', 'Apply two sorts') }}</button>
        <button class="ui-button ui-button--outline ui-button--default" type="button" @click="table?.clearSort()">{{ text('정렬 해제', 'Clear sort') }}</button>
        <button class="ui-button ui-button--outline ui-button--default" type="button" @click="save">{{ text('레이아웃 저장', 'Save layout') }}</button>
        <button class="ui-button ui-button--outline ui-button--default" type="button" @click="table?.setColumnLayout(changedLayout)">{{ text('레이아웃 변경', 'Change layout') }}</button>
        <button class="ui-button ui-button--outline ui-button--default" type="button" :disabled="!savedLayout" @click="restore">{{ text('레이아웃 복원', 'Restore layout') }}</button>
        <button class="ui-button ui-button--primary ui-button--default" type="button" @click="table?.setMoveTargetRow(2, 0)">{{ text('Row 1 → 3 이동', 'Move Row 1 to 3') }}</button>
      </div>
      <pre class="state-output" data-testid="ref-selection-state">{{ JSON.stringify(selection, null, 2) }}</pre>
      <pre class="state-output" data-testid="ref-sort-model">{{ JSON.stringify(sortModel, null, 2) }}</pre>
      <pre class="state-output" data-testid="ref-saved-layout">{{ savedLayout ? JSON.stringify(savedLayout, null, 2) : text('저장된 레이아웃 없음', 'No saved layout') }}</pre>
      <CominsTable ref="table" class="example-table" data-testid="ref-api-viewport" :data="rows" :columns="columns"
        :get-row-id="getRowId" :row-props="rowProps" :pagination="pagination" :body="body" multi-sort :theme="{ density: 'compact' }"
        @change-data="rows = $event" @change-selection="selection = $event" @change-sort-model="sortModel = $event" />
    </FeatureSample>
  </div>
</template>
