<script setup lang="ts">
import { computed, h, ref, shallowRef, type VNodeChild } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsCellRenderPayload, CominsTableColumn } from '../../src/vue/types';
import { createVirtualRows, type PersonRow } from '../src/fixtures/people';
import type { PlaygroundLocale } from '../src/i18n/types';
import FeatureSample from './FeatureSample.vue';
const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const rows = shallowRef(createVirtualRows(100_000)), overrides = shallowRef<Record<number, { active?: boolean; role?: string }>>({}), event = ref('');
const fixture = new URLSearchParams(window.location.search).get('fixture') ?? '';
const detailEnabled = fixture === 'row-detail-fixed' || fixture === 'row-detail-auto', detailAuto = fixture === 'row-detail-auto', heavy = fixture === 'heavy-renderer';
const expanded = ref<Array<string | number>>(detailEnabled ? [50_000] : []), growth = ref(0);
const getRowId = (row: PersonRow) => Number(row.id);
function cell(number: number): { render?: (payload: CominsCellRenderPayload<PersonRow>) => VNodeChild; format?: (payload: CominsCellRenderPayload<PersonRow>) => VNodeChild } {
  return heavy ? { render: ({ row }) => h('span', { class: 'body-virtualization-table__heavy-cell', 'data-testid': 'virtual-heavy-cell' }, [h('strong', `Data ${Number(row.id) + 1}`), h('span', `Column ${number}`)]) }
    : { format: ({ row }) => [2, 8].includes(number) ? String(row.id) : [5, 9].includes(number) ? String(Number(row.id) % 2 === 0) : `Data ${Number(row.id) + 1}` };
}
const columns: CominsTableColumn<PersonRow>[] = [
  { field: 'name', label: 'name', width: 100, minWidth: 100, sort: true, cell: cell(1) },
  { field: 'age', label: 'age', width: 100, minWidth: 100, sort: true, cell: cell(2) },
  { field: 'role', label: 'role', width: 100, minWidth: 100, sort: true, cell: cell(3) },
  { field: 'id', label: 'id', width: 140, minWidth: 100, cell: cell(4) },
  { field: 'active', label: 'active', width: 120, minWidth: 100, cell: cell(5) },
  { field: 'locked', label: 'locked', width: 160, minWidth: 100, cell: cell(6) },
  { field: 'role', id: 'group', label: 'role', width: 140, minWidth: 100, cell: cell(7) },
  { field: 'age', id: 'score', label: 'age', width: 120, minWidth: 100, cell: cell(8) },
  { field: 'active', id: 'status', label: 'active', width: 120, minWidth: 100, cell: cell(9) },
  { field: 'name', id: 'memo', label: 'name', width: 160, minWidth: 100, cell: cell(10) },
];
const items = Array.from({ length: 1000 }, (_, index) => ({ label: `Item ${index + 1}`, value: `item-${index + 1}` }));
const options = computed(() => [{ label: text('소유자', 'Owner'), value: 'Owner' }, { label: text('편집자', 'Editor'), value: 'Editor' }, { label: text('조회자', 'Viewer'), value: 'Viewer' }]);
function patch(id: number, value: { active?: boolean; role?: string }) { overrides.value = { ...overrides.value, [id]: { ...overrides.value[id], ...value } }; }
const components = computed<CominsTableColumn<PersonRow>[]>(() => [
  { field: 'name', label: 'name', minWidth: 100, width: 130, cell: { format: ({ row }) => `Data ${Number(row.id) + 1}` } },
  { field: 'active', label: 'active', minWidth: 100, width: 130, cell: { components: [{ type: 'checkbox', props: ({ row }) => ({ 'aria-label': `Data ${Number(row.id) + 1} checkbox`, checked: overrides.value[Number(row.id)]?.active ?? Number(row.id) % 2 === 0, 'data-testid': 'component-large-checkbox' }), onCheckedChange: ({ checked, row }) => patch(Number(row.id), { active: checked }) }] } },
  { field: 'name', id: 'button', label: 'name', minWidth: 120, width: 150, cell: { components: [{ type: 'button', props: ({ row }) => ({ children: `Data ${Number(row.id) + 1}`, 'data-testid': 'component-large-button' }), onClick: ({ row }) => { event.value = `Button: Data ${Number(row.id) + 1}`; } }] } },
  { field: 'role', id: 'select', label: 'role', minWidth: 130, width: 150, cell: { render: ({ row }) => h('select', { 'aria-label': `Data ${Number(row.id) + 1} select`, class: 'comins-table__component comins-table__component-select', 'data-testid': 'component-large-select', value: overrides.value[Number(row.id)]?.role ?? (Number(row.id) % 2 === 0 ? 'Owner' : 'Viewer'), onChange: (change: Event) => patch(Number(row.id), { role: (change.currentTarget as HTMLSelectElement).value }), onClick: (event: Event) => event.stopPropagation(), onKeydown: (event: Event) => event.stopPropagation(), onMousedown: (event: Event) => event.stopPropagation(), onPointerdown: (event: Event) => event.stopPropagation() }, options.value.map(option => h('option', { value: option.value }, option.label))) } },
  { field: 'age', id: 'progress', label: 'age', minWidth: 140, width: 160, cell: { components: [{ type: 'progress', props: ({ row }) => ({ 'aria-label': `Data ${Number(row.id) + 1} progress`, max: 100, value: Number(row.id) % 100, 'data-testid': 'component-large-progress' }) }] } },
  { field: 'name', id: 'virtual-list', label: 'name', minWidth: 170, width: 200, cell: { components: [{ type: 'virtual-list', items, props: { 'aria-label': 'Component large virtual list', height: 84, itemHeight: 28, limit: 3 } }] } },
  { field: 'role', id: 'radio', label: 'role', minWidth: 260, width: 280, cell: { components: [{ type: 'radio', options: options.value, props: ({ row }) => ({ 'aria-label': `Data ${Number(row.id) + 1} radio`, value: overrides.value[Number(row.id)]?.role ?? (Number(row.id) % 2 === 0 ? 'Owner' : 'Viewer'), 'data-testid': 'component-large-radio' }), onValueChange: ({ row, value }) => patch(Number(row.id), { role: value }) }] } },
]);
function detailContent() { return h('div', { 'data-testid': `row-detail-perf-${detailAuto ? 'auto' : 'fixed'}`, style: { display: 'grid', gap: '12px', maxHeight: '640px', overflow: 'auto' } }, [
  h('strong', text('owner 50000의 성능 Detail', 'Performance Detail for owner 50000')),
  h('span', text('제한된 내용으로 mixed-height 가상화를 검증합니다.', 'Bounded content verifies mixed-height virtualization without expanding owner Rows.')),
  ...(detailAuto ? [h('button', { type: 'button', 'data-testid': 'row-detail-perf-grow', disabled: growth.value >= 4, onClick: () => { growth.value = Math.min(4, growth.value + 1); } }, text('측정형 Detail 늘리기', 'Grow measured Detail'))] : []),
  ...Array.from({ length: growth.value }, (_, index) => h('p', { 'data-testid': 'row-detail-perf-grown-block', style: { margin: 0, minHeight: '96px' } }, text(`제한된 측정형 content block ${index + 1}/4.`, `Bounded measured content block ${index + 1} of 4.`))),
]); }
</script>
<template>
  <div data-testid="vue-body-showcase">
    <FeatureSample id="body" :title="text('대용량 데이터 표시', 'Large dataset rendering')" :description="text('10만 Row를 처음부터 로드하고 안정적인 ID와 전체 pageSize로 가상화 렌더링을 제한합니다.', 'Load 100,000 Rows up front and keep rendered Rows bounded through virtualization, stable IDs and a full pageSize.')">
      <CominsTable class="example-table body-virtualization-table" :data="rows" :columns="columns" :get-row-id="getRowId" :row-props="{ draggable: true }" multi-sort :pagination="{ pageIndex: 0, pageSize: rows.length }" :theme="{ density: 'compact' }" virtualized data-testid="data-table-viewport" @change-data="rows = $event" :expanded-row-ids="detailEnabled ? expanded : undefined" :render-row-detail="detailEnabled ? detailContent : undefined" :row-detail-height="detailEnabled ? detailAuto ? () => 'auto' : 360 : undefined" @change-expanded-row-ids="expanded = $event" />
    </FeatureSample>
    <FeatureSample id="component-large-virtualization" :title="text('컴포넌트 기반 10만 행 가상 스크롤', '100,000-Row Component virtualization')" :description="text('기본 buffer-size 10과 작은 override 상태로 10만 Component Row를 렌더링합니다.', 'Render 100,000 Rows with Component Cells using buffer-size 10 and small override state.')">
      <p class="body-virtualization-table__event" data-testid="component-large-event">{{ event || text('컴포넌트 대용량 이벤트 대기', 'Waiting for a large Component event') }}</p>
      <CominsTable class="example-table body-virtualization-table component-large-virtualization-table" :data="rows" :columns="components" :get-row-id="getRowId" :row-props="{ draggable: true }" :pagination="{ pageIndex: 0, pageSize: rows.length }" :row-height="112" :theme="{ density: 'compact' }" virtualized data-testid="data-table-viewport-component-large" @change-data="rows = $event" />
    </FeatureSample>
  </div>
</template>
