<script setup lang="ts">
import { h, ref } from 'vue';
import {
  CominsTable, type CominsTableColumn, type CominsTableProps, type CominsTableRef,
  type CominsCellEventPayload, type CominsCellRenderPayload,
} from '../../../src/vue';

type Row = { id: string | number; score: number; name: string };
const data: Row[] = [{ id: 1, score: 4, name: 'Alpha' }];
const columns: CominsTableColumn<Row>[] = [
  { field: 'score', label: 'Score', sort: (left, right) => left - right,
    cell: { props: { copyable: ({ value }) => value > 0 }, parseClipboard: ({ text }) => Number(text), format: ({ row, column, selection, value }) =>
      `${row.data.name}:${column.id}:${selection.selectedRowCount}:${value.toFixed(1)}`,
    render: ({ value }) => h('span', value.toFixed(1)) },
    header: { render: ({ sort, column }) => `${column.label}:${sort.direction}` } },
  { field: 'name', label: 'Name', cell: { render: ({ value }) => value.toUpperCase() } },
];
const numericColumn: CominsTableColumn<Row, number> = {
  field: 'score', label: 'Score', cell: { render: ({ value }) => value.toFixed(1) },
};
const props: CominsTableProps<Row> = {
  data, columns, getRowId: row => row.id, virtualized: false,
  multiSort: true, rowSelectionOnClick: true, cellSelection: true, clipboard: true, clipboardPaste: true,
  loadingContent: { render: () => h('span', 'Loading') }, emptyContent: { render: () => 'No rows' },
};
const control: import('../../../src/vue').CominsCellComponent<Row, number> = {
  type: 'button', props: ({ value }) => ({ children: value.toFixed(1) }), onClick: ({ event }) => { const mouse: MouseEvent = event; mouse.preventDefault(); },
};
const inputControl: import('../../../src/vue').CominsCellComponent<Row, number> = { type: 'input', onValueChange: ({ value }) => value.toUpperCase() };
const unsupportedControl: import('../../../src/vue').CominsCellComponent<Row> = {
  type: 'virtual-list', items: [], onClickItem: ({ event, value }) => { const native: MouseEvent | KeyboardEvent = event; void [native, value]; },
};
void [control, inputControl, unsupportedControl];
const handle = ref<CominsTableRef<Row>>();
handle.value?.setSelectedRows([0]);
handle.value?.setSortState({ columnId: 'score', direction: 'asc' });
handle.value?.setColumnLayout({ order: ['name', 'score'], columns: { name: { width: 180, hidden: false } } });
const layoutWidth: number | undefined = handle.value?.getColumnLayout().columns.name?.width;
void layoutWidth;
const groupedProps: CominsTableProps<Row> = { data, columns, getRowId: row => row.id, columnGroups: [{ id: 'pair', label: h('b', 'Pair'), children: ['name', 'score'] }] };
groupedProps.columnGroups![0]!.pinned = 'left';
const typedPin: import('../../../src/vue').CominsColumnPinned = 'right';
void [groupedProps, typedPin];
const selectedValue: unknown = handle.value?.getSelectedCells()[0]?.value;
void selectedValue;
const selectedName: string | undefined = handle.value?.getSelectedRows()[0]?.name;
const nativeClick = (payload: CominsCellEventPayload<Row>) => {
  const event: MouseEvent = payload.event;
  event.preventDefault();
  payload.row.data.name.toUpperCase();
};
const invalidField: CominsTableColumn<Row> = {
  // @ts-expect-error The minimum API only accepts fields belonging to Row.
  field: 'missing', label: 'Missing',
};
const invalidValue: CominsCellRenderPayload<Row, number>['value'] = 1;
// @ts-expect-error Numeric cell values do not have string methods.
invalidValue.toUpperCase();
const unsupported: CominsTableProps<Row> = {
  data, columns, getRowId: row => row.id,
  // @ts-expect-error Pagination is outside the minimum adapter contract.
  unsupportedMode: true,
};
const slotValue = (payload: import('../../../src/vue').CominsCellSlotPayload<Row>) => {
  // @ts-expect-error A shared cell slot cannot assume every column holds a number.
  payload.value.toFixed(1);
  // @ts-expect-error Slots retain the concrete Row shape.
  payload.row.data.missing;
};
handle.value?.copySelection('cells');
// @ts-expect-error The copy target is a finite public union.
handle.value?.copySelection('invalid');
const virtualProps: CominsTableProps<Row> = { data, columns, getRowId: row => row.id, virtualized: true,
  body: { height: 360 }, rowHeight: 36, bufferSize: 5, estimatedRowHeight: 64,
  getRowHeight: ({ row }) => row.data.score > 0 ? 'auto' : 36 };
const badHeight: CominsTableProps<Row> = { data, columns, getRowId: row => row.id,
  // @ts-expect-error Height callbacks retain Row and cannot return arbitrary strings.
  getRowHeight: () => 'large' };
void [virtualProps, badHeight, numericColumn, selectedName, nativeClick, invalidField, unsupported, slotValue];
const headerMenu: import('../../../src/vue').CominsHeaderComponent<Row, number> = {
  type: 'menu', items: [{ label: 'Numeric', value: 1 }],
  onSelect: ({ value, event, column }) => { const primitive: string | number | boolean = value; const native: MouseEvent = event; void [primitive, native, column.id]; },
  onBeforeChange: ({ open, event }) => { const native: Event | undefined = event; void native; return open; },
};
const cellMenu: import('../../../src/vue').CominsCellComponent<Row> = {
  // @ts-expect-error Menu is Header-only.
  type: 'menu', items: [],
};
void [headerMenu, cellMenu];
</script>
<template>
  <CominsTable ref="handle" v-bind="props" @click-cell="nativeClick" @context-menu-cell="nativeClick" @context-menu-row="payload => payload.row.data.name.toUpperCase()">
    <template #cell="{ row, column, value, DefaultContent }">
      {{ row.data.name.toUpperCase() }} {{ typeof value === 'string' ? value.toUpperCase() : String(value) }}
      {{ column.definition.field }} <component :is="DefaultContent" />
    </template>
    <template #header="{ column, sort, DefaultContent }">{{ column.id }} {{ sort.direction }} <component :is="DefaultContent" /></template>
    <template #loading="{ DefaultContent }"><component :is="DefaultContent" /></template>
    <template #empty="{ defaultContent }">{{ defaultContent }}</template>
  </CominsTable>
</template>
