<script setup lang="ts">
import { computed, ref } from 'vue';
import CominsTable from '../../../src/vue/CominsTable.vue';
import type { CominsTableColumn } from '../../../src/vue/types';
import { exportCominsRowsToCsv, exportCominsRowsToJson, type CominsExportColumn } from '../../../src/core';
import { createExampleRows, type PersonRow } from '../../src/fixtures/people';
import type { PlaygroundLocale } from '../../src/i18n/types';
import FeatureSample from '../FeatureSample.vue';
import CsvFileSample from './CsvFileSample.vue';
import StructuredExportSample from './StructuredExportSample.vue';

const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const mode = ref<'csv' | 'json'>('csv');
const rows = createExampleRows(30);
const columns: CominsTableColumn<PersonRow>[] = [
  { field: 'name', label: 'name', minWidth: 100, sort: true },
  { field: 'age', label: 'age', minWidth: 100, sort: true },
  { field: 'role', label: 'role', minWidth: 100 },
];
const exportColumns: CominsExportColumn<PersonRow>[] = [
  { id: 'name', label: 'name', value: row => row.name },
  { id: 'age', label: 'age', value: (_row, index) => `Data ${index + 1}` },
  { id: 'role', label: 'role', value: row => row.role },
];
const output = computed(() => {
  const options = { rows, columns: exportColumns };
  return mode.value === 'csv' ? exportCominsRowsToCsv(options) : exportCominsRowsToJson(options);
});
const getRowId = (row: PersonRow) => row.id;
</script>

<template>
  <div data-testid="vue-playground-table">
    <FeatureSample id="export" :title="text('내보내기 헬퍼', 'Export Helper')"
      :description="text(
        'exportCominsRowsToCsv와 exportCominsRowsToJson은 현재 data 배열과 Column value getter를 받아 dependency-free 문자열을 생성합니다.',
        'exportCominsRowsToCsv and exportCominsRowsToJson generate dependency-free strings from the current data array and Column value getters.',
      )">
      <div class="table-toolbar">
        <button v-for="value in (['csv', 'json'] as const)" :key="value" type="button"
          class="ui-button ui-button--outline ui-button--default" :aria-pressed="mode === value"
          @click="mode = value">{{ value.toUpperCase() }}</button>
        <span class="table-toolbar__state" data-testid="export-mode">{{ mode.toUpperCase() }}</span>
      </div>
      <CominsTable class="example-table" data-testid="export-viewport" :data="rows" :columns="columns"
        :get-row-id="getRowId" :pagination="{ pageIndex: 0, pageSize: 30 }" :theme="{ density: 'compact' }" />
      <pre class="state-output" data-testid="export-output">{{ output }}</pre>
    </FeatureSample>
    <CsvFileSample :locale="locale" />
    <StructuredExportSample :locale="locale" />
  </div>
</template>
