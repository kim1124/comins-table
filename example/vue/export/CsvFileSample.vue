<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import CominsTable from '../../../src/vue/CominsTable.vue';
import type { CominsTableColumn } from '../../../src/vue/types';
import type { PlaygroundLocale } from '../../src/i18n/types';
import FeatureSample from '../FeatureSample.vue';
import { createCsvFileRows, exportCsvFileRows, readCsvFile, type CsvFileRow } from './csv-file';

const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const rows = shallowRef(createCsvFileRows());
const busy = ref(false);
const failed = ref(false);
const imported = ref(false);
const output = computed(() => exportCsvFileRows(rows.value));
const columns: CominsTableColumn<CsvFileRow>[] = [
  { field: 'id', label: 'ID', width: 100 },
  { field: 'name', label: 'Name', minWidth: 180 },
  { field: 'score', label: 'Score', width: 100 },
];
const getRowId = (row: CsvFileRow) => row.id;
const downloads = new Map<string, ReturnType<typeof setTimeout>>();
let active = true;

async function importFile(file: File) {
  if (busy.value) return;
  busy.value = true;
  failed.value = false;
  imported.value = false;
  try {
    const next = await readCsvFile(file);
    if (!active) return;
    rows.value = next;
    imported.value = true;
  } catch {
    if (active) failed.value = true;
  } finally {
    if (active) busy.value = false;
  }
}

function chooseFile(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (file) void importFile(file);
}

function reset() {
  if (busy.value) return;
  rows.value = createCsvFileRows();
  failed.value = false;
  imported.value = false;
}

function download() {
  if (busy.value) return;
  const url = URL.createObjectURL(new Blob([output.value], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'comins-rows.csv';
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    // 브라우저가 다운로드를 수락할 시간을 보장하며 unmount에서도 해제합니다.
    downloads.set(url, setTimeout(() => {
      URL.revokeObjectURL(url);
      downloads.delete(url);
    }, 1000));
  }
}

onBeforeUnmount(() => {
  active = false;
  for (const [url, timer] of downloads) {
    clearTimeout(timer);
    URL.revokeObjectURL(url);
  }
  downloads.clear();
});
</script>

<template>
  <FeatureSample id="csv-files" :title="text('CSV 파일 가져오기·내보내기', 'CSV file import and export')"
    :description="text(
      'UTF-8 CSV(최대 1 MB)의 id,name,score 열을 사용합니다. ID는 고유해야 하며 이름과 숫자 점수가 필요합니다. 모든 행이 유효하면 현재 데이터를 교체합니다. 파일은 서버로 전송하지 않습니다.',
      'Use a UTF-8 CSV (up to 1 MB) with id,name,score columns. IDs must be unique, with a name and numeric score. Valid files replace the current rows. Files are not sent to a server.',
    )">
    <div class="table-toolbar">
      <label style="min-width: 0; max-width: 100%">
        {{ text('CSV 파일 가져오기', 'Import CSV file') }}
        <input class="ui-input" type="file" accept=".csv,text/csv" :disabled="busy"
          style="max-width: 100%" @change="chooseFile" />
      </label>
      <button type="button" class="ui-button ui-button--outline ui-button--default" :disabled="busy" @click="download">
        {{ text('CSV 다운로드', 'Download CSV') }}
      </button>
      <button type="button" class="ui-button ui-button--outline ui-button--default" :disabled="busy" @click="reset">
        {{ text('예제 초기화', 'Reset sample') }}
      </button>
    </div>
    <p role="status">{{ busy ? text('읽는 중…', 'Reading…')
      : imported ? text(`${rows.length}개 행을 가져왔습니다.`, `Imported ${rows.length} rows.`)
        : text(`${rows.length}개 행`, `${rows.length} rows`) }}</p>
    <p v-if="failed" role="alert">{{ text(
      '가져오지 못했습니다. UTF-8 인코딩, 1 MB 제한, CSV 구문과 열·행 값을 확인하십시오. 기존 데이터는 유지됩니다.',
      'Import failed. Check UTF-8 encoding, the 1 MB limit, CSV syntax, columns and row values. Existing data is unchanged.',
    ) }}</p>
    <CominsTable class="example-table" data-testid="csv-file-viewport" :data="rows" :columns="columns"
      :get-row-id="getRowId" :theme="{ density: 'compact' }" />
    <pre class="state-output" data-testid="csv-file-output">{{ output }}</pre>
    <p>{{ text(
      '다운로드할 ID·이름이 수식 접두사(=, +, -, @) 또는 탭·줄바꿈으로 시작하면 작은따옴표를 앞에 추가합니다. 다시 가져오면 이 문자도 값에 포함됩니다.',
      'Downloaded IDs and names starting with a formula prefix (=, +, -, @), tab or newline receive a leading apostrophe. Reimporting keeps that character in the value.',
    ) }}</p>
  </FeatureSample>
</template>
