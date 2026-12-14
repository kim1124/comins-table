<script setup lang="ts">
import { computed, h } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsTableColumn } from '../../src/vue/types';
import type { VueSummary } from '../../src/vue/feature-types';
import type { PlaygroundLocale } from '../src/i18n/types';
import FeatureSample from './FeatureSample.vue';
import { dataExamples } from './data-examples';

type Row = { id: string; item: string; quantity: number; unitPrice: number; amount: number; score: number };
const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const rows: Row[] = [
  { amount: 200, id: 'summary-a', item: 'Alpha', quantity: 2, score: 80, unitPrice: 100 },
  { amount: 600, id: 'summary-b', item: 'Beta', quantity: 3, score: 90, unitPrice: 200 },
  { amount: 1500, id: 'summary-c', item: 'Gamma', quantity: 5, score: 70, unitPrice: 300 },
];
const columns: CominsTableColumn<Row>[] = [
  { field: 'item', label: 'item', minWidth: 120 },
  { field: 'quantity', label: 'quantity', minWidth: 100 },
  { field: 'unitPrice', label: 'unitPrice', minWidth: 120 },
  { field: 'amount', label: 'amount', minWidth: 120 },
  { field: 'score', label: 'score', minWidth: 100 },
];
const getRowId = (row: Row) => row.id;
const summaries = computed<Record<string, VueSummary<Row>>>(() => ({
  'summary-basic': { columns: { item: 'count', quantity: 'sum', unitPrice: 'avg', amount: 'max', score: 'min' } },
  'summary-colspan': { columns: {
    item: { aggregate: () => text('총합', 'Grand Total'), colSpan: 3 }, amount: 'sum', score: 'avg',
  } },
  'summary-format': { label: text('포맷 적용', 'Formatted'), columns: {
    item: { aggregate: () => text('포맷 적용', 'Formatted'), colSpan: 3 },
    amount: { aggregate: 'sum', format: ({ value }) => h('strong', `₩${Number(value).toLocaleString('en-US')}`) },
    score: { aggregate: 'avg', format: ({ value }) => props.locale === 'ko' ? `${Number(value).toFixed(1)}점` : `${Number(value).toFixed(1)} points` },
  } },
  'summary-style': { class: 'summary-row-highlight', style: { fontWeight: 800 }, columns: {
    item: { aggregate: () => text('스타일 적용 합계', 'Styled Total'), colSpan: 3 },
    amount: { aggregate: 'sum', class: 'summary-cell-emphasis', colSpan: 2, style: { textAlign: 'right' } },
  } },
}));
function description(id: string, original: string) {
  return id === 'summary-format' ? text(
    'aggregate 결과를 format callback에서 통화, 소수점 또는 Vue VNode로 변환합니다.',
    'Transform aggregate results into currency, decimals, or Vue VNode values in a format callback.',
  ) : original;
}
</script>

<template>
  <div data-testid="vue-playground-table">
    <FeatureSample v-for="card in dataExamples['summary-row']" :key="card.id" :id="card.id"
      :title="card[locale].title" :description="description(card.id, card[locale].description)">
      <CominsTable class="example-table" :class="{ 'summary-style-table': card.id === 'summary-style' }"
        :data-testid="`vue-${card.id}`" :data="rows" :columns="columns" :get-row-id="getRowId" :summary="summaries[card.id]" />
    </FeatureSample>
  </div>
</template>
