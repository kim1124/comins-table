<script setup lang="ts">
import { computed, h, ref, shallowRef } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsCellEventPayload, CominsRowEventPayload, CominsTableColumn, CominsTableProps, CominsTableRef } from '../../src/vue/types';
import type { PlaygroundLocale } from '../src/i18n/types';
import ContextMenu from './ContextMenu.vue';

type Row = { id: string | number; name: string; score: number };
type Mode = 'tree' | 'grouped' | 'disabled';
const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const rows: Row[] = [
  { id: 1, name: 'Parent', score: 10 },
  { id: '1', name: 'Child', score: 20 },
  { id: 'blocked', name: 'Disabled example', score: 30 },
];
const nodes = shallowRef<NonNullable<CominsTableProps<Row>['tree']>['nodes']>([
  { item: rows[0]!, expand: true, children: [{ item: rows[1]! }] },
  { item: rows[2]! },
]);
const mode = ref<Mode>('tree');
const getRowId = (row: Row) => row.id;
const table = ref<CominsTableRef<Row>>();
const selected = ref<Array<string | number>>([]);
const payload = ref('');
const action = ref('');
const menu = ref<{ x: number; y: number; opener: HTMLElement | null }>();
const columns: CominsTableColumn<Row>[] = [
  { field: 'name', label: 'name', cell: { format: ({ value, row }) => row.id === '1'
    ? h('input', { value: String(value), 'aria-label': 'Native context input' })
    : String(value) } },
  { field: 'score', label: 'score', cell: { props: { disabled: ({ row }) => row.id === 'blocked' } } },
];
const rowProps = computed(() => ({ disabled: (row: Row) => mode.value === 'disabled' && row.id === 'blocked' }));
// 완성된 모드별 객체를 전달해 Tree/Group의 배타 관계를 타입에도 보존한다.
const tableProps = computed<CominsTableProps<Row>>(() => {
  const base = { data: rows, columns, getRowId, rowProps: rowProps.value, body: { height: 180 }, theme: { density: 'compact' as const } };
  if (mode.value === 'tree') return { ...base, data: [], tree: { nodes: nodes.value } };
  if (mode.value === 'grouped') return { ...base, rowGrouping: {
    groups: ['all'], getGroupId: (group: unknown) => String(group),
    getGroupLabel: () => text('전체 그룹', 'All rows'), getRowGroupId: () => 'all',
  } };
  return base;
});
const items = computed(() => [{
  label: text('조회', 'View'), onSelect: () => { action.value = text('조회 기능을 선택했습니다.', 'View selected.'); },
}]);
function changeMode(event: Event) {
  const value = (event.target as HTMLSelectElement).value;
  if (value !== 'tree' && value !== 'grouped' && value !== 'disabled') return;
  table.value?.setSelectedRows([]);
  mode.value = value;
  selected.value = [];
  payload.value = '';
  action.value = '';
  menu.value = undefined;
}
function open(event: MouseEvent, value: unknown) {
  event.preventDefault();
  payload.value = JSON.stringify(value, null, 2);
  menu.value = { x: event.clientX, y: event.clientY, opener: event.currentTarget as HTMLElement | null };
}
function contextCell(value: CominsCellEventPayload<Row>) {
  open(value.event, {
    kind: 'cell', rowId: value.row.id, row: value.row.data,
    dataIndex: value.row.dataIndex, index: value.row.index,
    columnId: value.column.id, value: value.value,
  });
}
function contextRow(value: CominsRowEventPayload<Row>) {
  open(value.event, {
    kind: 'row', rowId: value.row.id, row: value.row.data,
    dataIndex: value.row.dataIndex, index: value.row.index,
  });
}
</script>

<template>
  <section data-testid="context-combinations" :aria-label="text('Context Menu 조합', 'Context Menu combinations')">
    <h3>{{ text('Tree / Group / 비활성화 조합', 'Tree / Group / disabled combinations') }}</h3>
    <p>{{ text(
      '숫자 1과 문자열 1은 서로 다른 Row입니다. 입력 요소는 기본 메뉴를 유지하며, 마지막 Row의 score 셀은 비활성화되어 있습니다. 비활성 Row 모드에서는 해당 Row 전체가 비활성화됩니다. 이 영역은 위 CRUD 상태와 독립적입니다.',
      'Number 1 and string 1 identify different Rows. The input keeps its native menu; the last Row has a disabled score cell. Disabled Row mode disables that entire Row. This area is independent of the CRUD state above.') }}</p>
    <div class="table-toolbar">
      <label>{{ text('조합 모드', 'Combination mode') }}
        <select class="ui-select" data-testid="context-combination-mode" :value="mode" @change="changeMode">
          <option value="tree">Tree</option>
          <option value="grouped">Group</option>
          <option value="disabled">{{ text('비활성 Row', 'Disabled Row') }}</option>
        </select>
      </label>
      <button type="button" class="ui-button ui-button--outline ui-button--default" @click="table?.setSelectedRows([0, 1])">{{ text('두 Row 선택', 'Select two Rows') }}</button>
    </div>
    <CominsTable ref="table" class="example-table" data-testid="context-combination-viewport"
      v-bind="tableProps"
      @change-tree-data="nodes = $event" @change-selection="selected = [...$event.rowIds]"
      @context-menu-cell="contextCell" @context-menu-row="contextRow" />
    <output class="state-output" data-testid="context-combination-selection">{{ JSON.stringify(selected) }}</output>
    <pre class="state-output" data-testid="context-combination-payload">{{ payload || text('행 또는 셀에서 메뉴를 여십시오.', 'Open a menu on a Row or Cell.') }}</pre>
    <p v-if="action" role="status" data-testid="context-combination-action">{{ action }}</p>
    <ContextMenu v-if="menu" :label="text('조합 컨텍스트 메뉴', 'Combination context menu')"
      :items="items" :position="menu" :opener="menu.opener" @close="menu = undefined" />
  </section>
</template>
