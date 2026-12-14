<script setup lang="ts">
import { computed, ref } from 'vue';
import { CominsTable, type CominsTableColumn } from 'comins-table/vue';
type Row = { id: number; content: string };
const enabled = ref(false);
const auto = ref(false);
const data = computed(() => enabled.value ? Array.from({ length: auto.value ? 100 : 100_000 }, (_, id) => ({ id, content: `Row ${id} ` + 'Wrapped content. '.repeat(id % 6 + 1) })) : []);
const columns: CominsTableColumn<Row>[] = [{ field: 'id', label: 'ID', width: 100 }, { field: 'content', label: 'Content', width: 240 }];
const getRowId = (row: Row) => row.id;
const getRowHeight = () => 'auto' as const;
</script>
<template>
  <button data-testid="enable-virtual" @click="enabled = !enabled">Toggle virtual table</button>
  <button data-testid="auto-virtual" @click="auto = !auto">Toggle auto height</button>
  <CominsTable v-if="enabled" data-testid="packed-virtual" style="width: 340px; max-width: 100%" :data="data" :columns="columns" :get-row-id="getRowId" :column-groups="[{ id: 'virtual-pair', label: 'Virtual group', children: ['id'], pinned: 'left' }]"
    :virtualized="true" :body="{ height: 360 }" :row-height="36" :buffer-size="5"
    :get-row-height="auto ? getRowHeight : undefined" :estimated-row-height="60" />
</template>
