import type { DocsCodeSample } from '../src/docs/types';
import type { FeatureId, FeatureOption } from '../src/features/types';
import type { PlaygroundLocale } from '../src/i18n/types';
import { getVueFeatureStatus } from './capabilities';

// 실제 예제 원문을 표시하여 문서 전용 복제 코드가 구현과 어긋나지 않게 한다.
const sources = import.meta.glob<string>(['./*Feature.vue', './ColumnGroups.vue', './ColumnPinning.vue', './SelectionClipboard.vue', './export/ExportFeature.vue'], {
  eager: true, query: '?raw', import: 'default',
});
export const vueFeatureSourceFiles: Record<FeatureId, string> = {
  basic: 'BasicFeature.vue', 'basic-crud': 'BasicCrudFeature.vue', size: 'SizeFeature.vue', theme: 'ThemeFeature.vue',
  loading: 'LoadingStateFeature.vue', header: 'HeaderFeature.vue', 'column-groups': 'ColumnGroups.vue', 'column-pinning': 'ColumnPinning.vue',
  pagination: 'PaginationFeature.vue', body: 'BodyFeature.vue', 'infinite-scroll': 'InfiniteScrollFeature.vue', 'lazy-load': 'LazyLoadFeature.vue',
  'auto-row-height': 'AutoRowHeightFeature.vue', 'viewport-datasource': 'ViewportFeature.vue', cell: 'CellFeature.vue',
  'selection-clipboard': 'SelectionClipboard.vue', 'visual-fill-handle': 'ClipboardEditFeature.vue', component: 'ComponentFeature.vue',
  row: 'RowFeature.vue', 'row-expand': 'RowExpandFeature.vue', 'row-grouping': 'RowGroupingFeature.vue', 'cross-table-drag': 'CrossTableDragFeature.vue',
  'column-filtering': 'ColumnFilteringFeature.vue', 'summary-row': 'SummaryRowFeature.vue', 'tree-grid': 'TreeFeature.vue',
  'context-menu': 'ContextMenuFeature.vue', export: 'export/ExportFeature.vue', 'ref-api': 'RefApiFeature.vue',
};
const methods: Record<string, string> = {
  fillSelection: `fillSelection('down')`, expand: 'expand()', fold: 'fold()', expandGroups: 'expandGroups()', foldGroups: 'foldGroups()', setMoveTargetRow: 'setMoveTargetRow(2, 0)',
  copySelection: `copySelection('auto')`,
  getColumnLayout: 'getColumnLayout()', setColumnLayout: 'setColumnLayout(savedLayout)',
  clearSort: 'clearSort()', getSortModel: 'getSortModel()', getSortState: 'getSortState()',
  setSortModel: `setSortModel([{ columnId: 'name', direction: 'asc' }])`,
  setSortState: `setSortState({ columnId: 'name', direction: 'asc' })`,
  getSelectedCells: 'getSelectedCells()', getSelectedRows: 'getSelectedRows()', getSelection: 'getSelection()',
  setSelectedRow: 'setSelectedRow(0)', setSelectedRows: 'setSelectedRows([0, 2])',
};
const events: Record<string, string> = {
  onContextMenuCell: 'context-menu-cell', onContextMenuRow: 'context-menu-row', onClipboardError: 'clipboard-error',
  onChangeData: 'change-data', onChangeTreeData: 'change-tree-data', onChangeExpandedRowIds: 'change-expanded-row-ids',
  onChangeSelection: 'change-selection', onChangeColumnLayout: 'change-column-layout', onChangeSort: 'change-sort', onChangeSortModel: 'change-sort-model',
  onClickCell: 'click-cell', onClickRow: 'click-row', onDoubleClickCell: 'double-click-cell', onDoubleClickRow: 'double-click-row',
  onKeyDownCell: 'key-down-cell', onKeyDownRow: 'key-down-row', onRowDrag: 'row-drag', onAfterDragRow: 'after-drag-row',
};
const usage: Record<string, string> = {
  columns: ':columns="columns"', data: ':data="rows" (Tree: :data="[]" :tree="{ nodes }")', getRowId: ':get-row-id="getRowId"',
  theme: `:theme="{ density: 'compact' }"`, 'theme.className': `:theme="{ className: 'comins-table-theme--skyblue' }"`,
  'theme.style': `:theme="{ style: { '--comins-table-header-split-border': '#278aa7' } }"`, rowHeight: ':row-height="32"',
  'manual height': '<div style="height: 300px"><CominsTable ... /></div>', 'parent size': '<div style="height: 500px"><CominsTable ... /></div>',
  loading: ':loading="loading"', skeletonRowCount: ':skeleton-row-count="5"',
  emptyComponent: ':empty-content="{ render: renderEmpty }" / #empty', loadingComponent: ':loading-content="{ render: renderLoading }" / #loading',
  multiSort: ':multi-sort="true"', showHeader: ':show-header="showHeader"', showColumnMoveHandle: ':show-column-move-handle="false"',
  'columns.lockPosition / columnGroups.lockPosition': 'columns / columnGroups: { lockPosition: true }',
  columnGroups: ':column-groups="columnGroups"', 'group resize': 'columnGroups + built-in parent resize handle', 'group reorder': 'columnGroups + built-in parent move handle',
  'child visibility': ':columns="visibleColumns"', 'parent visibility': 'table.value?.setColumnLayout({ ...layout, groups })',
  'columns.pinned': `columns: { pinned: 'left' }`, 'columnGroups.pinned': `columnGroups: { pinned: 'right' }`, 'responsive demotion': 'columns / columnGroups pinned + measured container width',
  pagination: ':pagination="{ pageIndex, pageSize: 30 }"', 'pagination controls': '@click="pageIndex = nextPageIndex"',
  virtualized: ':virtualized="true"', infiniteScroll: ':infinite-scroll="true"', infiniteScrollThreshold: ':infinite-scroll-threshold="160"',
  hasMoreRows: ':has-more-rows="hasMoreRows"', loadingMore: ':loading-more="loadingMore"',
  onLoadMore: ':on-load-more="appendRows"', lazyLoad: ':lazy-load="true"', lazyLoadBatchSize: ':lazy-load-batch-size="100"', lazyLoadThreshold: ':lazy-load-threshold="140"',
  onLazyLoad: ':on-lazy-load="loadRows"', getRowHeight: ':get-row-height="getRowHeight"', useCominsViewport: 'useCominsViewport(() => ({ rowCount, queryKey, getRowId, getRows })) → :viewport-datasource="viewport"',
  'cell.renderer': 'columns[].cell.render = ({ row, value }) => h(...)', 'cell.props': 'columns[].cell.props = { class, style, disabled, copyable, pasteable }',
  rowSelectionOnClick: ':row-selection-on-click="false"', clipboard: ':clipboard="true"', clipboardPaste: ':clipboard-paste="true"', cellSelection: ':cell-selection="true"',
  fillHandle: ':fill-handle="true"', 'cell.parseClipboard': 'columns[].cell.parseClipboard = ({ text }) => Number(text)',
  'header.components': 'columns[].header.components', 'cell.components': 'columns[].cell.components', 'header menu': `columns[].header.components = [{ type: 'menu', items }]`,
  'cell virtual-list': `columns[].cell.components = [{ type: 'virtual-list', items }]`, renderer: 'columns[].header.render / columns[].cell.render',
  'components[].onClick': 'columns[].header/cell.components[].onClick = handle', 'components[].onValueChange': 'columns[].header/cell.components[].onValueChange = handle',
  'components[].onCheckedChange': 'checkbox/toggle components[].onCheckedChange = handle (radio: onValueChange)',
  'menu.onBeforeChange': `menu.onBeforeChange = ({ open }) => open`, 'menu.onOpenChange': 'menu.onOpenChange = handle', 'menu.onSelect': 'menu.onSelect = handle',
  'virtual-list.onClickItem': 'virtualList.onClickItem = handle', 'virtual-list.onContextMenuItem': 'virtualList.onContextMenuItem = handle', 'virtual-list UX': 'virtualList: { limit: 5, more, searchable }',
  rowProps: ':row-props="{ class: rowClass, style: rowStyle, disabled, draggable }"', onBeforeRowDrag: ':on-before-row-drag="allowDrag"',
  expandedRowIds: ':expanded-row-ids="expandedRowIds"', getRowDetailHeight: ':row-detail-height="getRowDetailHeight"', renderRowDetail: ':render-row-detail="renderRowDetail"',
  'rowGrouping.groups': ':row-grouping="{ ...grouping, groups }"', 'rowGrouping.getGroupId / getRowGroupId': 'rowGrouping: { getGroupId, getRowGroupId }',
  'rowGrouping.expandedGroupIds': 'rowGrouping: { expandedGroupIds }', 'rowGrouping.onChangeExpandedGroupIds': 'rowGrouping: { onChangeExpandedGroupIds: handle }',
  onChangeGroups: 'rowGrouping: { onChangeGroups: handle }', 'rowGrouping.onChangeGroups': 'rowGrouping: { onChangeGroups: handle }',
  'rowGrouping.getGroupRowProps': 'rowGrouping.getGroupRowProps = ({ group, groupIndex, isEmpty }) => ({ class, style })',
  'rowGrouping.renderGroupContent': 'rowGrouping.renderGroupContent = ({ group, groupIndex, rowCount, aggregateValues }) => h(...)',
  'rowGrouping.aggregations': `rowGrouping: { aggregations: { amount: 'sum' } }`,
  createCominsTableTransferCoordinator: 'createCominsTableTransferCoordinator<Row>({ onTransfer })',
  tableTransfer: ':table-transfer="{ coordinator, scope, tableId }"', resolveConflict: `tableTransfer: { resolveConflict: () => 'overwrite' }`,
  onTransfer: 'createCominsTableTransferCoordinator({ onTransfer: ({ source, target }) => applyBoth(source, target) })',
  rejectionFeedback: 'tableTransfer: { rejectionFeedback: { renderTooltip, duration: 2400 } }',
  onTransferRejected: "coordinator options: onTransferRejected({ sourceTableId, targetTableId, reason: 'rejected' }) (legacy payload; conflict: rejectionFeedback.renderTooltip)",
  'columns.filter': `columns: { filter: { kind: 'text' } }`, 'columnFiltering.model': ':column-filtering="{ model, onChangeModel }"',
  onChangeModel: 'columnFiltering: { onChangeModel: handle }', onChangeOpenColumnId: 'columnFiltering: { onChangeOpenColumnId: handle }', CominsColumnFilterRule: '{ columnId, operator, value, valueTo }',
  'summary.columns': `:summary="{ columns: { amount: 'sum' } }"`, colSpan: 'summary.columns.amount = { aggregate, colSpan: 2 }',
  format: 'summary.columns.amount = { aggregate, format: ({ value }) => h(...) }', 'style / class': 'summary / summary.columns: { class, style }',
  tree: ':data="[]" :tree="{ nodes, defaultExpandAll }"', defaultExpandAll: ':tree="{ nodes, defaultExpandAll: false }"',
  'component / renderer': 'columns[].cell.components / columns[].cell.render (Tree payload: node.item)', summary: ':summary="summary"',
  exportCominsRowsToCsv: "import { exportCominsRowsToCsv } from 'comins-table/core'; exportCominsRowsToCsv({ columns, rows })",
  exportCominsRowsToJson: "import { exportCominsRowsToJson } from 'comins-table/core'; exportCominsRowsToJson({ columns, rows })", 'export options': '{ columnOrder, headerOverrides }',
};
const usageAliases: Record<string, string> = {
  'columnFiltering.onChangeModel': 'onChangeModel',
  'columnFiltering.onChangeOpenColumnId': 'onChangeOpenColumnId',
  openColumnId: 'columnFiltering.openColumnId',
  rowDetailHeight: 'getRowDetailHeight',
};
export function vueApiUsage(option: FeatureOption, locale: PlaygroundLocale) {
  const name = Object.hasOwn(usageAliases, option.name) ? usageAliases[option.name]! : option.name;
  if (name === 'columnFiltering.openColumnId') return locale === 'ko'
    ? 'columnFiltering: { openColumnId } — undefined이면 내부 상태, null이면 명시적으로 닫힘, Column ID이면 부모 제어 상태입니다. onChangeOpenColumnId는 변경을 요청하며 부모가 반영하기 전에는 열린 팝업이 바뀌지 않습니다.'
    : 'columnFiltering: { openColumnId } — undefined uses internal state; null explicitly closes; a Column ID is parent controlled. onChangeOpenColumnId requests a change; the open popup stays unchanged until the parent applies it.';
  if (name === 'lazyLoadMode') return locale === 'ko'
    ? ':lazy-load="true" :on-lazy-load="loadRows" — append-only 요청 구성에 대응하며 별도 lazyLoadMode prop은 없습니다. replace 같은 다른 로딩 모드는 지원하지 않습니다. data는 application 소유이며 initial/refresh 요청에서는 배열을 교체할 수 있습니다.'
    : ':lazy-load="true" :on-lazy-load="loadRows" — corresponds to append-only requests; there is no separate lazyLoadMode prop. Other loading modes such as replace are not supported. The application owns data and may replace its array for initial/refresh requests.';
  if (name === 'getRowDetailHeight') return locale === 'ko'
    ? ':row-detail-height="getRowDetailHeight" — 유한한 양수는 고정 높이입니다. 미지정, 유효하지 않은 값 또는 callback의 auto 반환은 측정 기반 자동 높이를 사용하며 inline 고정 높이를 설정하지 않습니다.'
    : ':row-detail-height="getRowDetailHeight" — a finite positive value sets a fixed height. A missing or invalid value, or an auto callback result, uses measured automatic height without an inline fixed height.';
  if (name === 'estimatedRowDetailHeight') return locale === 'ko'
    ? ':estimated-row-detail-height="72" — automatic Detail의 같은 너비 측정 전 추정값 예시입니다. 유효한 유한한 양수가 우선하며 미지정 또는 유효하지 않은 값은 rowHeight(기본 36px)를 사용합니다. 콘텐츠 높이의 제한은 아닙니다.'
    : ':estimated-row-detail-height="72" — example estimate for automatic Detail before measurement at the same width. A valid finite positive estimate wins; missing or invalid values use rowHeight (default 36px). This does not cap content height.';
  if (Object.hasOwn(usage, name)) return usage[name]!;
  if (option.apiKind === 'method') {
    const names = option.name.split(' / ');
    if (names.every(name => Object.hasOwn(methods, name))) return names.map(name => `table.value?.${methods[name]}`).join(' / ');
  }
  if (option.apiKind === 'event' && Object.hasOwn(events, option.name)) {
    const event = `@${events[option.name]}="handle"`;
    return option.name === 'onChangeData' ? `${event} (Tree: @change-tree-data="handleTree")` : event;
  }
  return locale === 'ko' ? '현재 Vue 공개 API에 대응하지 않는 항목입니다.' : 'This entry has no corresponding public Vue API.';
}
function standalone(locale: PlaygroundLocale) {
  const note = locale === 'ko' ? '미배포 Vue 프리뷰입니다. 신뢰할 수 있는 로컬 preview tgz를 설치한 환경에서 사용합니다. 클라이언트 전용입니다.'
    : 'Unpublished Vue preview. Use a trusted local preview tgz installation. Client-only.';
  return `<!-- ${note} -->
<script setup lang="ts">
import { shallowRef } from 'vue';
import { CominsTable, type CominsTableColumn } from 'comins-table/vue';
import 'comins-table/styles.css';
type Row = { id: string; name: string; role: string };
const rows = shallowRef<Row[]>([
  { id: 'a', name: 'Kim', role: 'Frontend' },
  { id: 'b', name: 'Lee', role: 'Backend' },
]);
const columns: CominsTableColumn<Row>[] = [
  { field: 'name', label: 'name', sort: true },
  { field: 'role', label: 'role' },
];
const getRowId = (row: Row) => row.id;
</script>
<template>
  <div style="height: 300px">
    <CominsTable :data="rows" :columns="columns" :get-row-id="getRowId"
      :theme="{ density: 'compact' }" @change-data="rows = $event" />
  </div>
</template>`;
}
function apiSample(sample: DocsCodeSample): DocsCodeSample {
  if (sample.code.includes('CominsTableRef')) return { ...sample, language: 'ts', code: `import { ref } from 'vue';
import type { CominsTableRef } from 'comins-table/vue';
type Row = { id: string; name: string };
const table = ref<CominsTableRef<Row>>();
// Bind <CominsTable ref="table" ... /> in the client template.
table.value?.setSelectedRows([0, 2]);
table.value?.setSortModel([{ columnId: 'name', direction: 'asc' }]);
const selected = table.value?.getSelectedRows();
const layout = table.value?.getColumnLayout();` };
  return { ...sample, language: 'ts', code: `import { computed, shallowRef } from 'vue';
import type { CominsTableProps } from 'comins-table/vue';
type Row = { id: string; name: string };
const rows = shallowRef<Row[]>([{ id: 'a', name: 'Alpha' }]);
const tableProps = computed<CominsTableProps<Row>>(() => ({
  data: rows.value,
  columns: [{ field: 'name', label: 'Name', sort: true }],
  getRowId: row => row.id,
  rowProps: { draggable: true },
  onBeforeRowDrag: ({ row }) => row.id !== 'locked',
}));
// <CominsTable v-bind="tableProps" @change-data="rows = $event" />
// onBeforeRowDrag is a veto function prop, not an emitted event.` };
}
export function vueCodeSample(sample: DocsCodeSample, featureId: FeatureId | undefined, locale: PlaygroundLocale): DocsCodeSample {
  if (sample.language === 'bash') return { ...sample, code: locale === 'ko'
    ? '# 미배포 Vue 프리뷰: 아래 경로를 직접 신뢰하고 검증한 로컬 tgz로 교체하십시오.\nnpm install /path/to/trusted-local-preview.tgz vue'
    : '# Unpublished Vue preview: replace this placeholder with a trusted, verified local tgz.\nnpm install /path/to/trusted-local-preview.tgz vue' };
  if (!featureId) return apiSample(sample);
  if (getVueFeatureStatus(featureId) === 'pending') return { ...sample, language: 'ts', code: locale === 'ko' ? '// 이 예제의 Vue 동작은 아직 구현되지 않았습니다.' : '// The Vue behavior for this example is not implemented yet.' };
  if (sample.language === 'css') return sample;
  if (featureId === 'basic') return { ...sample, language: 'vue', code: standalone(locale) };
  const file = vueFeatureSourceFiles[featureId], source = sources[`./${file}`];
  if (!source) throw new Error(`Missing Vue Playground source: ${file}`);
  const heading = locale === 'ko' ? 'Vue Playground 전체 소스' : 'Complete Vue Playground source';
  const note = locale === 'ko' ? '저장소 예제 원문입니다. 상대 경로의 fixture, UI 및 helper는 이 저장소에 의존합니다. 여러 샘플 제목에서도 같은 전체 SFC를 표시합니다.'
    : 'Repository example source. Relative fixture, UI and helper imports require this repository. Multiple sample headings display the same complete SFC.';
  return { ...sample, title: `${heading}: ${file} (${sample.title})`, language: 'vue', code: `<!-- ${note} -->\n${source}` };
}
