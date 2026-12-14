<script setup lang="ts">
import { computed, defineComponent, h, ref } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsTableColumn } from '../../src/vue/types';
import type { PlaygroundLocale } from '../src/i18n/types';
import FeatureSample from './FeatureSample.vue';
type Row = { id: number; text: string };
const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const long = ref(false), narrow = ref(false), detail = ref(false);
const ExpandingContent = defineComponent({
  props: { value: { type: String, required: true } },
  setup: content => { const expanded = ref(false); return () => h('div', [
    h('button', { type: 'button', class: 'ui-button', 'aria-pressed': expanded.value, 'data-testid': 'renderer-resize', onClick: () => { expanded.value = !expanded.value; } }, text('콘텐츠 펼침', 'Expanded content')),
    h('div', content.value + (expanded.value ? ' Dynamic renderer content.'.repeat(12) : '')),
  ]); },
});
const baseColumns: CominsTableColumn<Row>[] = [
  { field: 'id', label: 'id', width: 100, pinned: 'left', cell: { props: { style: { textAlign: 'right' } } } },
  { field: 'text', label: 'text', width: 400, cell: { render: ({ value, row }) => h('div', { style: { whiteSpace: 'normal', lineHeight: '20px' } }, row.id === 0 ? h(ExpandingContent, { value }) : String(value)) } },
];
const columns = computed(() => baseColumns.map(column => column.field === 'text' ? { ...column, width: narrow.value ? 240 : 400 } : column));
const data = computed<Row[]>(() => Array.from({ length: 100_000 }, (_, id) => ({ id, text: `Row ${id}. ` + 'Variable content wraps naturally. '.repeat(id % 5 + (long.value ? 12 : 1)) })));
const getRowId = (row: Row) => row.id, auto = () => 'auto' as const;
const detailContent = () => h('div', { style: { height: '120px' }, 'data-testid': 'auto-height-detail-content' }, text('독립적으로 측정하는 Detail 콘텐츠', 'Independently measured detail content'));
</script>
<template>
  <div data-testid="vue-auto-height-showcase"><FeatureSample id="auto-row-height" :title="text('Row 자동 높이', 'Automatic row height')" :description="text('Renderer 콘텐츠를 측정하여 100,000개 Row의 가변 높이 가상화를 처리합니다.', 'Renderer content determines variable heights across 100,000 virtual rows.')">
    <div class="table-toolbar">
      <button type="button" class="ui-button" :aria-pressed="long" data-testid="auto-height-content" @click="long = !long">{{ text('긴 콘텐츠', 'Long content') }}</button>
      <button type="button" class="ui-button" :aria-pressed="narrow" data-testid="auto-height-width" @click="narrow = !narrow">{{ text('좁은 너비', 'Narrow width') }}</button>
      <button type="button" class="ui-button" :aria-pressed="detail" data-testid="auto-height-detail" @click="detail = !detail">Row Detail</button>
    </div>
    <div :style="{ height: '420px', width: narrow ? '420px' : '760px', maxWidth: '100%' }">
      <CominsTable :data="data" :columns="columns" :get-row-id="getRowId" :expanded-row-ids="detail ? [0] : []" :render-row-detail="detailContent" :get-row-height="auto" :estimated-row-height="56" :row-props="{ draggable: false }" virtualized data-testid="auto-height-viewport" />
    </div>
  </FeatureSample></div>
</template>
