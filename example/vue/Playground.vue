<script setup lang="ts">
import DataFeatures from './DataFeatures.vue';
import { dataExamples } from './data-examples';
import ComponentFeature from './ComponentFeature.vue';
import ContextMenuFeature from './ContextMenuFeature.vue';
import SelectionClipboard from './SelectionClipboard.vue';
import ColumnPinning from './ColumnPinning.vue';
import ColumnGroups from './ColumnGroups.vue';
import RowFeature from './RowFeature.vue';
import RefApiFeature from './RefApiFeature.vue';
import SizeFeature from './SizeFeature.vue';
import HeaderFeature from './HeaderFeature.vue';
import SummaryRowFeature from './SummaryRowFeature.vue';
import ColumnFilteringFeature from './ColumnFilteringFeature.vue';
import RowExpandFeature from './RowExpandFeature.vue';
import ClipboardEditFeature from './ClipboardEditFeature.vue';
import TreeFeature from './TreeFeature.vue';
import ExportFeature from './export/ExportFeature.vue';
import BasicFeature from './BasicFeature.vue';
import BasicCrudFeature from './BasicCrudFeature.vue';
import ThemeFeature from './ThemeFeature.vue';
import CellFeature from './CellFeature.vue';
import LoadingStateFeature from './LoadingStateFeature.vue';
import InfiniteScrollFeature from './InfiniteScrollFeature.vue';
import LazyLoadFeature from './LazyLoadFeature.vue';
import ViewportFeature from './ViewportFeature.vue';
import BodyFeature from './BodyFeature.vue';
import AutoRowHeightFeature from './AutoRowHeightFeature.vue';
import RowGroupingFeature from './RowGroupingFeature.vue';
import CrossTableDragFeature from './CrossTableDragFeature.vue';
import PaginationFeature from './PaginationFeature.vue';
import { computed, ref, shallowRef } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsTableColumn, CominsTableRef } from '../../src/vue/types';
import type { FeatureId } from '../src/features/types';
import type { PlaygroundLocale } from '../src/i18n/types';
import { createExampleRows, type PersonRow } from '../src/fixtures/people';
import { getVueFeatureStatus } from './capabilities';

const props = defineProps<{ featureId: FeatureId; locale: PlaygroundLocale }>();
const dataFeatureIds = Object.keys(dataExamples);
const status = computed(() => getVueFeatureStatus(props.featureId));
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const automatic = computed(() => props.featureId === 'auto-row-height');
const virtualized = computed(() => props.featureId === 'body' || automatic.value);
const initial = virtualized.value ? Array.from({ length: 100_000 }, (_, index) => ({
  id: String(index), age: index, name: `Data ${index + 1}`, role: index % 2 ? 'Viewer' : 'Owner',
  locked: `Row ${index}. ` + 'Variable content wraps naturally. '.repeat(index % 5 + 1), active: index % 2 === 0,
})) : createExampleRows(30);
const data = shallowRef<PersonRow[]>(initial);
const expanded = ref(false);
const narrow = ref(false);
const loading = ref(false);
const showHeader = ref(true);
const selectionOnClick = ref(true);
const theme = ref('basic');
const selected = ref<Array<string | number>>([]);
const output = ref('');
let nextRowId = 0;
const table = ref<CominsTableRef<PersonRow>>();
const columns = computed<CominsTableColumn<PersonRow>[]>(() => props.featureId === 'body' ? [
  { field: 'name', label: 'name', width: 100, sort: true }, { field: 'age', label: 'age', width: 100, sort: true },
  { field: 'role', label: 'role', width: 100, sort: true }, { field: 'id', label: 'id', width: 140 },
  { field: 'active', label: 'active', width: 120 }, { field: 'locked', label: 'locked', width: 160 },
  { field: 'role', id: 'group', label: 'role', width: 140 }, { field: 'age', id: 'score', label: 'age', width: 120 },
  { field: 'active', id: 'status', label: 'active', width: 120 }, { field: 'name', id: 'memo', label: 'name', width: 160 },
] : automatic.value ? [
  { field: 'id', label: 'id', width: 100 },
  { field: 'locked', label: 'text', width: narrow.value ? 240 : 400,
    cell: { format: ({ value }) => `${value ?? ''}${expanded.value ? ' Dynamic renderer content.'.repeat(12) : ''}` } },
] : [
  { field: 'name', label: 'name', width: 180, minWidth: 120, maxWidth: 400, sort: true },
  { field: 'age', label: 'age', width: 100, sort: true },
  { field: 'role', label: 'role', width: 160, sort: true },
]);
const getRowId = (row: PersonRow) => row.id;
const getRowHeight = () => 'auto' as const;
function reset() { data.value = initial; selected.value = []; table.value?.setSelectedRows([]); table.value?.clearSort(); output.value = ''; }
function add() { data.value = [...data.value, { id: `added-${nextRowId++}`, name: 'New row', age: 0, role: 'Viewer' }]; }
function update() { const ids = new Set(selected.value); data.value = data.value.map(row => ids.has(row.id) ? { ...row, name: `${row.name} updated` } : row); }
function remove() { const ids = new Set(selected.value); data.value = data.value.filter(row => !ids.has(row.id)); }
function inspect() { output.value = JSON.stringify({ selection: table.value?.getSelection(), sort: table.value?.getSortModel(), rows: table.value?.getSelectedRows() }); }
</script>
<template>
  <section class="feature-panel" :class="[`feature-panel--${featureId === 'component' ? 'components' : featureId === 'basic-crud' ? 'crud' : featureId === 'body' ? 'virtualization' : featureId}`, { 'feature-panel--components': featureId === 'row-expand' }]" :data-vue-status="status" :data-vue-feature="featureId">
    <BasicFeature v-if="featureId === 'basic'" :locale="locale" />
    <BasicCrudFeature v-else-if="featureId === 'basic-crud'" :locale="locale" />
    <ThemeFeature v-else-if="featureId === 'theme'" :locale="locale" />
    <CellFeature v-else-if="featureId === 'cell'" :locale="locale" />
    <LoadingStateFeature v-else-if="featureId === 'loading'" :locale="locale" />
    <InfiniteScrollFeature v-else-if="featureId === 'infinite-scroll'" :locale="locale" />
    <LazyLoadFeature v-else-if="featureId === 'lazy-load'" :locale="locale" />
    <ViewportFeature v-else-if="featureId === 'viewport-datasource'" :locale="locale" />
    <BodyFeature v-else-if="featureId === 'body'" :locale="locale" />
    <AutoRowHeightFeature v-else-if="featureId === 'auto-row-height'" :locale="locale" />
    <RowGroupingFeature v-else-if="featureId === 'row-grouping'" :locale="locale" />
    <CrossTableDragFeature v-else-if="featureId === 'cross-table-drag'" :locale="locale" />
    <PaginationFeature v-else-if="featureId === 'pagination'" :locale="locale" />
    <SummaryRowFeature v-else-if="featureId === 'summary-row'" :locale="locale" />
    <ColumnFilteringFeature v-else-if="featureId === 'column-filtering'" :locale="locale" />
    <RowExpandFeature v-else-if="featureId === 'row-expand'" :locale="locale" />
    <ClipboardEditFeature v-else-if="featureId === 'visual-fill-handle'" :locale="locale" />
    <TreeFeature v-else-if="featureId === 'tree-grid'" :locale="locale" />
    <ExportFeature v-else-if="featureId === 'export'" :locale="locale" />
    <DataFeatures v-else-if="dataFeatureIds.includes(featureId)" :feature-id="featureId as keyof typeof dataExamples" :locale="locale" />
    <ComponentFeature v-else-if="featureId === 'component'" :locale="locale" />
    <ContextMenuFeature v-else-if="featureId === 'context-menu'" :locale="locale" />
    <SelectionClipboard v-else-if="featureId === 'selection-clipboard'" :locale="locale" />
    <ColumnPinning v-else-if="featureId === 'column-pinning'" :locale="locale" />
    <ColumnGroups v-else-if="featureId === 'column-groups'" :locale="locale" />
    <RowFeature v-else-if="featureId === 'row'" :locale="locale" />
    <RefApiFeature v-else-if="featureId === 'ref-api'" :locale="locale" />
    <SizeFeature v-else-if="featureId === 'size'" :locale="locale" />
    <HeaderFeature v-else-if="featureId === 'header'" :locale="locale" />
    <div v-else-if="status === 'pending'" class="vue-parity-status" role="status" data-testid="vue-feature-pending">
      <h3>{{ text('Vue 동작 포팅 미완료', 'Vue behavior port pending') }}</h3>
      <p>{{ text('이 페이지의 Vue 예제는 아직 구현되지 않았습니다. React 예제를 Vue 동작으로 대체 표시하지 않습니다.', 'This page has no implemented Vue example yet. React examples are not presented as Vue behavior.') }}</p>
    </div>
    <section v-else class="ui-card feature-option-container" data-testid="feature-sample-card" role="region" :data-feature-option="featureId">
      <div class="feature-option-container__body" data-testid="feature-option-container">
        <header class="ui-card__header feature-option-copy" data-testid="feature-sample-card-header">
          <h2 class="ui-card__title" data-testid="feature-option-heading">{{ text('Vue 실행 예제', 'Vue live example') }}</h2>
          <p class="ui-card__description feature-option-description" data-testid="feature-option-description">{{ text('현재 구현된 Vue API를 실행합니다. React 페이지의 전체 예제·옵션 동등성 검증은 아직 완료되지 않았습니다.', 'Runs the implemented Vue API. Full example and option parity with the React page remains incomplete.') }}</p>
        </header>
        <div class="ui-card__content feature-option-sample" data-testid="feature-sample-card-content">
          <div class="feature-option-sample__inner" data-testid="feature-option-sample">
            <div class="table-toolbar">
              <template v-if="virtualized"><strong data-testid="vue-row-count">{{ data.length.toLocaleString('en-US') }}</strong><button type="button" class="ui-button ui-button--outline ui-button--default" @click="data = data.length > 3 ? initial.slice(0, 3) : initial">{{ text('행 수 전환', 'Toggle row count') }}</button></template>
              <template v-if="automatic"><button type="button" class="ui-button ui-button--outline ui-button--default" data-testid="auto-height-content" :aria-pressed="expanded" @click="expanded = !expanded">{{ text('긴 콘텐츠', 'Long content') }}</button><button type="button" class="ui-button ui-button--outline ui-button--default" data-testid="auto-height-width" :aria-pressed="narrow" @click="narrow = !narrow">{{ text('좁은 너비', 'Narrow width') }}</button></template>
            </div>
            <div class="vue-sample-frame" :style="{ height: automatic ? '456px' : '396px', width: automatic ? narrow ? '420px' : '760px' : '100%' }">
              <CominsTable ref="table" data-testid="vue-playground-table" class="example-table" :data="data" :columns="columns" :get-row-id="getRowId"
                :virtualized="virtualized" :body="{ height: automatic ? 420 : 360 }" :row-height="36" :buffer-size="5" :show-header="showHeader" :loading="loading"
                :row-selection-on-click="selectionOnClick" :theme="{ density: 'compact', className: `comins-table-theme--${theme}` }"
                :get-row-height="automatic ? getRowHeight : undefined" :estimated-row-height="56" @change-selection="selected = [...$event.rowIds]" />
            </div>
            <output data-testid="vue-selection">{{ text('선택 ID', 'Selected IDs') }}: {{ JSON.stringify(selected) }}</output>
            <output v-if="output" data-testid="vue-inspection">{{ output }}</output>
          </div>
        </div>
      </div>
    </section>
  </section>
</template>
