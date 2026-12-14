<script setup lang="ts">
import { CominsTable, type CominsTableColumn } from '../../../src/vue';
type Row = { id: string; name: string };
const data: Row[] = [{ id: 'a', name: 'Alpha' }];
const columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name' }];
const getRowId = (row: Row) => row.id;
const onClick = (event: MouseEvent) => { event.preventDefault(); };
const onFocus = (event: FocusEvent) => { event.preventDefault(); };
</script>
<template>
  <CominsTable :data="data" :columns="columns" :get-row-id="getRowId" id="native-id" />
  <CominsTable :data="data" :columns="columns" :get-row-id="getRowId" title="Native title" />
  <CominsTable :data="data" :columns="columns" :get-row-id="getRowId" :hidden="false" />
  <CominsTable :data="data" :columns="columns" :get-row-id="getRowId" role="region" />
  <CominsTable :data="data" :columns="columns" :get-row-id="getRowId" :tabindex="0" />
  <CominsTable :data="data" :columns="columns" :get-row-id="getRowId" @click="onClick" />
  <CominsTable :data="data" :columns="columns" :get-row-id="getRowId" @focus="onFocus" />
  <!-- @vue-expect-error Misspelled feature props remain rejected, unlike native attributes. -->
  <CominsTable :data="data" :columns="columns" :get-row-id="getRowId" :row-seletion-on-click="true" />
</template>
