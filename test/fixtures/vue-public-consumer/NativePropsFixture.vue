<script setup lang="ts">
import { CominsTable, type CominsTableColumn } from 'comins-table/vue';
type Row = { id: string; name: string; profile: { score: number } };
const data: Row[] = [{ id: 'a', name: 'Alpha', profile: { score: 3 } }];
const columns: CominsTableColumn<Row>[] = [
  { field: 'profile.score', label: 'Score', sort: true, header: { props: {
    class: 'native-header', style: { color: 'red' }, 'aria-label': 'Native score', 'data-custom': 'score',
    onClick: event => { const native: MouseEvent = event; void native.clientX; },
    onKeydown: event => { const native: KeyboardEvent = event; void native.key; },
    onPointerdown: event => { const native: PointerEvent = event; void native.pointerId; },
  } }, cell: { props: ({ value, row, column }) => {
    const score: number = value, source: number = row.dataIndex, visible: number = row.index;
    void [score, source, visible, column.index];
    return { class: ({ value }) => value.toFixed(1), style: ({ value }) => value > 0 ? { color: 'blue' } : undefined,
      disabled: ({ row }) => row.disabled === true, copyable: true, pasteable: ({ value }) => value >= 0 };
  } } },
  { field: 'name', label: 'Name', cell: { props: { style: ({ value }) => value.length ? { color: 'red' } : undefined } } },
];
const getRowId = (row: Row) => row.id;
</script>
<template><CominsTable :data="data" :columns="columns" :get-row-id="getRowId" /></template>
