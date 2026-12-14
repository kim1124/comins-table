<script setup lang="ts">
import { CominsTable, type CominsTableColumn } from '../../../src/vue';
type Row = { id: string; role: string; score: number };
const data: Row[] = [{ id: 'a', role: 'Owner', score: 42 }];
const columns: CominsTableColumn<Row>[] = [
  { field: 'role', label: 'Role', cell: { props: { class: ({ value, row, column }) => {
    const label: string = value.toUpperCase();
    const score: number = row.data.score;
    const visible: number = row.index;
    const source: number = row.dataIndex;
    return `${label}-${score}-${visible}-${source}-${column.id}`;
  } } } },
  { field: 'score', label: 'Score', cell: { props: { class: ({ value }) => value > 0 ? 'positive' : undefined } } },
];
const wrongField: CominsTableColumn<Row> = {
  field: 'score', label: 'Score', cell: { props: { class: ({ value, row }) => {
    // @ts-expect-error The score field remains numeric inside a class resolver.
    value.toUpperCase();
    // @ts-expect-error The row payload retains only the caller's actual fields.
    row.data.missing;
    return undefined;
  } } },
};
const getRowId = (row: Row) => row.id;
void wrongField;
</script>
<template>
  <CominsTable :data="data" :columns="columns" :get-row-id="getRowId" />
</template>
