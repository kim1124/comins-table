<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsTableColumn } from '../../src/vue/types';
import type { PersonRow } from '../src/fixtures/people';
import type { PlaygroundLocale } from '../src/i18n/types';
import FeatureSample from './FeatureSample.vue';
import { loadRemotePeople, wasAborted } from './async-data';
const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const rows = shallowRef<PersonRow[]>([]), total = ref(0), loading = ref(true), loadingMore = ref(false), refreshKey = ref(0), error = ref('');
const columns: CominsTableColumn<PersonRow>[] = [{ field: 'name', label: 'name', minWidth: 100, width: 180 }, { field: 'age', label: 'age', minWidth: 100, width: 120 }, { field: 'role', label: 'role', minWidth: 100, width: 140, cell: { format: ({ value }) => String(value) } }, { field: 'locked', label: 'locked', minWidth: 160, width: 240 }];
const getRowId = (row: PersonRow) => row.id;
let active: AbortController | undefined, version = 0, pending = false;
async function load(initial: boolean) {
  const offset = initial ? 0 : rows.value.length;
  if (!initial && (pending || offset === 0 || total.value > 0 && offset >= total.value)) return;
  if (initial) { active?.abort(); rows.value = []; total.value = 0; loading.value = true; loadingMore.value = false; refreshKey.value++; }
  else loadingMore.value = true;
  const current = ++version, controller = new AbortController(); active = controller; pending = true; error.value = '';
  try {
    const result = await loadRemotePeople(offset, 40, controller.signal);
    if (controller.signal.aborted || current !== version) return;
    if (initial) rows.value = result.rows;
    else if (rows.value.length === offset) { const ids = new Set(rows.value.map(row => row.id)); rows.value = [...rows.value, ...result.rows.filter(row => !ids.has(row.id))]; }
    total.value = result.total;
  } catch (cause) { if (current === version && !wasAborted(cause)) error.value = String(cause); }
  finally { if (current === version) { active = undefined; pending = false; loading.value = false; loadingMore.value = false; } }
}
onMounted(() => { void load(true); }); onBeforeUnmount(() => { version++; active?.abort(); pending = false; });
</script>
<template>
  <div data-testid="vue-infinite-showcase"><FeatureSample id="infinite-scroll" :title="text('무한 스크롤', 'Infinite Scroll')" :description="text('소비자가 rows와 요청 상태를 소유하고 하단 근접 시 원격 40건을 append합니다.', 'The consumer owns rows and request state, appending remote batches of 40 near the bottom.')">
    <div class="table-toolbar"><button type="button" class="ui-button" :aria-label="text('새로고침', 'Refresh')" @click="load(true)">{{ text('새로고침', 'Refresh') }}</button><span data-testid="infinite-load-count">{{ text('불러옴', 'Loaded') }} {{ rows.length }} / {{ total }}</span></div>
    <p v-if="error" role="alert" data-testid="infinite-request-error">{{ error }}</p>
    <CominsTable :key="refreshKey" class="example-table" :columns="columns" :data="rows" :get-row-id="getRowId" :has-more-rows="rows.length < total" infinite-scroll :infinite-scroll-threshold="140" :loading="loading" :loading-more="loadingMore" :on-load-more="() => { void load(false); }" :pagination="{ pageIndex: 0, pageSize: Math.max(rows.length, 40) }" :skeleton-row-count="5" :theme="{ density: 'compact' }" virtualized data-testid="infinite-scroll-viewport" />
  </FeatureSample></div>
</template>
