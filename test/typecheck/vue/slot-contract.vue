<script setup lang="ts">
import { CominsTable, type CominsTableColumn } from '../../../src/vue';
type Row = { id: string; name: string };
const data: Row[] = [{ id: 'a', name: 'Alpha' }];
const columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name' }];
const getRowId = (row: Row) => row.id;
</script>
<template>
  <CominsTable :data="data" :columns="columns" :get-row-id="getRowId">
    <!-- @vue-expect-error Detail slots remain unsupported; Tree adds only its three explicit named slots. -->
    <template #row-detail>Unsupported detail</template>
  </CominsTable>
  <!-- @vue-expect-error Unknown mode props remain unsupported. -->
  <CominsTable :data="data" :columns="columns" :get-row-id="getRowId" :unsupported-mode="true" />
  <!-- @vue-expect-error Allowing data-* must not allow misspelled Table props. -->
  <CominsTable :data="data" :columns="columns" :get-row-id="getRowId" :row-seletion-on-click="true" />
  <CominsTable :data="data" :columns="columns" :get-row-id="getRowId">
    <template #cell="{ row }">
      <span>
        <!-- @vue-expect-error Scoped slots retain the caller's Row type. -->
        {{ row.data.missing }}
      </span>
    </template>
  </CominsTable>
</template>
