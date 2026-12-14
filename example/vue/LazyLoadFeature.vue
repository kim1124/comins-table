<script setup lang="ts">
import { onBeforeUnmount, ref, shallowRef } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsTableColumn, CominsTableProps } from '../../src/vue/types';
import { createExampleRows, type PersonRow } from '../src/fixtures/people';
import type { PlaygroundLocale } from '../src/i18n/types';
import FeatureSample from './FeatureSample.vue';
import { waitForExample, wasAborted } from './async-data';
const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const samples = createExampleRows(1000), rows = shallowRef<PersonRow[]>([]), loading = ref(false), loadingMore = ref(false), error = ref('');
const columns: CominsTableColumn<PersonRow>[] = [{ field: 'name', label: 'name', width: 180, minWidth: 100 }, { field: 'age', label: 'age', width: 120, minWidth: 100 }, { field: 'role', label: 'role', width: 140, minWidth: 100 }, { field: 'locked', label: 'locked', width: 240, minWidth: 160 }];
const getRowId = (row: PersonRow) => row.id;
type Request = Parameters<NonNullable<CominsTableProps<PersonRow>['onLazyLoad']>>[0];
let active: AbortController | undefined, version = 0;
async function load(request: Request) {
  active?.abort(); const current = ++version, controller = new AbortController(); active = controller;
  const abort = () => controller.abort(); if (request.signal.aborted) abort(); else request.signal.addEventListener('abort', abort, { once: true });
  if (request.reason === 'scroll') loadingMore.value = true; else loading.value = true; error.value = '';
  try {
    await waitForExample(250, controller.signal);
    if (controller.signal.aborted || current !== version) return;
    const batch = samples.slice(request.offset, request.offset + request.limit).map(row => ({ ...row }));
    rows.value = request.reason === 'scroll' ? [...rows.value, ...batch] : batch;
  } catch (cause) { if (current === version && !wasAborted(cause)) error.value = String(cause); }
  finally { request.signal.removeEventListener('abort', abort); if (current === version) { active = undefined; loading.value = false; loadingMore.value = false; } }
}
function refresh() { rows.value = []; void load({ offset: 0, limit: 100, reason: 'refresh', signal: new AbortController().signal }); }
onBeforeUnmount(() => { version++; active?.abort(); });
</script>
<template>
  <div data-testid="vue-lazy-showcase"><FeatureSample id="lazy-load" :title="text('지연 로딩', 'Lazy Load')" :description="text('1,000건을 100건씩 지연·취소 가능한 요청으로 읽으며 data와 loading은 application이 관리합니다.', 'Load 1,000 sample rows in batches of 100 with asynchronous delay and cancellation; the application owns data and loading state.')">
    <div class="table-toolbar"><button type="button" class="ui-button" :aria-label="text('새로고침', 'Refresh')" @click="refresh">{{ text('새로고침', 'Refresh') }}</button><span data-testid="lazy-load-state">{{ text('불러옴', 'Loaded') }} {{ rows.length }} / 1000</span></div>
    <p v-if="error" role="alert">{{ error }}</p>
    <CominsTable class="example-table" :data="rows" :columns="columns" :get-row-id="getRowId" :has-more-rows="rows.length < 1000" lazy-load :lazy-load-batch-size="100" :lazy-load-threshold="140" :loading="loading" :loading-more="loadingMore" :on-lazy-load="load" :pagination="{ pageIndex: 0, pageSize: 300 }" persist-header-when-empty :skeleton-row-count="5" :theme="{ density: 'compact' }" virtualized data-testid="lazy-load-viewport" :loading-content="{ render: () => text('예제 데이터를 다시 불러오는 중입니다.', 'Reloading sample data.') }" :empty-content="{ render: () => text('표시할 데이터가 없습니다.', 'No data to display.') }" />
  </FeatureSample></div>
</template>
