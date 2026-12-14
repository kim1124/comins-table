import { createApp, h, ref, shallowRef } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsTableColumn, CominsTableRef } from '../../src/vue/types';
import '../../styles.css';

type Row = { id: string; profile: { score: number; name: string } };
const initial: Row[] = [
  { id: 'a', profile: { score: 42, name: 'Alpha' } },
  { id: 'b', profile: { score: 7, name: 'Beta' } },
];
const original = JSON.stringify(initial);
const rows = shallowRef(initial), filtered = ref(false), snapshot = ref('');
const calls = { commits: 0, parsed: 0, filled: 0, sorted: 0, filterReads: 0 };
const api = ref<CominsTableRef<Row>>();
const columns: CominsTableColumn<Row>[] = [
  { field: 'profile.score', id: 'score', label: 'Score', sort: (left, right) => {
    calls.sorted++; return left - right;
  }, filter: { kind: 'number', getValue: ({ value }) => { calls.filterReads++; return value; } }, cell: {
    parseClipboard: ({ value, text }) => { if (typeof value !== 'number') throw new Error('Missing nested parser value');
      calls.parsed++; return Number(text); },
    validateFill: ({ value }) => { if (typeof value !== 'number') throw new Error('Missing nested Fill value');
      calls.filled++; return true; },
    props: { copyable: ({ value }) => typeof value === 'number', pasteable: ({ value }) => typeof value === 'number' },
  } },
  { field: 'profile.score', id: 'formatted', label: 'Formatted', cell: { format: ({ value }) => h('b', `format:${value}`) } },
  { field: 'profile.score', id: 'rendered', label: 'Rendered', cell: {
    render: ({ value }) => h('i', `render:${value}`), tooltip: ({ value }) => `tooltip:${value}`,
  } },
];
createApp({ render: () => h('main', [
  h('button', { type: 'button', onClick: () => { filtered.value = !filtered.value; } }, 'Toggle nested filter'),
  h('button', { type: 'button', onClick: () => api.value?.fillSelection('down') }, 'Fill nested down'),
  h('button', { type: 'button', onClick: () => { snapshot.value = JSON.stringify({ rows: rows.value,
    ...calls, originalUnchanged: JSON.stringify(initial) === original }); } }, 'Read nested state'),
  h(CominsTable<Row>, { ref: api, data: rows.value, columns, getRowId: row => row.id,
    clipboard: true, clipboardPaste: true, cellSelection: true, rowSelectionOnClick: false, fillHandle: true,
    columnFiltering: { model: filtered.value ? [{ columnId: 'score', operator: 'greaterThan', value: 40 }] : [] },
    onChangeData: (value: Row[]) => { rows.value = value; calls.commits++; },
  }),
  h('output', { 'data-testid': 'nested-state' }, snapshot.value),
]) }).mount('#nested-root');
