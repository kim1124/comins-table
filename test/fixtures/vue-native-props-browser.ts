import { computed, createApp, h, reactive, ref, shallowRef } from 'vue';
import { CominsTable, type CominsTableColumn, type CominsTableRef } from '../../src/vue';
import '../../styles.css';
type Row = { id: string; name: string; profile: { score: number } };
// The observable state snapshot rerenders this host; identity is an input, not a decoration.
const getRowId = (row: Row) => row.id;
const data = shallowRef<Row[]>([
  { id: 'a', name: 'Alpha', profile: { score: 30 } },
  { id: 'b', name: 'Beta', profile: { score: 10 } },
  { id: 'c', name: 'Gamma', profile: { score: 20 } },
]);
const table = ref<CominsTableRef<Row>>(), decorated = ref(true), veto = ref(true), blockCell = ref(true);
const counts = reactive({ click: 0, key: 0, pointer: 0, enter: 0, sort: 0, cell: 0, commits: 0 });
const columns = computed<CominsTableColumn<Row>[]>(() => [
  { field: 'profile.score', id: 'score', label: 'Score', sort: true, pinned: 'left', width: 160,
    header: { props: {
      class: decorated.value ? 'consumer-header' : undefined,
      style: decorated.value ? { color: 'red', width: '999px', position: 'absolute', left: '999px' } : undefined,
      'aria-label': decorated.value ? 'Native score' : undefined, 'data-custom': decorated.value ? 'header' : undefined,
      colspan: 99, scope: 'row', tabindex: 99, 'aria-sort': 'descending',
      'data-comins-column-id': 'forged', 'data-sortable': false,
      onClick: event => { counts.click++; if (veto.value) event.preventDefault(); },
      onKeydown: event => { counts.key++; if (veto.value) event.preventDefault(); },
      onPointerdown: () => { counts.pointer++; },
      onMouseenter: decorated.value ? () => { counts.enter++; } : undefined,
    } },
    cell: { props: ({ value, row }) => ({
      class: decorated.value ? `score-${value}` : undefined,
      style: decorated.value ? ({ value }) => ({ color: value === 10 ? 'blue' : 'red' }) : () => undefined,
      disabled: blockCell.value && row.id === 'b', copyable: row.id !== 'c', pasteable: row.id !== 'b',
    }), parseClipboard: ({ text }) => Number(text) },
  },
  { field: 'name', label: 'Name', width: 180 },
]);
createApp({ render: () => h('section', { 'data-testid': 'native-props-fixture', style: { width: '1000px' } }, [
  h('button', { onClick: () => { veto.value = false; } }, 'Allow native sort'),
  h('button', { onClick: () => { decorated.value = false; } }, 'Remove native props'),
  h('button', { onClick: () => { blockCell.value = false; } }, 'Enable blocked cell'),
  h('button', { onClick: () => { table.value?.clearSort(); } }, 'Reset native sort'),
  h('button', { onClick: () => { table.value?.fillSelection('down'); } }, 'Fill native range'),
  h(CominsTable<Row>, { ref: table, data: data.value, columns: columns.value, getRowId,
    cellSelection: true, clipboard: true, clipboardPaste: true, fillHandle: true, rowSelectionOnClick: false,
    onChangeData: (next: Row[]) => { counts.commits++; data.value = next; }, onClickCell: () => { counts.cell++; },
    onChangeSort: () => { counts.sort++; },
  }),
  h('output', { 'data-testid': 'native-props-state' }, JSON.stringify({ ...counts,
    values: data.value.map(row => row.profile.score), selection: table.value?.getSelection().cell ?? null,
    sortModel: table.value?.getSortModel() ?? [],
  })),
]) }).mount('#native-props-root');
