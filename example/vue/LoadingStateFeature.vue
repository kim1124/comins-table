<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsTableColumn, CominsTableProps } from '../../src/vue/types';
import type { PersonRow } from '../src/fixtures/people';
import type { PlaygroundLocale } from '../src/i18n/types';
import FeatureSample from './FeatureSample.vue';
import { loadRemotePeople, wasAborted } from './async-data';

const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
type Mode = 'empty' | 'initial' | 'ready' | 'refetch';
const mode = ref<Mode>('initial'), rows = shallowRef<PersonRow[]>([]), error = ref('');
const remoteMode = ref<'idle' | 'empty' | 'load'>('idle'), remoteKey = ref(0), remoteLoading = ref(false), remoteRows = shallowRef<PersonRow[]>([]), remoteError = ref('');
const columns: CominsTableColumn<PersonRow>[] = [{ field: 'name', label: 'name', width: 180, sort: true }, { field: 'age', label: 'age', width: 120, sort: true }, { field: 'role', label: 'role', width: 140 }];
const getRowId = (row: PersonRow) => row.id;
const loading = computed(() => mode.value === 'initial' || mode.value === 'refetch');
let primary: AbortController | undefined, version = 0, remoteVersion = 0;
async function loadPrimary(next: Mode) {
  const current = ++version; primary?.abort(); const controller = new AbortController(); primary = controller;
  mode.value = next; error.value = ''; if (next === 'initial') rows.value = [];
  try {
    const result = await loadRemotePeople(next === 'empty' ? 10_000 : 0, 30, controller.signal);
    if (!controller.signal.aborted && current === version) { rows.value = result.rows; mode.value = next === 'empty' ? 'empty' : 'ready'; }
  } catch (cause) { if (current === version && !wasAborted(cause)) { error.value = String(cause); mode.value = 'ready'; } }
  finally { if (current === version) primary = undefined; }
}
const loadRemote: NonNullable<CominsTableProps<PersonRow>['onLazyLoad']> = async request => {
  const current = remoteVersion, intent = remoteMode.value; remoteLoading.value = true; remoteError.value = '';
  try {
    const result = await loadRemotePeople(intent === 'empty' ? 10_000 : request.offset, request.limit, request.signal);
    if (!request.signal.aborted && current === remoteVersion) remoteRows.value = result.rows;
  } catch (cause) { if (current === remoteVersion && !wasAborted(cause)) remoteError.value = String(cause); }
  finally { if (current === remoteVersion) remoteLoading.value = false; }
};
function showRemote(next: 'empty' | 'load') { remoteVersion++; remoteMode.value = next; remoteRows.value = []; remoteLoading.value = false; remoteKey.value++; }
onMounted(() => { void loadPrimary('initial'); });
onBeforeUnmount(() => { version++; remoteVersion++; primary?.abort(); });
</script>
<template>
  <div data-testid="vue-loading-showcase">
    <FeatureSample id="loading" :title="text('Loading / Empty 상태', 'Loading / Empty State')" :description="text('원격 초기 요청은 skeleton, 재조회는 기존 Row 위 overlay, 빈 응답은 Empty로 표시합니다.', 'Remote initial loading uses skeletons, refetch keeps rows under an overlay, and an empty response shows Empty.')">
      <div class="table-toolbar">
        <button v-for="value in (['initial', 'refetch', 'empty', 'ready'] as const)" :key="value" type="button" class="ui-button" :aria-pressed="mode === value" @click="loadPrimary(value)">{{ value === 'initial' ? text('초기 로딩', 'Initial loading') : value === 'refetch' ? text('재조회 로딩', 'Refetch loading') : value === 'empty' ? text('빈 데이터', 'Empty data') : text('데이터 표시', 'Show data') }}</button>
        <span data-testid="loading-state">{{ locale === 'en' ? mode : { initial: '초기 로딩', refetch: '재조회', empty: '빈 데이터', ready: '준비' }[mode] }}</span>
      </div>
      <p v-if="error" role="alert" data-testid="loading-request-error">{{ error }}</p>
      <CominsTable class="example-table" :data="rows" :columns="columns" :get-row-id="getRowId" :loading="loading" :pagination="{ pageIndex: 0, pageSize: 30 }" persist-header-when-empty :skeleton-row-count="5" :theme="{ density: 'compact' }" data-testid="loading-state-viewport"
        :loading-content="{ render: () => text('데이터를 갱신하는 중입니다.', 'Refreshing rows.') }" :empty-content="{ render: () => text('표시할 데이터가 없습니다.', 'No rows to display.') }" />
    </FeatureSample>
    <FeatureSample id="loading-lazy" :title="text('Lazy Load 연동', 'Lazy Load integration')" :description="text('같은 원격 API를 Lazy Load와 연결하며 실제 빈 결과와 이전 요청 취소를 처리합니다.', 'Connect Lazy Load to the same remote API, including real empty results and cancellation of superseded requests.')">
      <div class="table-toolbar">
        <button type="button" class="ui-button" @click="showRemote('load')">{{ text('원격 데이터 로드', 'Load remote data') }}</button><button type="button" class="ui-button" @click="showRemote('empty')">{{ text('원격 빈 결과', 'Load empty result') }}</button>
        <span data-testid="loading-lazy-state">{{ locale === 'en' ? remoteMode : { idle: '대기', empty: '빈 결과', load: '데이터' }[remoteMode] }}</span>
      </div>
      <p v-if="remoteError" role="alert">{{ remoteError }}</p>
      <div v-if="remoteMode === 'idle'" class="feature-empty-hint">{{ text('Lazy Load 상태를 선택하면 원격 데이터 예제가 표시됩니다.', 'Select a Lazy Load state to display the remote data example.') }}</div>
      <CominsTable v-else :key="remoteKey" class="example-table" :data="remoteRows" :columns="columns" :get-row-id="getRowId" lazy-load :lazy-load-batch-size="5" :on-lazy-load="loadRemote" :loading="remoteLoading" :pagination="{ pageIndex: 0, pageSize: 5 }" persist-header-when-empty :skeleton-row-count="5" :theme="{ density: 'compact' }" data-testid="loading-lazy-viewport" :empty-content="{ render: () => text('표시할 데이터가 없습니다.', 'No rows to display.') }" />
    </FeatureSample>
  </div>
</template>
