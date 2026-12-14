<script setup lang="ts">
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsTableColumn } from '../../src/vue/types';
import { createExampleRows, type PersonRow } from '../src/fixtures/people';
import type { PlaygroundLocale } from '../src/i18n/types';
import FeatureSample from './FeatureSample.vue';

const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const columns: CominsTableColumn<PersonRow>[] = [
  { field: 'name', label: 'name', minWidth: 100, sort: true },
  { field: 'age', label: 'age', minWidth: 100, sort: true },
  { field: 'role', label: 'role', minWidth: 100 },
];
const rows = createExampleRows(100);
const getRowId = (row: PersonRow) => row.id;
const pagination = { pageIndex: 0, pageSize: 100 };
</script>
<template>
  <div class="feature-panel--size" data-testid="vue-playground-table">
    <FeatureSample id="size-fixed" class="feature-option-container--size" :title="text('테이블 크기', 'Table sizing')" :description="text(
      '300px 고정 높이와 부모 컨테이너 500px 높이를 테이블이 그대로 채우는지 확인합니다.',
      'Verify that the table fills a fixed 300px height and a 500px parent container.')">
      <div class="size-example-grid size-example-grid--fixed">
        <section class="size-example">
          <h2>{{ text('300px 고정', 'Fixed 300px') }}</h2>
          <p>{{ text('사용자가 지정한 높이 300px을 테이블이 그대로 채우는지 확인합니다.', 'Verify that the table fills the user-defined 300px height.') }}</p>
          <div class="size-case size-case--manual" data-testid="size-case-manual">
            <CominsTable class="size-table" data-testid="data-table-size-manual" :data="rows" :columns="columns"
              :get-row-id="getRowId" :pagination="pagination" :theme="{ density: 'compact' }" />
          </div>
        </section>
        <section class="size-example">
          <h2>{{ text('상위 컨테이너 500px', '500px parent container') }}</h2>
          <p>{{ text('상위 컨테이너 높이 500px을 테이블이 100%로 사용하는지 확인합니다.', 'Verify that the table uses 100% of the 500px parent height.') }}</p>
          <div class="size-case size-case--parent" data-testid="size-case-parent">
            <CominsTable class="size-table" data-testid="data-table-size-parent" :data="rows" :columns="columns"
              :get-row-id="getRowId" :pagination="pagination" :theme="{ density: 'compact' }" />
          </div>
        </section>
      </div>
    </FeatureSample>
  </div>
</template>
