<script setup lang="ts">
import { shallowRef } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsTableColumn } from '../../src/vue/types';
import { createExampleRows, type PersonRow } from '../src/fixtures/people';
import type { PlaygroundLocale } from '../src/i18n/types';
import FeatureSample from './FeatureSample.vue';

const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const rows = shallowRef(createExampleRows(30));
const columns: CominsTableColumn<PersonRow>[] = [
  { field: 'name', label: 'name', minWidth: 100, sort: true },
  { field: 'age', label: 'age', minWidth: 100, sort: true },
  { field: 'role', label: 'role', minWidth: 100 },
];
const getRowId = (row: PersonRow) => row.id;
</script>
<template>
  <div data-testid="vue-playground-table">
    <FeatureSample id="basic" :title="text('기본', 'Basic')"
      :description="text('comins-table 기본 예제입니다.', 'Basic comins-table example.')">
      <CominsTable class="example-table" data-testid="data-table-viewport" :data="rows" :columns="columns"
        :get-row-id="getRowId" :pagination="{ pageIndex: 0, pageSize: 30 }" :theme="{ density: 'compact' }"
        @change-data="rows = $event" />
    </FeatureSample>
  </div>
</template>
