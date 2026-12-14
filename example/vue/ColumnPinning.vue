<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import { CominsTable, type CominsColumnLayout, type CominsTableColumn, type CominsTableRef } from '../../src/vue';
import type { CominsRowId } from '../../src/model';
import type { PlaygroundLocale } from '../src/i18n/types';
import FeatureSample from './FeatureSample.vue';
const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
type Row = { id: string; name: string; region: string; owner: string; team: string; category: string; priority: string; amount: number; progress: number; createdAt: string; updatedAt: string; status: string };
const virtual = new URLSearchParams(location.search).get('fixture') === 'pinned-virtual';
const data = shallowRef<Row[]>(Array.from({ length: virtual ? 100_000 : 12 }, (_, index) => ({ id: `pin-${index + 1}`, name: `Pinned row ${index + 1}`, region: index % 3 ? 'West' : 'East', owner: index % 2 ? 'Product' : 'Platform', team: index % 2 ? 'Experience' : 'Core', category: index % 2 ? 'Growth' : 'Operations', priority: index % 3 ? 'Normal' : 'High', amount: (index + 1) * 125, progress: (index + 1) * 7, createdAt: `2026-08-${String(index + 1).padStart(2, '0')}`, updatedAt: `2026-08-${index + 13}`, status: index % 2 ? 'Review' : 'Active' })));
const columns: CominsTableColumn<Row>[] = [
  { field: 'name', label: 'name', pinned: 'left', sort: true, width: 180 },
  { field: 'region', label: 'region', sort: true, width: 140 },
  { field: 'owner', label: 'owner', sort: true, width: 160 },
  { field: 'team', label: 'team', sort: true, width: 160 },
  { field: 'category', label: 'category', sort: true, width: 160 },
  { field: 'priority', label: 'priority', sort: true, width: 130 },
  { field: 'amount', label: 'amount', sort: true, width: 140 },
  { field: 'progress', label: 'progress', sort: true, width: 140 },
  { field: 'createdAt', label: 'createdAt', sort: true, width: 180 },
  { field: 'updatedAt', label: 'updatedAt', sort: true, width: 180 },
  { field: 'status', label: 'status', pinned: 'right', sort: true, width: 140 },
  { field: 'id', label: 'id', pinned: 'right', width: 170 },
];
const headerGroups = computed(() => [{ id: 'identity', label: text('식별 정보', 'Identity'), children: ['name', 'region'], pinned: 'left' as const }]);
const rowGroups = shallowRef([{ id: 'East' }, { id: 'West' }]);
const expandedGroupIds = ref<CominsRowId[]>(['East', 'West']);
const grouping = computed(() => ({
  groups: rowGroups.value, getGroupId: (group: { id: string }) => group.id,
  getGroupLabel: (group: { id: string }) => group.id, getRowGroupId: (row: Row) => row.region,
  groupDraggable: true, expandedGroupIds: expandedGroupIds.value,
  onChangeGroups: (next: typeof rowGroups.value) => { rowGroups.value = next; },
  onChangeExpandedGroupIds: (ids: CominsRowId[]) => { expandedGroupIds.value = ids; },
  setRowGroupId: ({ row, toGroupId }: { row: Row; toGroupId: CominsRowId }) => ({ ...row, region: String(toGroupId) }),
}));
const table = ref<CominsTableRef<Row>>();
const narrow = ref(false);
const saved = ref<CominsColumnLayout>();
const layout = ref<CominsColumnLayout | null>(null);
const getRowId = (row: Row) => row.id;
function save() { saved.value = table.value?.getColumnLayout(); layout.value = saved.value ?? null; }
</script>
<template>
  <section class="feature-panel feature-panel--column-pinning" data-testid="vue-playground-table">
    <FeatureSample id="column-pinning-responsive" title="Responsive Column Pinning" :description="text('12개 고정 폭 Column으로 수평 Scroll과 left/right pin을 확인합니다. Scrollbar는 Summary 아래의 Table 최하단에 있고, 고정 block의 직접 Resize는 center 48px를 유지하는 범위로 제한됩니다.', 'Twelve fixed-width Columns demonstrate horizontal scrolling and left/right pinning. The scrollbar follows Summary at the bottom of the Table, and direct pinned-block resize stops before consuming 48px of center space.')">
      <div class="feature-controls" data-testid="feature-controls"><div class="feature-control-row" data-testid="feature-control-row"><span class="feature-control-group" data-testid="feature-actions">
        <button type="button" class="ui-button ui-button--outline ui-button--default" @click="narrow = !narrow">{{ narrow ? text('넓게 보기', 'Use wide container') : text('좁게 보기', 'Use narrow container') }}</button>
        <button type="button" class="ui-button ui-button--outline ui-button--default" @click="save">{{ text('Layout 저장', 'Save layout') }}</button>
        <button type="button" class="ui-button ui-button--outline ui-button--default" :disabled="!saved" @click="saved && table?.setColumnLayout(saved)">{{ text('Layout 복원', 'Restore layout') }}</button>
      </span></div></div>
      <pre class="state-output" data-testid="column-pinning-layout">{{ JSON.stringify(layout, null, 2) }}</pre>
      <div class="column-pinning-table-shell" :data-narrow="narrow ? 'true' : undefined">
        <CominsTable ref="table" class="example-table" data-testid="column-pinning-viewport" :data="data" :columns="columns" :get-row-id="getRowId" :virtualized="virtual" :summary="{ columns: { amount: 'sum', name: { aggregate: 'count', colSpan: 6 } } }" :body="{ height: 360 }" :theme="{ density: 'compact' }" @change-column-layout="layout = $event" />
      </div>
    </FeatureSample>
    <FeatureSample id="column-pinning-grouped" :title="text('Header Group과 Row Grouping', 'Header Group and Row Grouping')" :description="text('Pinned Header Group은 visible child 전체를 하나의 block으로 유지합니다. Group Row는 full-width 단일 Cell을 유지하고 내부 title과 control만 viewport 시작점에 고정됩니다.', 'A pinned Header Group keeps all visible children in one block. Full-width Group Rows remain single cells while their inner title and controls stay at the viewport start.')">
      <CominsTable class="example-table" data-testid="column-pinning-grouped-viewport" :data="virtual ? data.slice(0, 12) : data" :columns="columns" :column-groups="headerGroups" :row-grouping="grouping" :row-props="{ draggable: true }" @change-data="data = $event" :get-row-id="getRowId" :body="{ height: 360 }" :theme="{ density: 'compact' }" />
    </FeatureSample>
  </section>
</template>
