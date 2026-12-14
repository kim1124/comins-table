<script setup lang="ts">
import { computed, ref } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsTableColumn, CominsTableTheme } from '../../src/vue/types';
import { createRows, type PersonRow } from '../src/fixtures/people';
import type { PlaygroundLocale } from '../src/i18n/types';
import FeatureSample from './FeatureSample.vue';

const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const activeTheme = ref('basic');
const options = [
  { value: 'basic', label: 'Basic' }, { value: 'dark', label: 'Dark' },
  { value: 'skyblue', label: 'Skyblue' }, { value: 'mint', label: 'Mint' },
  { value: 'gray', label: 'Gray' }, { value: 'orange', label: 'Orange' },
];
const rows = createRows(1000);
const columns: CominsTableColumn<PersonRow>[] = [
  { field: 'name', label: 'name', minWidth: 100, sort: true },
  { field: 'age', label: 'age', minWidth: 100, sort: true },
  { field: 'role', label: 'role', minWidth: 100 },
];
const theme = computed<CominsTableTheme>(() => ({ density: 'compact', className: `comins-table-theme--${activeTheme.value}`,
  style: { '--comins-table-cell-height': '32px', '--comins-table-row-height': '32px' } }));
const getRowId = (row: PersonRow) => row.id;
</script>
<template>
  <div data-testid="vue-playground-table">
    <FeatureSample id="theme" :title="text('테마', 'Theme')"
      :description="text('CSS 변수와 theme class로 색상, 표면, 선택 상태를 즉시 변경합니다. Virtualized table의 행 높이는 CSS만 바꾸지 않고 rowHeight prop과 같은 값으로 유지해야 합니다.',
        'Use CSS variables and theme classes to change colors, surfaces, and selection immediately. Keep virtualized row height aligned with the rowHeight prop.')">
      <div class="theme-example">
        <div class="theme-example__controls">
          <label class="theme-example__label" for="vue-theme-select">{{ text('테마', 'Theme') }}</label>
          <select id="vue-theme-select" v-model="activeTheme" class="theme-example__select" data-testid="theme-select"
            :aria-label="text('테마 선택', 'Select theme')">
            <option v-for="option in options" :key="option.value" :value="option.value">{{ option.label }}</option>
          </select>
        </div>
        <p class="theme-example__note">{{ text(
          '`rowHeight prop`은 virtualized row window 계산 기준입니다. CSS의 `--comins-table-row-height`를 override할 때도 같은 숫자로 맞춰야 스크롤 위치와 실제 행 높이가 어긋나지 않습니다.',
          'The `rowHeight prop` defines the virtualized row window. Keep `--comins-table-row-height` at the same value so scroll positions match rendered rows.',
        ) }}</p>
        <div class="theme-example__table-frame">
          <CominsTable class="theme-example-table" data-testid="vue-theme-viewport" :data="rows" :columns="columns"
            :get-row-id="getRowId" :pagination="{ pageIndex: 0, pageSize: rows.length }" :row-height="32"
            :buffer-size="0" :theme="theme" virtualized />
        </div>
      </div>
    </FeatureSample>
  </div>
</template>
