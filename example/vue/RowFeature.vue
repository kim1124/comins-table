<script setup lang="ts">
import { computed, h, ref, shallowRef } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsTableColumn, CominsRowEventPayload } from '../../src/vue/types';
import type { VueRowProps, VueRowDragPayload, VueAfterRowDragPayload } from '../../src/vue/feature-types';
import { createExampleRows, type PersonRow } from '../src/fixtures/people';
import type { PlaygroundLocale } from '../src/i18n/types';
import FeatureSample from './FeatureSample.vue';

const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const basicRows = shallowRef(createExampleRows(30));
const disabledRows = shallowRef(createExampleRows(30));
const stylingRows = shallowRef(createExampleRows(30));
const eventRows = shallowRef(createExampleRows(30));
const columns: CominsTableColumn<PersonRow>[] = [
  { field: 'name', label: 'name', minWidth: 100, sort: true },
  { field: 'age', label: 'age', minWidth: 100, sort: true },
  { field: 'role', label: 'role', minWidth: 100 },
];
const styledColumns = computed<CominsTableColumn<PersonRow>[]>(() => [
  { field: 'name', label: 'name', minWidth: 100, sort: true, cell: { format: ({ row, value }) => h('span', [String(value),
    row.data.active ? h('em', { class: 'row-custom-badge', 'data-testid': `row-custom-badge-${row.id}` }, text('커스텀', 'Custom')) : null,
  ]) } }, columns[1]!, columns[2]!,
]);
const basicProps: VueRowProps<PersonRow> = { draggable: row => row.id !== 'b' };
const disabledProps: VueRowProps<PersonRow> = { draggable: true, disabled: row => row.id === 'row-3' };
const stylingProps: VueRowProps<PersonRow> = {
  draggable: true, class: row => row.role === 'Owner' ? 'row-owner' : undefined,
  style: row => row.active ? { background: '#2f0f5f' } : undefined,
};
const eventProps: VueRowProps<PersonRow> = { draggable: true };
const pagination = { pageIndex: 0, pageSize: 30 };
const theme = { density: 'compact' as const };
const body = { height: 300 };
const getRowId = (row: PersonRow) => row.id;
type EventKind = 'idle' | 'click' | 'double' | 'context' | 'keydown' | 'beforeDrag' | 'drag' | 'afterDrag';
const eventLog = ref<{ kind: EventKind; detail: string }>({ kind: 'idle', detail: '' });
const eventTitle = computed(() => ({
  idle: text('행 이벤트 대기', 'Waiting for a Row event'), click: text('행 클릭', 'Row click'),
  double: text('행 더블클릭', 'Row double click'), context: text('행 우클릭', 'Row context menu'),
  keydown: text('행 키다운', 'Row keydown'), beforeDrag: text('Row 드래그 시작 전', 'Before Row drag'),
  drag: text('Row 드래그 이동', 'Row drag target changed'), afterDrag: text('Row 드래그 완료', 'Row drag completed'),
})[eventLog.value.kind]);
function report(kind: EventKind, detail: string) { eventLog.value = { kind, detail }; }
function click(payload: CominsRowEventPayload<PersonRow>) { report('click', String(payload.row.id)); }
function double(payload: CominsRowEventPayload<PersonRow>) { report('double', String(payload.row.id)); }
function context(payload: CominsRowEventPayload<PersonRow>) { payload.event.preventDefault(); report('context', String(payload.row.id)); }
function keydown(payload: CominsRowEventPayload<PersonRow, KeyboardEvent>) { report('keydown', `${payload.row.id} / ${payload.event.key}`); }
function beforeDrag(payload: CominsRowEventPayload<PersonRow, PointerEvent | KeyboardEvent>) { report('beforeDrag', String(payload.row.id)); }
function drag(payload: VueRowDragPayload<PersonRow>) {
  report('drag', `${payload.row.id} / ${payload.target.rowId ?? payload.target.groupId ?? payload.target.tableId ?? 'none'} / ${payload.target.valid}`);
}
function afterDrag(payload: VueAfterRowDragPayload<PersonRow>) { report('afterDrag', `${payload.row.id} / ${payload.result} / ${payload.reason}`); }
</script>
<template>
  <div data-testid="vue-playground-table">
    <section data-testid="row-example-basic">
      <FeatureSample id="row-basic" :title="text('기본', 'Basics')" :description="text(
        'Row 선택과 드래그 이동을 확인합니다. Data 2는 draggable:false로 이동만 금지하며 선택과 이벤트는 사용할 수 있습니다.',
        'Select and drag Rows. Data 2 has draggable:false: movement is blocked, while selection and events remain available.')">
        <CominsTable class="example-table" data-testid="data-table-viewport" :data="basicRows" :columns="columns"
          :get-row-id="getRowId" :row-props="basicProps" :pagination="pagination" :body="body" :theme="theme" @change-data="basicRows = $event" />
      </FeatureSample>
    </section>
    <section data-testid="row-example-disabled">
      <FeatureSample id="row-disabled" :title="text('Row 잠금', 'Locked Row')" :description="text(
        'Data 4는 disabled:true로 선택, 드래그, 이벤트, 키보드 focus가 모두 제한됩니다. 기본 예제의 이동만 금지된 Data 2와 다릅니다.',
        'Data 4 has disabled:true: selection, dragging, events, and keyboard focus are blocked. Unlike Data 2 in Basics, this disables interactions, not just movement or styling.')">
        <CominsTable class="example-table" data-testid="row-disabled-viewport" :data="disabledRows" :columns="columns"
          :get-row-id="getRowId" :row-props="disabledProps" :pagination="pagination" :body="body" :theme="theme" @change-data="disabledRows = $event" />
      </FeatureSample>
    </section>
    <section data-testid="row-example-styling">
      <FeatureSample id="row-styling" :title="text('Row 스타일링', 'Row styling')" :description="text(
        'rowProps class와 style로 Row 배경, 강조 배지, 소유자 Row 스타일을 적용합니다.',
        'Use rowProps class and style for Row backgrounds, emphasis badges, and Owner Row styling.')">
        <CominsTable class="example-table row-style-example-table" data-testid="row-styling-viewport" :data="stylingRows" :columns="styledColumns"
          :get-row-id="getRowId" :row-props="stylingProps" :pagination="pagination" :body="body" :theme="theme" @change-data="stylingRows = $event" />
      </FeatureSample>
    </section>
    <section data-testid="row-example-events">
      <FeatureSample id="row-events" :title="text('이벤트 처리', 'Event handling')" :description="text(
        'Row click, double click, context menu, keydown과 Row Drag 생명주기 callback payload를 inline Alert로 확인합니다.',
        'Inspect Row click, double-click, context-menu, keydown, and Row Drag lifecycle callback payloads in an inline Alert.')">
        <div class="ui-alert" role="alert" data-testid="row-event-alert">
          <h3 class="ui-alert__title">{{ eventTitle }}</h3>
          <p>{{ eventLog.detail || text('행을 클릭, 드래그, 더블클릭, 우클릭하거나 키보드로 조작하면 마지막 이벤트가 표시됩니다.',
            'Click, drag, double-click, right-click, or use the keyboard on a Row to show the latest event.') }}</p>
        </div>
        <CominsTable class="example-table" data-testid="row-events-viewport" :data="eventRows" :columns="columns"
          :get-row-id="getRowId" :row-props="eventProps" :pagination="pagination" :body="body" :theme="theme"
          :on-before-row-drag="beforeDrag" @change-data="eventRows = $event" @click-row="click" @double-click-row="double"
          @context-menu-row="context" @key-down-row="keydown" @row-drag="drag" @after-drag-row="afterDrag" />
      </FeatureSample>
    </section>
  </div>
</template>
