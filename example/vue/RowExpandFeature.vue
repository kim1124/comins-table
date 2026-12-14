<script setup lang="ts">
import { h, onBeforeUnmount, ref } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsTableColumn, CominsTableProps, CominsTableRef } from '../../src/vue/types';
import type { PlaygroundLocale } from '../src/i18n/types';
import FeatureSample from './FeatureSample.vue';
import { dataExamples } from './data-examples';

type Row = { id: string; name: string; age: number; role: string; status: string };
const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const fixedRows: Row[] = [
  { age: 31, id: 'fixed-1', name: 'Alpha', role: 'Owner', status: 'Active' },
  { age: 42, id: 'fixed-2', name: 'Beta', role: 'Editor', status: 'Review' },
  { age: 27, id: 'fixed-3', name: 'Gamma', role: 'Viewer', status: 'Active' },
  { age: 36, id: 'fixed-4', name: 'Delta', role: 'Editor', status: 'Paused' },
  { age: 29, id: 'fixed-5', name: 'Epsilon', role: 'Viewer', status: 'Active' },
  { age: 48, id: 'fixed-6', name: 'Zeta', role: 'Owner', status: 'Review' },
  { age: 34, id: 'fixed-7', name: 'Eta', role: 'Editor', status: 'Active' },
  { age: 25, id: 'fixed-8', name: 'Theta', role: 'Viewer', status: 'Paused' },
];
const autoRows: Row[] = [
  { age: 33, id: 'auto-1', name: 'Measured Alpha', role: 'Owner', status: 'Active' },
  { age: 38, id: 'auto-2', name: 'Measured Beta', role: 'Editor', status: 'Review' },
  { age: 26, id: 'auto-3', name: 'Measured Gamma', role: 'Viewer', status: 'Active' },
  { age: 45, id: 'auto-4', name: 'Measured Delta', role: 'Owner', status: 'Paused' },
  { age: 30, id: 'auto-5', name: 'Measured Epsilon', role: 'Editor', status: 'Active' },
  { age: 41, id: 'auto-6', name: 'Measured Zeta', role: 'Viewer', status: 'Review' },
];
const tallRows: Row[] = Array.from({ length: 30 }, (_, index) => ({
  age: 24 + index % 20, id: index === 1 ? 'tall-owner' : `tall-${index + 1}`,
  name: index === 1 ? 'Viewport-tall owner' : `Following owner ${index + 1}`,
  role: index % 2 === 0 ? 'Editor' : 'Viewer', status: index % 3 === 0 ? 'Review' : 'Active',
}));
const fixedColumns: CominsTableColumn<Row>[] = [
  { field: 'name', label: 'name', minWidth: 180, sort: true, width: 260 },
  { field: 'age', label: 'age', minWidth: 140, sort: true, width: 220 },
  { field: 'role', label: 'role', minWidth: 180, sort: true, width: 240 },
  { field: 'status', label: 'status', minWidth: 180, sort: true, width: 240 },
  { field: 'id', label: 'id', minWidth: 220, width: 280 },
];
const autoColumns: CominsTableColumn<Row>[] = [
  { field: 'name', label: 'name', minWidth: 180, sort: true, width: 220 },
  { field: 'role', label: 'role', minWidth: 180, width: 220 },
  { field: 'status', label: 'status', minWidth: 180, width: 220 },
];
const fixedTable = ref<CominsTableRef<Row>>();
const fixedExpanded = ref<Array<string | number>>([]);
const autoExpanded = ref<Array<string | number>>([]);
const tallExpanded = ref<Array<string | number>>([]);
const fixedPage = ref(0);
const grown = ref(false);
const getRowId = (row: Row) => row.id;
let growTimer: ReturnType<typeof setTimeout> | undefined;
onBeforeUnmount(() => { if (growTimer !== undefined) clearTimeout(growTimer); });
const fixedDetail: NonNullable<CominsTableProps<Row>['renderRowDetail']> = ({ row }) => h('div', {
  'data-testid': `fixed-detail-${row.id}`, style: { alignContent: 'start', display: 'grid', gap: '12px', height: '100%', overflow: 'hidden' },
}, [
  h('strong', text(`${row.data.name}의 고정 Detail`, `Fixed Detail for ${row.data.name}`)),
  h('span', text(`안정적인 owner id: ${row.id}`, `Stable owner id: ${row.id}`)),
  h('button', { type: 'button', 'data-testid': `fixed-detail-action-${row.id}`,
    onClick: () => { fixedExpanded.value = fixedExpanded.value.filter(id => id !== row.id); } }, text('이 고정 Detail 접기', 'Collapse this fixed Detail')),
]);
const autoDetail: NonNullable<CominsTableProps<Row>['renderRowDetail']> = ({ row }) => h('div', {
  'data-testid': `auto-detail-${row.id}`, style: { display: 'grid', gap: '10px' },
}, [
  h('strong', text(`${row.data.name}의 자동 Detail`, `Automatic Detail for ${row.data.name}`)),
  h('p', text('자동 Detail 높이는 측정된 border box를 따르며 너비나 내용이 변경되면 다시 측정됩니다.',
    'Automatic Detail height follows the measured border box and is remeasured when its width or content changes.')),
  h('button', { type: 'button', disabled: grown.value, 'data-testid': `auto-detail-grow-${row.id}`,
    onClick: () => { if (growTimer === undefined) growTimer = setTimeout(() => { grown.value = true; growTimer = undefined; }, 50); } }, text('자동 Detail 늘리기', 'Grow automatic Detail')),
  grown.value ? h('div', { 'data-testid': 'auto-detail-grown-content' }, [
    h('p', text('Detail이 mount된 뒤 비동기 내용이 추가되었습니다.', 'Asynchronous content was added after the Detail mounted.')),
    h('p', text('공유 observer는 mount된 자동 Detail block만 갱신합니다.', 'The shared observer updates only the mounted automatic Detail block.')),
    h('p', text('측정이 owner Slot 높이를 갱신하는 동안 controlled ID는 유지됩니다.', 'Controlled IDs remain stable while measurement updates the owner Slot height.')),
    h('p', text('컬럼 너비 변경은 이전 너비의 캐시 측정을 무효화합니다.', 'Column width changes invalidate stale-width cached measurements.')),
    h('p', text('선택, 정렬, 페이지네이션은 owner Row만 대상으로 합니다.', 'Selection, sorting, and pagination address owner business Rows only.')),
    h('div', { 'data-testid': 'auto-detail-width-sensitive-grid', style: { display: 'grid', gap: '8px', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))' } },
      Array.from({ length: 6 }, (_, index) => h('span', { key: index, style: { alignItems: 'center', border: '1px solid #cbd5e1', display: 'flex', minHeight: '40px', padding: '8px' } },
        text(`너비 반응형 측정 block ${index + 1}`, `Width-sensitive measured block ${index + 1}`)))),
  ]) : null,
]);
const tallDetail: NonNullable<CominsTableProps<Row>['renderRowDetail']> = ({ row }) => h('div', {
  'data-testid': `tall-detail-${row.id}`, style: { alignContent: 'start', display: 'grid', gap: '12px', height: '100%' },
}, [
  h('strong', text(`${row.data.name}의 viewport보다 큰 Detail`, `Viewport-tall Detail for ${row.data.name}`)),
  h('button', { type: 'button', 'data-testid': 'tall-detail-secondary-action' }, text('큰 Detail 보조 동작', 'Tall Detail secondary action')),
  h('div', { 'aria-hidden': true, style: { minHeight: '700px' } }),
  h('button', { type: 'button', 'data-testid': 'tall-detail-last-action' }, text('큰 Detail 마지막 동작', 'Tall Detail final action')),
]);
</script>

<template>
  <div data-testid="vue-playground-table">
    <FeatureSample :id="dataExamples['row-expand'][0]!.id" :title="dataExamples['row-expand'][0]![locale].title" :description="dataExamples['row-expand'][0]![locale].description">
      <div class="feature-controls"><div class="feature-control-row"><span class="feature-control-group">
        <button type="button" class="ui-button ui-button--outline ui-button--default" :disabled="fixedPage === 0" :aria-label="text('이전 Row Expand 페이지', 'Previous Row Expand page')" @click="fixedPage = 0">{{ text('이전 페이지', 'Previous page') }}</button>
        <button type="button" class="ui-button ui-button--outline ui-button--default" :disabled="fixedPage === 1" :aria-label="text('다음 Row Expand 페이지', 'Next Row Expand page')" @click="fixedPage = 1">{{ text('다음 페이지', 'Next page') }}</button>
        <button type="button" class="ui-button ui-button--outline ui-button--default" @click="fixedTable?.setColumnLayout({ columns: { age: { hidden: true } }, order: ['status', 'name', 'role', 'id', 'age'] })">{{ text('Status를 앞으로 이동하고 Age 숨기기', 'Move Status first and hide Age') }}</button>
        <button type="button" class="ui-button ui-button--outline ui-button--default" @click="fixedTable?.setColumnLayout({ columns: {}, order: ['name', 'age', 'role', 'status', 'id'] })">{{ text('컬럼 복원', 'Restore Columns') }}</button>
        <button type="button" class="ui-button ui-button--outline ui-button--default" @click="fixedExpanded = []">{{ text('고정 Detail 모두 접기', 'Collapse all fixed Details') }}</button>
      </span></div></div>
      <pre class="state-output" data-testid="row-expand-fixed-state">{{ JSON.stringify(fixedExpanded, null, 2) }}</pre>
      <CominsTable ref="fixedTable" class="example-table" data-testid="vue-row-expand-fixed" :data="fixedRows" :columns="fixedColumns" :get-row-id="getRowId"
        :expanded-row-ids="fixedExpanded" :row-detail-height="240" :render-row-detail="fixedDetail" :row-height="36" :row-props="{ draggable: true }"
        :pagination="{ pageIndex: fixedPage, pageSize: 4 }" :theme="{ density: 'compact' }" @change-expanded-row-ids="fixedExpanded = $event.slice(-1)" />
    </FeatureSample>
    <FeatureSample :id="dataExamples['row-expand'][1]!.id" :title="dataExamples['row-expand'][1]![locale].title" :description="text(
      'rowDetailHeight에서 auto를 반환하면 mounted Detail을 측정합니다. 버튼은 비동기로 내용을 늘려 같은 owner Slot의 측정 높이를 갱신합니다.',
      'Returning auto from rowDetailHeight measures mounted Details. The button grows content asynchronously and updates the same owner Slot height.')">
      <pre class="state-output" data-testid="row-expand-auto-state">{{ JSON.stringify(autoExpanded, null, 2) }}</pre>
      <CominsTable class="example-table" data-testid="vue-row-expand-auto" :data="autoRows" :columns="autoColumns" :get-row-id="getRowId"
        :expanded-row-ids="autoExpanded" :row-detail-height="() => 'auto'" :render-row-detail="autoDetail" :row-height="36" :virtualized="true" :buffer-size="4"
        :pagination="{ pageIndex: 0, pageSize: autoRows.length }" :theme="{ density: 'compact' }" @change-expanded-row-ids="autoExpanded = $event.slice(-1)" />
    </FeatureSample>
    <FeatureSample :id="dataExamples['row-expand'][2]!.id" :title="dataExamples['row-expand'][2]![locale].title" :description="dataExamples['row-expand'][2]![locale].description">
      <pre class="state-output" data-testid="row-expand-tall-state">{{ JSON.stringify(tallExpanded, null, 2) }}</pre>
      <div class="row-expand-tall-frame" data-testid="row-expand-tall-frame">
        <CominsTable class="example-table" data-testid="vue-row-expand-tall" :data="tallRows" :columns="autoColumns" :get-row-id="getRowId"
          :expanded-row-ids="tallExpanded" :row-detail-height="960" :render-row-detail="tallDetail" :row-height="36" :virtualized="true" :buffer-size="3"
          :pagination="{ pageIndex: 0, pageSize: tallRows.length }" :theme="{ density: 'compact' }" @change-expanded-row-ids="tallExpanded = $event.slice(-1)" />
      </div>
    </FeatureSample>
  </div>
</template>
