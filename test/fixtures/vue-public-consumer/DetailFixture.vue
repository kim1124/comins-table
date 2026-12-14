<script setup lang="ts">
import { h } from 'vue';
import { CominsTable, type CominsTableColumn, type CominsTableProps } from 'comins-table/vue';
type Row = { id: string; name: string };
const data: Row[] = [{ id: 'a', name: 'Alpha' }], columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name' }];
const props = { data, columns, getRowId: (row: Row) => row.id, estimatedRowDetailHeight: 180,
  expandedRowIds: ['a'], rowDetailHeight: ({ row }) => row.data.name.length ? 'auto' : 240,
  renderRowDetail: ({ row }) => h('strong', `${row.id}:${row.dataIndex}:${row.index}:${row.data.name}`),
} satisfies CominsTableProps<Row>;
</script>
<template><CominsTable v-bind="props" @change-expanded-row-ids="ids => ids.map(id => String(id))" /></template>
