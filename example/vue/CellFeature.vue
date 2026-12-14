<script setup lang="ts">
import { computed, h, ref, shallowRef } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsCellEventPayload, CominsTableColumn } from '../../src/vue/types';
import { createExampleRows, type PersonRow } from '../src/fixtures/people';
import type { PlaygroundLocale } from '../src/i18n/types';
import FeatureSample from './FeatureSample.vue';

const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const rows = shallowRef(createExampleRows(30));
type EventKind = 'idle' | 'blocked' | 'click' | 'context' | 'double' | 'keydown';
const eventLog = ref<{ kind: EventKind; detail: string }>({ kind: 'idle', detail: '' });
const title = computed(() => ({
  idle: text('셀 이벤트 대기', 'Waiting for a cell event'), blocked: text('차단된 셀', 'Blocked cell'),
  click: text('셀 클릭', 'Cell click'), context: text('셀 우클릭', 'Cell context menu'),
  double: text('셀 더블클릭', 'Cell double click'), keydown: text('셀 키다운', 'Cell keydown'),
})[eventLog.value.kind]);
const columns: CominsTableColumn<PersonRow>[] = [
  { field: 'name', id: 'name', label: 'name', minWidth: 100, width: 100,
    cell: { tooltip: ({ value }) => `name:${String(value)}` } },
  { field: 'age', id: 'age', label: 'age', minWidth: 100, width: 100,
    cell: { format: ({ value }) => String(value) } },
  { field: 'role', id: 'style', label: 'role', minWidth: 100, width: 100,
    cell: { format: ({ value }) => h('strong', String(value)), props: {
      class: ({ value }) => value === 'Owner' ? 'cell-role-owner' : 'cell-role-muted', style: { textAlign: 'left' },
    } } },
  { field: 'name', id: 'renderer', label: 'name', minWidth: 100, width: 100,
    cell: { render: ({ row }) => h('span', { 'data-testid': `cell-renderer-${String(row.id)}` }, [
      h('button', { type: 'button', class: 'ui-button ui-button--secondary ui-button--default' }, `renderer:${row.data.name}`),
    ]) } },
  { field: 'locked', id: 'locked', label: 'locked', minWidth: 100, width: 160,
    cell: { props: { copyable: false, pasteable: false } } },
  { field: 'active', id: 'event', label: 'active', minWidth: 100, width: 100,
    cell: { format: ({ value }) => String(value) } },
];
const getRowId = (row: PersonRow) => row.id;
function click({ column, row }: CominsCellEventPayload<PersonRow>) {
  eventLog.value = { kind: column.id === 'locked' && row.id === 'b' ? 'blocked' : 'click', detail: `${row.id} / ${column.id}` };
}
function context({ column, row, event }: CominsCellEventPayload<PersonRow>) {
  event.preventDefault();
  eventLog.value = { kind: 'context', detail: `${row.id} / ${column.id}` };
}
function double({ column, row }: CominsCellEventPayload<PersonRow>) {
  eventLog.value = { kind: 'double', detail: `${row.id} / ${column.id}` };
}
function keydown({ column, row, event }: CominsCellEventPayload<PersonRow, KeyboardEvent>) {
  eventLog.value = { kind: 'keydown', detail: `${row.id} / ${column.id} / ${event.key}` };
}
</script>
<template>
  <div data-testid="vue-playground-table">
    <FeatureSample id="cell" :title="text('Td Cell 예제', 'Td Cell example')"
      :description="text('Td Cell 포맷, 스타일, cell.render, click-cell, context-menu-cell, 복사/붙여넣기 차단 guard를 확인합니다.',
        'Inspect Td Cell formatting, styling, cell.render, click/context-menu events, and copy/paste guards.')">
      <div class="ui-alert" role="alert" data-testid="cell-event-alert">
        <h3 class="ui-alert__title">{{ title }}</h3>
        <p>{{ eventLog.detail || text('셀을 클릭, 더블클릭, 우클릭하거나 키보드로 조작하면 마지막 이벤트가 표시됩니다.',
          'Click, double-click, right-click, or use the keyboard on a cell to show the latest event.') }}</p>
      </div>
      <CominsTable class="example-table cell-style-example-table" data-testid="data-table-viewport"
        :data="rows" :columns="columns" :get-row-id="getRowId" :pagination="{ pageIndex: 0, pageSize: 30 }"
        :theme="{ density: 'compact' }" @change-data="rows = $event" @click-cell="click"
        @context-menu-cell="context" @double-click-cell="double" @key-down-cell="keydown" />
    </FeatureSample>
  </div>
</template>
