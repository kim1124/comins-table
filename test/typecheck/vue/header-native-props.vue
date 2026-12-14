<script setup lang="ts">
import { CominsTable, type CominsTableColumn } from '../../../src/vue';
type Row = { id: string; name: string };
const data: Row[] = [{ id: 'a', name: 'Alpha' }];
const columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name', sort: true, header: { props: {
  class: 'native-header', style: { color: 'red' }, 'aria-label': 'Name', 'data-custom': 'header',
  onClick: event => { const native: MouseEvent = event; void native.clientX; },
  onKeydown: event => { const native: KeyboardEvent = event; void native.key; },
  onPointerdown: event => { const native: PointerEvent = event; void native.pointerId; },
} } }];
// @ts-expect-error Header props cannot overwrite DOM children.
const badHtml: CominsTableColumn<Row> = { field: 'name', label: 'Bad', header: { props: { innerHTML: 'unsafe' } } };
// @ts-expect-error Header props cannot overwrite DOM text.
const badText: CominsTableColumn<Row> = { field: 'name', label: 'Bad', header: { props: { textContent: 'unsafe' } } };
// @ts-expect-error Native listeners remain functions.
const badListener: CominsTableColumn<Row> = { field: 'name', label: 'Bad', header: { props: { onClick: 'unsafe' } } };
// @ts-expect-error Header style is a native style value, not a payload resolver.
const badStyle: CominsTableColumn<Row> = { field: 'name', label: 'Bad', header: { props: { style: () => ({ color: 'red' }) } } };
void [badHtml, badText, badListener, badStyle];
const getRowId = (row: Row) => row.id;
</script>
<template><CominsTable :data="data" :columns="columns" :get-row-id="getRowId" /></template>
