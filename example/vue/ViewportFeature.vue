<script setup lang="ts">
import { computed, h, ref } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import { useCominsViewport } from '../../src/vue/viewport';
import type { CominsTableColumn } from '../../src/vue/types';
import type { CominsViewportRequest } from '../../src/browser/viewport-requests';
import type { PlaygroundLocale } from '../src/i18n/types';
import FeatureSample from './FeatureSample.vue';
import { waitForExample } from './async-data';
type Row = { id: number; text: string };
const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const automatic = ref(true), query = ref(0), slow = ref(false), fail = ref(false), expanded = ref(false);
const columns = computed<CominsTableColumn<Row>[]>(() => [
  { field: 'id', label: 'id', width: 100, pinned: 'left', cell: { props: { style: { textAlign: 'right' } } } },
  { field: 'text', label: 'text', width: 450, cell: { render: ({ value }) => h('div', { style: { whiteSpace: automatic.value ? 'normal' : 'nowrap', lineHeight: '20px', overflow: 'hidden', textOverflow: 'ellipsis' } }, String(value) + (expanded.value ? ' Additional content changes the measured row height.'.repeat(6) : '')) } },
]);
const getRowId = (row: Row) => row.id, auto = () => 'auto' as const;
async function getRows(request: CominsViewportRequest): Promise<Row[]> {
  const currentQuery = query.value, shouldFail = fail.value, delay = slow.value ? 350 : 40;
  await waitForExample(delay, request.signal);
  if (shouldFail) throw new Error('Example request failure');
  return Array.from({ length: request.endIndex - request.startIndex }, (_, offset) => {
    const id = request.startIndex + offset;
    return { id, text: `Result ${currentQuery}, row ${id}. ` + 'Content determines the height. '.repeat(id % 5 + 1) };
  });
}
const viewport = useCominsViewport<Row>(() => ({ rowCount: 1_000_000, queryKey: query.value, getRows, getRowId }));
</script>
<template>
  <div data-testid="vue-viewport-showcase"><FeatureSample id="viewport-datasource" :title="text('Viewport 데이터 조회', 'Viewport loading')" :description="text('전체 1,000,000건 중 화면 주변 구간만 읽습니다. Viewport는 Row Drag를 지원하지 않습니다.', 'Load only the current region of a million-row dataset. Viewport does not support Row Drag; reordering requires server-side ordering and reloading.')">
    <div class="table-toolbar">
      <button type="button" class="ui-button" :aria-pressed="automatic" data-testid="viewport-auto-height" @click="automatic = !automatic">{{ text('자동 높이', 'Auto height') }}</button>
      <button type="button" class="ui-button" :aria-pressed="slow" data-testid="viewport-slow" @click="slow = !slow">{{ text('느린 응답', 'Slow response') }}</button>
      <button type="button" class="ui-button" :aria-pressed="fail" data-testid="viewport-fail" @click="fail = !fail">{{ text('오류 응답', 'Fail requests') }}</button>
      <button type="button" data-testid="viewport-reset" @click="query++">{{ text('검색 결과 변경', 'Change query') }}</button>
      <button type="button" data-testid="viewport-content" @click="expanded = !expanded">{{ text('콘텐츠 길이 변경', 'Change content length') }}</button>
      <span data-testid="viewport-cache-state">{{ text('보관 중', 'Cached') }}: {{ viewport.data.value.blocks.reduce((count, block) => count + block.rows.length, 0) }} / 1,000,000</span>
    </div>
    <div style="height: 420px"><CominsTable v-bind="viewport.tableProps.value" :columns="columns" :get-row-height="automatic ? auto : undefined" :estimated-row-height="56" data-testid="viewport-datasource-viewport" /></div>
  </FeatureSample></div>
</template>
