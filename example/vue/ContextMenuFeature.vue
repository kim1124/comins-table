<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsCellEventPayload, CominsRowEventPayload, CominsTableColumn, CominsTableRef } from '../../src/vue/types';
import { createExampleRows, type PersonRow } from '../src/fixtures/people';
import type { PlaygroundLocale } from '../src/i18n/types';
import FeatureSample from './FeatureSample.vue';
import ContextMenu from './ContextMenu.vue';
import ContextMenuCases from './ContextMenuCases.vue';
const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const rows = shallowRef(createExampleRows(30));
const table = ref<CominsTableRef<PersonRow>>();
const selection = ref<Array<string | number>>([]);
const menu = ref<{ x: number; y: number; opener: HTMLElement | null; data: unknown }>();
const action = ref('');
let nextId = 1;
const getRowId = (row: PersonRow) => row.id;
const columns: CominsTableColumn<PersonRow>[] = [
  { field: 'name', label: 'name', minWidth: 100, sort: true },
  { field: 'age', label: 'age', minWidth: 100, sort: true },
  { field: 'role', label: 'role', minWidth: 100 },
  { field: 'locked', label: 'locked', minWidth: 100, cell: { props: { copyable: false, pasteable: false } } },
];
const actions = computed(() => [
  { id: 'read', label: text('조회', 'View') }, { id: 'create', label: text('추가', 'Create') },
  { id: 'update', label: text('수정', 'Update') }, { id: 'delete', label: text('삭제', 'Delete') },
].map(item => ({ label: item.label, disabled: item.id === 'update' ? selection.value.length !== 1 : item.id === 'delete' ? selection.value.length === 0 : false,
  onSelect: () => {
    action.value = item.label;
    if (item.id === 'create') {
      const index = nextId++;
      rows.value = [{ id: `context-new-${index}`, name: `New row ${index}`, age: 0, role: 'Viewer', active: false, locked: 'Protected' }, ...rows.value];
    } else if (item.id === 'delete') {
      const ids = new Set(selection.value);
      rows.value = rows.value.filter(row => !ids.has(row.id)); table.value?.setSelectedRows([]);
    }
  },
})));
function open(event: MouseEvent, data: unknown) {
  event.preventDefault();
  menu.value = { x: event.clientX, y: event.clientY, opener: event.currentTarget as HTMLElement | null, data };
}
function cell(payload: CominsCellEventPayload<PersonRow>) { open(payload.event, { columnId: payload.column.id, kind: 'cell', row: payload.row.data, value: payload.value }); }
function row(payload: CominsRowEventPayload<PersonRow>) { open(payload.event, { kind: 'row', row: payload.row.data }); }
function openButton(event: MouseEvent) {
  const target = event.currentTarget as HTMLElement;
  const bounds = target.getBoundingClientRect();
  menu.value = { x: bounds.left, y: bounds.bottom + 6, opener: target, data: null };
}
</script>
<template>
  <div data-testid="vue-playground-table">
    <FeatureSample id="context-menu" :title="text('Context Menu 예제', 'Context Menu example')"
      :description="text('선택된 Row를 우클릭하면 다중 선택을 유지합니다. 추가는 새 Row를 맨 위에 넣고, 삭제는 선택한 모든 Row를 제거합니다. 조회·수정은 payload와 메뉴 이벤트를 확인하는 예제입니다.', 'Right-click a selected Row to preserve multi-selection. Create inserts a Row at the top; Delete removes all selected Rows. View and Update demonstrate payloads and menu events.')">
      <div class="table-toolbar">
        <button type="button" class="ui-button ui-button--outline ui-button--default" @click="openButton">{{ text('메뉴 열기', 'Open menu') }}</button>
        <button type="button" class="ui-button ui-button--outline ui-button--default" @click="table?.setSelectedRows([]); menu = undefined">{{ text('선택 해제', 'Clear selection') }}</button>
      </div>
      <p data-testid="context-row-count">{{ rows.length }} {{ text('개 Row', 'Rows') }}</p>
      <div v-if="action" role="alert" class="ui-alert" data-testid="context-menu-alert"><h3 class="ui-alert__title">{{ text('메뉴 선택', 'Menu selection') }}</h3><p class="ui-alert__description">{{ text(`${action} 기능을 선택했습니다.`, `${action} selected.`) }}</p></div>
      <div class="context-workspace">
        <div class="context-detail-pane" data-testid="context-detail-pane"><pre class="state-output" data-testid="context-data-preview">{{ menu?.data ? JSON.stringify(menu.data, null, 2) : text('우클릭한 행 또는 셀 데이터가 여기에 표시됩니다.', 'Right-clicked row or cell data appears here.') }}</pre></div>
        <div class="context-table-pane">
          <CominsTable ref="table" :data="rows" :columns="columns" :get-row-id="getRowId" class="example-table" data-testid="data-table-viewport"
            :theme="{ density: 'compact' }" @change-data="rows = $event" @change-selection="selection = $event.rowIds" @context-menu-cell="cell" @context-menu-row="row" />
        </div>
      </div>
      <ContextMenuCases :locale="locale" />
    </FeatureSample>
    <ContextMenu v-if="menu" :label="text('데이터 테이블 컨텍스트 메뉴', 'Data table context menu')" :items="actions" :position="menu" :opener="menu.opener" @close="menu = undefined" />
  </div>
</template>
