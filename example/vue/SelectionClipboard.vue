<script setup lang="ts">
import { h, ref, shallowRef } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import ContextMenu from './ContextMenu.vue';
import type { CominsCopyTarget } from '../../src/vue';
import type { CominsTableColumn, CominsTableRef, CominsCellEventPayload } from '../../src/vue/types';
import type { CominsSelectionState } from '../../src/model';
import { createExampleRows, type PersonRow } from '../src/fixtures/people';
import type { PlaygroundLocale } from '../src/i18n/types';
import FeatureSample from './FeatureSample.vue';
const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const rows = shallowRef(createExampleRows(30));
const getRowId = (row: PersonRow) => row.id;
const table = ref<CominsTableRef<PersonRow>>();
const selection = ref<CominsSelectionState>({ cell: null, cells: [], range: null, rowIds: [] });
const menu = ref<{ x: number; y: number; opener: HTMLElement | null }>();
const version = ref(0), output = ref(''), copied = ref(''), failure = ref('');
function toggle(id: string | number, checked: boolean) {
  const ids = new Set(table.value?.getSelection().rowIds);
  if (checked) ids.add(id); else ids.delete(id);
  table.value?.setSelectedRows(rows.value.flatMap((row, index) => ids.has(row.id) ? [index] : []));
}
const columns: CominsTableColumn<PersonRow>[] = [
  { field: 'id', label: 'id', width: 120, cell: { props: { copyable: false, pasteable: false }, render: ({ row }) => h('label', [
    h('input', { type: 'checkbox', 'aria-label': `Select Row ${row.id}`, checked: selection.value.rowIds.includes(row.id),
      onChange: (event: Event) => toggle(row.id, (event.target as HTMLInputElement).checked) }), ` ${row.id}`,
  ]) } },
  { field: 'name', label: 'name', minWidth: 120 }, { field: 'age', label: 'age', minWidth: 100, cell: { parseClipboard: ({ text }) => { const age = Number(text); if (!Number.isFinite(age)) throw new Error('Age requires a number'); return age; } } },
  { field: 'role', label: 'role', minWidth: 120 }, { field: 'locked', label: 'locked', minWidth: 120, cell: { props: { copyable: false, pasteable: false } } },
];
function reset() { menu.value = undefined; rows.value = createExampleRows(30); copied.value = ''; failure.value = ''; version.value++; selection.value = { cell: null, cells: [], range: null, rowIds: [] }; output.value = ''; }
function inspect() { output.value = JSON.stringify({ rows: table.value?.getSelectedRows(), cells: table.value?.getSelectedCells() }, null, 2); }
function changeData(value: PersonRow[]) { rows.value = value; failure.value = ''; }
async function copy(target: CominsCopyTarget = 'auto') {
  const copyVersion = version.value;
  failure.value = ''; copied.value = '';
  try {
    const result = await table.value?.copySelection(target);
    // Reset remounts the table; a completed old copy cannot republish its UI.
    if (copyVersion !== version.value) return;
    copied.value = result ?? '';
  } catch {
    if (copyVersion !== version.value) return;
    // The current table's clipboard-error handler displays the failure.
  }
}
function context(payload: CominsCellEventPayload<PersonRow>) { payload.event.preventDefault(); menu.value = { x: payload.event.clientX, y: payload.event.clientY, opener: payload.event.currentTarget as HTMLElement | null }; }
</script>
<template>
  <div data-testid="vue-playground-table">
  <FeatureSample id="selection-clipboard" :title="text('선택과 Clipboard', 'Selection & Clipboard')"
    :description="text('Row/Cell/Range 선택 및 Ctrl/Cmd+C·V를 controlled data와 연결합니다.', 'Connect Row, Cell, and Range selection plus Ctrl/Cmd+C and Ctrl/Cmd+V to controlled data.')">
    <p role="status">{{ text('이 예제는 일반 Cell 선택과 클립보드를 다룹니다. 내장 입력·컨트롤은 Components 예제에서 확인할 수 있습니다.', 'This example covers plain Cell selection and clipboard. Built-in inputs and controls are shown in the Components examples.') }}</p>
    <div class="table-toolbar">
      <button type="button" class="ui-button ui-button--outline ui-button--default" @click="reset">{{ text('예제 초기화', 'Reset example') }}</button>
      <button type="button" class="ui-button ui-button--outline ui-button--default" @click="table?.setSelectedRows([0, 1, 2, 3, 4])">{{ text('Row 5개 선택', 'Select 5 Rows') }}</button>
      <button type="button" class="ui-button ui-button--outline ui-button--default" @click="inspect">{{ text('선택 데이터 조회', 'Read selected data') }}</button>
      <button type="button" class="ui-button ui-button--outline ui-button--default" @click="copy()">{{ text('선택 복사', 'Copy selection') }}</button>
      <span class="table-toolbar__state">{{ text('체크박스: Row · Ctrl/⌘·Shift·드래그: Cell · Tab: 포커스 · Enter/Space: 선택', 'Checkboxes: Rows · Ctrl/Cmd, Shift or drag: Cells · Tab: focus · Enter/Space: select') }}</span>
    </div>
    <pre class="state-output state-output--selection" data-testid="selection-state">{{ JSON.stringify(selection, null, 2) }}</pre>
    <CominsTable :key="version" ref="table" :data="rows" :columns="columns" :get-row-id="getRowId"
      :row-selection-on-click="false" cell-selection clipboard clipboard-paste class="example-table" data-testid="selection-clipboard-viewport"
      :theme="{ density: 'compact' }" @change-selection="selection = $event" @change-data="changeData" @clipboard-error="failure = $event.message" @context-menu-cell="context" />
    <p v-if="failure" role="alert">{{ failure }}</p>
    <pre class="state-output" data-testid="selection-copy-result">{{ copied }}</pre>
    <pre class="state-output" data-testid="selection-read-result">{{ output }}</pre>
  </FeatureSample>
  <ContextMenu v-if="menu" :label="text('선택 복사 메뉴', 'Selection copy menu')" :position="menu" :opener="menu.opener" :items="[
    { label: text('선택 복사', 'Copy selection'), onSelect: () => { void copy(); } },
    { label: text('선택 Cell 복사', 'Copy selected Cells'), onSelect: () => { void copy('cells'); } },
    { label: text('선택 Row 복사', 'Copy selected Rows'), onSelect: () => { void copy('rows'); } },
  ]" @close="menu = undefined" />
  </div>
</template>
