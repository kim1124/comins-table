<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsTableColumn } from '../../src/vue/types';
import { createExampleRows } from '../src/fixtures/people';
import type { PlaygroundLocale } from '../src/i18n/types';
import FeatureSample from './FeatureSample.vue';

type CrudRow = { id: string; column1: string; column2: number; column3: string; column4: string; column5?: boolean; column6?: string };
const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
function createRows(): CrudRow[] {
  return createExampleRows(30).map(row => ({ id: row.id, column1: row.name, column2: row.age,
    column3: row.role, column4: row.id, column5: row.active, column6: row.locked }));
}
const rows = shallowRef(createRows());
const activeRowId = ref<string | null>(null);
const selectedRowIds = ref<string[]>([]);
const selectedRowJson = ref('');
const error = ref('');
let nextRowIndex = 1;
const columns: CominsTableColumn<CrudRow>[] = [
  { field: 'column1', label: 'column1', minWidth: 120, sort: true },
  { field: 'column2', label: 'column2', minWidth: 100, sort: true },
  { field: 'column3', label: 'column3', minWidth: 100 },
  { field: 'column4', label: 'column4', minWidth: 120 },
  { field: 'column5', label: 'column5', minWidth: 100 },
  { field: 'column6', label: 'column6', minWidth: 100 },
];
const getRowId = (row: CrudRow) => row.id;
function select(row: CrudRow, id: string) {
  const { id: _id, ...values } = row;
  activeRowId.value = id;
  selectedRowJson.value = JSON.stringify(values, null, 2);
  error.value = '';
}
function add() {
  const index = nextRowIndex++;
  rows.value = [{ id: `new-${index}`, column1: `Data ${index}`, column2: 30 + index,
    column3: index % 2 === 0 ? 'Viewer' : 'Owner', column4: `new-${index}`,
    column5: true, column6: `Data ${index}` }, ...rows.value];
  error.value = '';
}
function update() {
  const id = activeRowId.value;
  if (!id) { error.value = text('수정할 행을 먼저 선택해 주세요.', 'Select a row to update first.'); return; }
  try {
    const parsed = JSON.parse(selectedRowJson.value) as Partial<Omit<CrudRow, 'id'>>;
    rows.value = rows.value.map(row => row.id === id ? { ...row, ...parsed, id } : row);
    error.value = '';
  } catch {
    error.value = text('선택 행 JSON 형식이 올바르지 않습니다.', 'The selected row JSON is invalid.');
  }
}
function remove() {
  if (!selectedRowIds.value.length) { error.value = text('삭제할 행을 먼저 선택해 주세요.', 'Select rows to delete first.'); return; }
  const ids = new Set(selectedRowIds.value);
  rows.value = rows.value.filter(row => !ids.has(row.id));
  if (activeRowId.value && ids.has(activeRowId.value)) activeRowId.value = null;
  selectedRowIds.value = [];
  selectedRowJson.value = '';
  error.value = '';
}
function reset() {
  rows.value = createRows();
  activeRowId.value = null;
  selectedRowIds.value = [];
  selectedRowJson.value = '';
  error.value = '';
  nextRowIndex = 1;
}
</script>
<template>
  <div data-testid="vue-playground-table">
    <FeatureSample id="basic-crud" :title="text('CRUD 동작', 'CRUD actions')"
      :description="text('data, change-selection, click-row를 사용해 추가, 수정, 삭제, 초기화를 한 화면에서 검증합니다.',
        'Use data, change-selection, and click-row to verify add, update, delete, and reset in one example.')">
      <div class="feature-controls" data-testid="feature-controls">
        <div class="feature-control-row" data-testid="feature-control-row">
          <span class="feature-control-group" data-testid="feature-actions">
            <button type="button" class="ui-button ui-button--primary ui-button--default feature-action-button" data-action-tone="primary" @click="add"><span>{{ text('추가', 'Add') }}</span></button>
            <button type="button" class="ui-button ui-button--primary ui-button--default feature-action-button" data-action-tone="primary" @click="update"><span>{{ text('수정', 'Update') }}</span></button>
            <button type="button" class="ui-button ui-button--danger ui-button--default feature-action-button" data-action-tone="danger" @click="remove"><span>{{ text('삭제', 'Delete') }}</span></button>
            <button type="button" class="ui-button ui-button--primary ui-button--default feature-action-button" data-action-tone="primary" @click="reset"><span>{{ text('초기화', 'Reset') }}</span></button>
          </span>
        </div>
      </div>
      <div class="crud-workspace">
        <div class="crud-detail-pane" data-testid="crud-detail-pane">
          <label class="json-editor"><span>{{ text('선택 행 JSON', 'Selected row JSON') }}</span>
            <textarea v-model="selectedRowJson" :aria-label="text('선택 행 JSON', 'Selected row JSON')" />
          </label>
          <p v-if="error" class="error-message" data-testid="crud-error">{{ error }}</p>
        </div>
        <div class="crud-table-pane">
          <CominsTable class="example-table" data-testid="data-table-viewport" :data="rows" :columns="columns"
            :get-row-id="getRowId" :row-props="{ draggable: true }" :pagination="{ pageIndex: 0, pageSize: rows.length }"
            :theme="{ density: 'compact' }" @change-data="rows = $event"
            @change-selection="selectedRowIds = $event.rowIds.map(String)"
            @click-cell="select($event.row.data, String($event.row.id))" @click-row="select($event.row.data, String($event.row.id))" />
        </div>
      </div>
    </FeatureSample>
  </div>
</template>
