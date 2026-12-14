<script setup lang="ts">
import { computed, h, ref, shallowRef } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsCellComponent, CominsHeaderComponent, CominsVirtualListItem } from '../../src/vue/component-types';
import type { CominsHeaderRenderPayload, CominsTableColumn } from '../../src/vue/types';
import { createExampleRows, type PersonRow } from '../src/fixtures/people';
import type { PlaygroundLocale } from '../src/i18n/types';
import FeatureSample from './FeatureSample.vue';
import { componentExamples } from './component-examples';
type ComponentRow = PersonRow & { virtualListItems?: readonly CominsVirtualListItem[] };
const listItems: readonly CominsVirtualListItem[] = Array.from({ length: 10000 }, (_, index) => ({ label: `Item ${String(index + 1).padStart(5, '0')}`, value: index + 1 }));
const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const supported = new Set(['button', 'input', 'checkbox', 'radio', 'select', 'toggle', 'progress', 'renderer', 'menu', 'virtual-list', 'virtual-list-more', 'virtual-list-search']);
const rows = shallowRef<Record<string, ComponentRow[]>>(Object.fromEntries(componentExamples.map(example => [example.id, createExampleRows(30).map(row => ({ ...row, id: `${example.id}-${row.id}`, virtualListItems: example.id.startsWith('virtual-list') ? listItems : undefined }))])));
const headers = ref({ input: 'Header input', checkbox: true, radio: 'Owner', select: 'Owner', toggle: true });
const log = ref(''), alert = ref('');
const getRowId = (row: ComponentRow) => row.id;
function report(kind: string, value: unknown, showAlert = true) {
  const message = `${kind}:${String(value)}`;
  log.value = message;
  if (showAlert) alert.value = message;
}
function update(kind: string, id: string | number, patch: Partial<ComponentRow>) {
  rows.value = { ...rows.value, [kind]: rows.value[kind]!.map(row => row.id === id ? { ...row, ...patch } : row) };
}
const options = computed(() => [{ label: text('소유자', 'Owner'), value: 'Owner' }, { label: text('편집자', 'Editor'), value: 'Editor' }, { label: text('조회자', 'Viewer'), value: 'Viewer' }]);
const columns = computed(() => Object.fromEntries(componentExamples.map(({ id: kind }) => {
  const header: CominsHeaderComponent<ComponentRow>[] = [];
  const cell: CominsCellComponent<ComponentRow>[] = [];
  const field = kind.startsWith('virtual-list') ? 'virtualListItems' : kind === 'checkbox' || kind === 'toggle' ? 'active' : kind === 'radio' || kind === 'select' ? 'role' : kind === 'progress' ? 'age' : 'name';
  if (kind === 'button') {
    header.push({ type: 'button', props: { children: 'Header Button' }, onClick: ({ column }) => report('Header Button', column.id) });
    cell.push({ type: 'button', props: ({ row }) => ({ children: `${row.data.name} Button` }), onClick: ({ row }) => report('Cell Button', row.id) });
  }
  if (kind === 'input') {
    header.push({ type: 'input', props: { value: headers.value.input, 'aria-label': text('컴포넌트 헤더 입력', 'Component Header input') }, onValueChange: ({ value }) => { headers.value.input = value; report('Header Input', value); } });
    cell.push({ type: 'input', props: ({ value }) => ({ value: String(value), 'aria-label': text('Cell 이름 입력', 'Cell name input') }), onValueChange: ({ row, value }) => { update(kind, row.id, { name: value }); report('Cell Input', value); } });
  }
  if (kind === 'checkbox' || kind === 'toggle') {
    const label = kind === 'checkbox' ? 'Checkbox' : 'Toggle';
    const display = (checked: boolean) => kind === 'checkbox' ? checked ? 'checked' : 'unchecked' : checked ? 'ON' : 'OFF';
    if (kind === 'checkbox') {
      header.push({ type: 'checkbox', props: { checked: headers.value.checkbox,
        'aria-label': text('컴포넌트 헤더 체크박스', 'Component Header checkbox') },
        onCheckedChange: ({ checked }) => { headers.value.checkbox = checked; report(`Header ${label}`, display(checked)); } });
      cell.push({ type: 'checkbox', props: ({ value }) => ({ checked: Boolean(value),
        'aria-label': text('Cell 활성 체크박스', 'Cell active checkbox') }),
        onCheckedChange: ({ row, checked }) => { update(kind, row.id, { active: checked }); report(`Cell ${label}`, display(checked)); } });
    } else {
      header.push({ type: 'toggle', props: { checked: headers.value.toggle, children: headers.value.toggle ? 'ON' : 'OFF',
        'aria-label': text('컴포넌트 헤더 토글', 'Component Header toggle') },
        onCheckedChange: ({ checked }) => { headers.value.toggle = checked; report(`Header ${label}`, display(checked)); } });
      cell.push({ type: 'toggle', props: ({ value }) => ({ checked: Boolean(value), children: value ? 'ON' : 'OFF',
        'aria-label': text('Cell 활성 토글', 'Cell active toggle') }),
        onCheckedChange: ({ row, checked }) => { update(kind, row.id, { active: checked }); report(`Cell ${label}`, display(checked)); } });
    }
  }
  if (kind === 'radio' || kind === 'select') {
    const label = kind === 'radio' ? 'Radio' : 'Select';
    header.push({ type: kind, options: options.value, props: { value: headers.value[kind],
      'aria-label': kind === 'radio' ? text('컴포넌트 헤더 라디오', 'Component Header radio') : text('컴포넌트 헤더 셀렉트', 'Component Header select') },
      onValueChange: ({ value }) => { headers.value[kind] = value; report(`Header ${label}`, value); } });
    cell.push({ type: kind, options: options.value, props: ({ value }) => ({ value: String(value),
      'aria-label': kind === 'radio' ? text('Cell 역할 라디오', 'Cell role radio') : text('Cell 역할 셀렉트', 'Cell role select') }),
      onValueChange: ({ row, value }) => { update(kind, row.id, { role: value }); report(`Cell ${label}`, value); } });
  }
  if (kind === 'menu') {
    header.push({ type: 'menu', direction: 'right', props: { children: text('메뉴', 'Menu') },
      items: [{ type: 'label', label: text('메뉴', 'Menu') }, { label: text('상태 확인', 'Check status'), value: 'status-check' }, { type: 'divider' }, { label: text('비활성 항목', 'Disabled item'), value: 'disabled', disabled: true }],
      onBeforeChange: ({ open }) => { report('Header Menu before', open, false); return true; },
      onOpenChange: ({ open }) => report('Header Menu open', open, false),
      onSelect: ({ value }) => { alert.value = `Header Menu:${String(value)}`; report('Header Menu 선택', value, false); },
    });
  }
  if (kind.startsWith('virtual-list')) {
    cell.push({ type: 'virtual-list', items: ({ row }) => row.data.virtualListItems ?? [], props: { height: 186, itemHeight: 28, limit: 5, more: kind === 'virtual-list-more', searchable: kind === 'virtual-list-search', 'aria-label': text('Virtual List 항목', 'Virtual List Item') },
      onClickItem: ({ item }) => report('Virtual List 클릭', item.label, false),
      onContextMenuItem: ({ item, event }) => { event.preventDefault(); report('Virtual List 우클릭', item.label, false); },
      searchFilter: ({ item, value }) => String(item.label).toLowerCase().includes(value.toLowerCase()),
    });
  }
  if (kind === 'progress') {
    header.push({ type: 'progress', props: { max: 100, value: 65, 'aria-label': 'Header progress' } });
    cell.push({ type: 'progress', props: ({ value }) => ({ max: 100, value: Number(value), 'aria-label': 'Cell progress' }) });
  }
  const component = { field, id: `${kind}-component`, label: field, width: 260, minWidth: 100, sort: true,
    header: kind === 'renderer' ? { render: ({ column }: CominsHeaderRenderPayload<ComponentRow>) => h('span', { 'data-testid': 'component-header-renderer' }, `${text('사용자 renderer', 'Custom renderer')}:${String(column.label)}`) } : { components: header },
    cell: kind === 'renderer' ? { render: ({ row, value }: { row: { id: string | number }; value: unknown }) => h('span', { 'data-testid': `component-cell-renderer-${String(row.id)}` }, `${text('사용자 renderer', 'Custom renderer')}:${String(value)}`) } : { components: cell },
  } as CominsTableColumn<ComponentRow>;
  return [kind, [{ field: 'id', label: 'id', width: 150 }, component, { field: 'role', id: `${kind}-state`, label: 'role', width: 150 }] as CominsTableColumn<ComponentRow>[]];
})));
</script>
<template>
  <div data-testid="vue-playground-table" class="feature-panel--components">
    <pre class="state-output" data-testid="component-event-log">{{ log }}</pre>
    <div v-if="alert" class="ui-alert" role="alert" data-testid="component-event-alert"><h3 class="ui-alert__title">{{ text('컴포넌트 이벤트', 'Component event') }}</h3><p>{{ alert }}</p></div>
    <p role="status">{{ text('Header와 Cell 상태를 분리하고 각 예제의 controlled data에 입력·행 이동을 연결합니다.', 'Keep Header and Cell state separate and connect input and row movement to each example’s controlled data.') }}</p>
    <div class="component-showcase">
      <section v-for="example in componentExamples" :key="example.id" class="component-example-section" :data-testid="`component-section-${example.id}`" :data-vue-component-status="supported.has(example.id) ? 'partial' : 'pending'">
        <FeatureSample :id="`component-${example.id}`" :title="example[locale].title" :description="example[locale].description">
          <div v-if="supported.has(example.id)" class="component-example-table-wrap" :data-testid="`component-example-${example.id}`">
            <CominsTable :data="rows[example.id]!" :columns="columns[example.id]!" :get-row-id="getRowId" :row-props="{ draggable: true }"
              :pagination="{ pageIndex: 0, pageSize: 30 }" :row-height="example.id.startsWith('virtual-list') ? 190 : undefined"
              class="example-table component-example-table" :data-testid="`component-table-viewport-${example.id}`" :theme="{ density: 'compact' }" @change-data="rows = { ...rows, [example.id]: $event }" />
          </div>
          <p v-else role="status" data-testid="vue-component-pending">{{ text('이 컴포넌트의 Vue 연결은 미완료입니다.', 'The Vue implementation of this component is pending.') }}</p>
        </FeatureSample>
      </section>
    </div>
  </div>
</template>
