<script setup lang="ts">
import { computed, ref } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsTableColumn } from '../../src/vue/types';
import { createExampleRows, type PersonRow } from '../src/fixtures/people';
import type { PlaygroundLocale } from '../src/i18n/types';
import FeatureSample from './FeatureSample.vue';
const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const rows = createExampleRows(100), pageSize = 30;
const pageIndex = ref(0), pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
const safePageIndex = computed(() => Math.min(pageIndex.value, pageCount - 1));
const columns: CominsTableColumn<PersonRow>[] = [
  { field: 'name', label: 'name', minWidth: 100, sort: true },
  { field: 'age', label: 'age', minWidth: 100, sort: true },
  { field: 'role', label: 'role', minWidth: 100 },
];
const getRowId = (row: PersonRow) => row.id;
const actions = computed(() => [
  { id: 'first', label: text('첫 페이지', 'First page'), path: 'M6 4v16M18 6l-6 6 6 6', index: 0, disabled: safePageIndex.value === 0 },
  { id: 'previous', label: text('이전 페이지', 'Previous page'), path: 'm15 6-6 6 6 6', index: Math.max(0, safePageIndex.value - 1), disabled: safePageIndex.value === 0 },
  { id: 'next', label: text('다음 페이지', 'Next page'), path: 'm9 6 6 6-6 6', index: Math.min(pageCount - 1, safePageIndex.value + 1), disabled: safePageIndex.value >= pageCount - 1 },
  { id: 'last', label: text('마지막 페이지', 'Last page'), path: 'M18 4v16M6 6l6 6-6 6', index: pageCount - 1, disabled: safePageIndex.value >= pageCount - 1 },
]);
</script>
<template>
  <div data-testid="vue-playground-table">
    <FeatureSample id="pagination" :title="text('페이지네이션', 'Pagination')" :description="text('pagination prop으로 현재 pageIndex와 pageSize를 전달하고, 외부 버튼에서 페이지 이동 상태를 제어합니다.', 'Pass pageIndex and pageSize through pagination and control page movement with external buttons.')">
      <div class="table-toolbar">
        <nav class="ui-pagination" :aria-label="text('Table 페이지 이동', 'Table pagination')" data-testid="pagination-control">
          <ul class="ui-pagination__content">
            <template v-for="(action, index) in actions" :key="action.id">
              <li v-if="index === 2" class="ui-pagination__item"><span class="ui-pagination__status">{{ safePageIndex + 1 }} / {{ pageCount }}</span></li>
              <li class="ui-pagination__item"><button type="button" class="ui-button ui-button--outline ui-button--icon ui-pagination__button" :aria-label="action.label" :title="action.label" :disabled="action.disabled" @click="pageIndex = action.index">
                <svg class="ui-pagination__icon" :data-example-icon="`pagination-${action.id}`" aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path :d="action.path" /></svg>
              </button></li>
            </template>
          </ul>
        </nav>
        <span class="table-toolbar__state" data-testid="pagination-state">{{ text('페이지', 'Page') }} {{ safePageIndex + 1 }} / {{ text('크기', 'Size') }} {{ pageSize }}</span>
      </div>
      <CominsTable class="example-table" data-testid="pagination-viewport" :data="rows" :columns="columns" :get-row-id="getRowId" :pagination="{ pageIndex: safePageIndex, pageSize }" :theme="{ density: 'compact' }" />
    </FeatureSample>
  </div>
</template>
