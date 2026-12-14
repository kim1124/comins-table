<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import CominsTable from '../../../src/vue/CominsTable.vue';
import type { CominsTableColumn } from '../../../src/vue/types';
import type { CominsRowId } from '../../../src/model';
import type { CominsTreeNode } from '../../../src/tree';
import {
  createCominsGroupedExportOptions, createCominsTreeExportOptions, exportCominsRowsToCsv,
  exportCominsRowsToJson, type CominsExportColumn,
} from '../../../src/core';
import type { PlaygroundLocale } from '../../src/i18n/types';
import FeatureSample from '../FeatureSample.vue';

type Item = { id: string; name: string; score: number; groupId: string };
const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const guide: Item = { id: 'guide', name: 'Guide', score: 42, groupId: 'docs' };
const logo: Item = { id: 'logo', name: 'Logo', score: 90, groupId: 'media' };
const tree = shallowRef<CominsTreeNode<Item>[]>([{
  item: { id: 'folder', name: 'Documents', score: 0, groupId: 'docs' }, expand: true,
  children: [{ item: guide }, { item: logo }],
}]);
const groupedRows: Item[] = [logo, guide, { id: 'notes', name: 'Notes', score: 75, groupId: 'docs' }];
const groups = [{ id: 'docs', label: 'Documents' }, { id: 'empty', label: 'Empty' }, { id: 'media', label: 'Media' }];
const structure = ref<'tree' | 'group'>('tree');
const format = ref<'csv' | 'json'>('csv');
const expandedGroups = ref<CominsRowId[]>(['docs', 'media']);
const getRowId = (row: Item) => row.id;
const getRowGroupId = (row: Item) => row.groupId;
const columns: CominsTableColumn<Item>[] = [
  { field: 'name', label: 'Name', minWidth: 220 },
  { field: 'score', label: 'Score', width: 100 },
];
const exportColumns: CominsExportColumn<Item>[] = [
  { id: 'name', label: 'Name', value: row => row.name },
  { id: 'score', label: 'Score', value: row => row.score },
];
const grouping = computed(() => ({
  groups, getGroupId: (group: typeof groups[number]) => group.id,
  getGroupLabel: (group: typeof groups[number]) => group.label, getRowGroupId,
  expandedGroupIds: expandedGroups.value,
  onChangeExpandedGroupIds: (ids: CominsRowId[]) => { expandedGroups.value = ids; },
}));
const options = computed(() => structure.value === 'tree'
  ? createCominsTreeExportOptions({ columns: exportColumns, nodes: tree.value, getRowId })
  : createCominsGroupedExportOptions({ columns: exportColumns, rows: groupedRows, groups, getGroupId: group => group.id, getRowGroupId, getRowId }));
const csv = computed(() => exportCominsRowsToCsv(options.value));
const output = computed(() => format.value === 'csv' ? csv.value : exportCominsRowsToJson(options.value));
</script>

<template>
  <FeatureSample id="structured-export" :title="text('Tree·Group 내보내기', 'Tree and Group export')"
    :description="text(
      'Tree는 접힌 자식까지 전체 노드를 내보냅니다. Group은 지정된 그룹 순서를 따르며 빈 그룹·제목·집계 행은 CSV에 추가하지 않습니다. 업무 열 뒤의 __ 관리 열을 확인하십시오.',
      'Tree exports include collapsed descendants. Group exports follow explicit group order without empty-group, heading or aggregate rows. Inspect the __ management columns after the business columns.',
    )">
    <div class="table-toolbar">
      <button v-for="value in (['tree', 'group'] as const)" :key="value" type="button"
        class="ui-button ui-button--outline ui-button--default" :aria-pressed="structure === value"
        @click="structure = value">{{ value === 'tree' ? 'Tree' : 'Group' }}</button>
      <button v-for="value in (['csv', 'json'] as const)" :key="value" type="button"
        class="ui-button ui-button--outline ui-button--default" :aria-pressed="format === value"
        @click="format = value">{{ value.toUpperCase() }}</button>
      <a class="ui-button ui-button--outline ui-button--default" :download="`comins-${structure}.csv`"
        :href="`data:text/csv;charset=utf-8,${encodeURIComponent(csv)}`">{{ text('CSV 다운로드', 'Download CSV') }}</a>
    </div>
    <CominsTable v-if="structure === 'tree'" key="tree" class="example-table" data-testid="structured-tree-viewport"
      :data="[]" :tree="{ nodes: tree }" :columns="columns" :get-row-id="getRowId"
      :theme="{ density: 'compact' }" @change-tree-data="tree = $event" />
    <CominsTable v-else key="group" class="example-table" data-testid="structured-group-viewport"
      :data="groupedRows" :columns="columns" :get-row-id="getRowId" :row-grouping="grouping"
      :theme="{ density: 'compact' }" />
    <p role="status">{{ text(`${options.rows.length}개 행 내보내기 · 접기/펼치기와 무관 · 다운로드는 CSV`,
      `Exporting ${options.rows.length} rows · independent of expansion · downloads are CSV`) }}</p>
    <pre class="state-output" data-testid="structured-export-output">{{ output }}</pre>
  </FeatureSample>
</template>
