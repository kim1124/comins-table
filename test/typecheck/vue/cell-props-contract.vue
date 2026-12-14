<script setup lang="ts">
import { CominsTable, type CominsTableColumn } from '../../../src/vue';
type Row = { id: string; name: string; profile: { score: number } };
const data: Row[] = [{ id: 'a', name: 'Alpha', profile: { score: 30 } }];
const columns: CominsTableColumn<Row>[] = [
  { field: 'profile.score', label: 'Score', cell: { props: ({ value, row, column, selection }) => {
    const score: number = value, source: number = row.dataIndex, visible: number = row.index;
    const id: string | number = row.id, field: string = column.field, count: number = selection.selectedRowCount;
    void [score, source, visible, id, field, count];
    return { class: ({ value }) => value.toFixed(0), style: ({ value }) => value > 0 ? { color: 'red' } : undefined,
      disabled: ({ value }) => value < 0, copyable: true, pasteable: ({ row }) => row.data.name.length > 0 };
  } } },
  { field: 'name', label: 'Name', cell: { props: { style: ({ value }) => ({ color: value.toUpperCase() ? 'blue' : 'red' }) } } },
];
const badValue: CominsTableColumn<Row> = { field: 'profile.score', label: 'Bad', cell: { props: ({ value }) => {
  // @ts-expect-error Numeric field values retain their type through props resolvers.
  value.toUpperCase();
  return {};
} } };
const badStyle: CominsTableColumn<Row> = { field: 'name', label: 'Bad', cell: { props: { style: ({ value }) => {
  // @ts-expect-error String field values retain their type through style resolvers.
  value.toFixed(0);
  return {};
} } } };
// @ts-expect-error A resolver cannot return invalid guard types.
const badGuard: CominsTableColumn<Row> = { field: 'name', label: 'Bad', cell: { props: () => ({ disabled: 'yes' }) } };
void [badValue, badStyle, badGuard];
const getRowId = (row: Row) => row.id;
</script>
<template><CominsTable :data="data" :columns="columns" :get-row-id="getRowId" /></template>
