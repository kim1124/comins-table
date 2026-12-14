<script setup lang="ts">
import { ref, shallowRef } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsTableColumn, CominsTableRef } from '../../src/vue/types';
import type { PlaygroundLocale } from '../src/i18n/types';
import FeatureSample from './FeatureSample.vue';
import { dataExamples } from './data-examples';

type Row = { id: number; column1: string | number; column2: number; column3: string | number; column4: string };
const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const card = dataExamples['visual-fill-handle'][0]!;
const createRows = (): Row[] => Array.from({ length: 1000 }, (_, id) => ({
  id, column1: `Data ${id + 1}`, column2: id + 1, column3: `Value ${id + 1}`, column4: `Locked ${id + 1}`,
}));
const rows = shallowRef(createRows());
const table = ref<CominsTableRef<Row>>();
const error = ref(''), commits = ref(0), autoHeight = ref(true), version = ref(0);
const twoValues = ref('Sheet 1\t100');
const multiline = ref('Sheet 1\t100\t"First line\nSecond line"\nSheet 2\t200\tValue');
const getRowId = (row: Row) => row.id;
const getRowHeight = () => 'auto' as const;
const rowProps = { draggable: false, disabled: (row: Row) => row.id === 4 };
const columns: CominsTableColumn<Row>[] = [
  { field: 'column1', label: 'column1', width: 200, pinned: 'left', sort: true },
  { field: 'column2', label: 'column2', width: 180, sort: true, cell: {
    parseClipboard: ({ text }) => {
      if (!text.trim() || !Number.isFinite(Number(text))) throw new Error('column2: enter a finite number.');
      return Number(text);
    },
    validateFill: ({ value }) => {
      if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error('column2: enter a finite number.');
    },
  } },
  { field: 'column3', label: 'column3', width: 260 },
  { field: 'column4', label: 'column4', width: 200, pinned: 'right', cell: { props: { pasteable: false } } },
];
function reset() {
  rows.value = createRows(); commits.value = 0; error.value = ''; version.value++;
}
function commit(next: Row[]) {
  rows.value = next; error.value = ''; commits.value++;
}
</script>

<template>
  <div data-testid="vue-playground-table">
    <FeatureSample :id="card.id" :title="card[locale].title" :description="card[locale].description">
      <div class="table-toolbar">
        <button type="button" class="ui-button ui-button--outline ui-button--default" @click="reset">{{ text('편집 예제 초기화', 'Reset editing example') }}</button>
        <button type="button" class="ui-button ui-button--outline ui-button--default" @click="table?.fillSelection('down')">{{ text('아래로 채우기', 'Fill down') }}</button>
        <button type="button" class="ui-button ui-button--outline ui-button--default" @click="table?.fillSelection('right')">{{ text('오른쪽으로 채우기', 'Fill right') }}</button>
        <button type="button" class="ui-button ui-button--outline ui-button--default" :aria-pressed="autoHeight" @click="autoHeight = !autoHeight">{{ text('자동 높이', 'Automatic height') }}</button>
        <span data-testid="clipboard-edit-commits">{{ text('데이터 반영', 'Data commits') }}: {{ commits }}</span>
      </div>
      <label class="clipboard-tsv-source">
        <span>{{ text('두 값만 붙여넣기 (column1·column2)', 'Paste two values (column1 and column2)') }}</span>
        <textarea v-model="twoValues" :aria-label="text('두 값 TSV 원본', 'Two-value TSV source')" rows="1" wrap="off" />
      </label>
      <label class="clipboard-tsv-source">
        <span>{{ text('여러 행·줄바꿈 포함 붙여넣기', 'Paste multiple Rows and multiline values') }}</span>
        <textarea v-model="multiline" :aria-label="text('붙여넣기 TSV 원본', 'Paste TSV source')" rows="3" wrap="off" />
      </label>
      <p role="status" data-testid="clipboard-edit-error">{{ error }}</p>
      <CominsTable :key="version" ref="table" class="example-table" data-testid="vue-clipboard-edit"
        :data="rows" :columns="columns" :get-row-id="getRowId" :row-props="rowProps" :virtualized="true"
        :clipboard="true" :clipboard-paste="true" :fill-handle="true" :cell-selection="true" :row-selection-on-click="false"
        :get-row-height="autoHeight ? getRowHeight : undefined" :estimated-row-height="36"
        @clipboard-error="error = $event.message" @change-data="commit" />
    </FeatureSample>
  </div>
</template>
