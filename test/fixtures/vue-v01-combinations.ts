import { createApp, h, ref, shallowRef } from 'vue';
import { CominsTable, useCominsViewport, type CominsTableColumn, type CominsTableProps, type CominsTableRef } from '../../src/vue';
import '../../styles.css';

type Row = { id: string | number; profile: { score: number }; name: string; active: boolean; group: string | number };
type Group = { id: string | number; label: string };
type Observation = { id: string | number; dataIndex: number; index: number; text: string };
const getRowId = (row: Row) => row.id;
const button = (name: string, onClick: () => void) => h('button', { type: 'button', onClick }, name);
const target = document.getElementById('v01-root')!;

function mountArrayPanel(mode: 'flat' | 'grouped') {
  const initial: Row[] = mode === 'flat' ? [
    { id: 0, profile: { score: 40 }, name: 'Numeric', active: true, group: 0 },
    { id: '0', profile: { score: 10 }, name: 'String', active: true, group: 0 },
    { id: '', profile: { score: 30 }, name: 'Empty ID', active: true, group: '0' },
    { id: 'hidden', profile: { score: 20 }, name: 'Hidden', active: false, group: '0' },
  ] : [
    { id: 'a1', profile: { score: 5 }, name: 'First', active: true, group: 0 },
    { id: 'a2', profile: { score: 6 }, name: 'Disabled', active: true, group: 0 },
    { id: 'b1', profile: { score: 8 }, name: 'Third', active: true, group: '0' },
    { id: 'b2', profile: { score: 9 }, name: 'Fourth', active: true, group: '0' },
  ];
  const original = JSON.stringify(initial), rows = shallowRef(initial), filtered = ref(false), output = ref('');
  const expanded = shallowRef<Array<string | number>>(mode === 'flat' ? [0] : []);
  const api = ref<CominsTableRef<Row>>(), errors: string[] = [], parses: Observation[] = [];
  const fillChecks: Array<{ id: string | number; dataIndex: number; index: number; value: unknown }> = [];
  let commits = 0, rejectFill = mode === 'grouped';
  const groups: Group[] = [{ id: 0, label: 'Numeric group' }, { id: 'gap', label: 'Empty group' }, { id: '0', label: 'String group' }];
  const originalGroups = JSON.stringify(groups);
  const columns: CominsTableColumn<Row>[] = [
    { field: 'profile.score', id: 'score', label: 'Score', width: 160, pinned: 'left', sort: true, cell: {
      props: { disabled: false, copyable: ({ row }) => mode !== 'flat' || row.id !== '',
        pasteable: ({ row }) => mode !== 'flat' || row.id !== 0 },
      parseClipboard: ({ row, text }) => {
        parses.push({ id: row.id, dataIndex: row.dataIndex, index: row.index, text });
        const value = Number(text); if (!Number.isFinite(value)) throw new Error('V01 finite number required'); return value;
      },
      validateFill: ({ row, value }) => {
        fillChecks.push({ id: row.id, dataIndex: row.dataIndex, index: row.index, value });
        return !rejectFill || row.id !== 'b2';
      },
    } },
    { field: 'name', label: 'Name', width: 260 },
    { field: 'active', id: 'active', label: 'Active', width: 100, filter: { kind: 'boolean' } },
  ];
  const grouping: NonNullable<CominsTableProps<Row, Group>['rowGrouping']> = { groups,
    getGroupId: group => group.id, getGroupLabel: group => group.label, getRowGroupId: row => row.group };
  const props = (): CominsTableProps<Row, Group> => {
    const columnFiltering: NonNullable<CominsTableProps<Row, Group>['columnFiltering']> = {
      model: filtered.value ? [{ columnId: 'active', operator: 'equals', value: true }] : [],
    };
    return { data: rows.value, columns, getRowId,
    clipboard: true, clipboardPaste: true, cellSelection: true, rowSelectionOnClick: false, fillHandle: true,
    rowProps: { disabled: row => mode === 'grouped' && row.id === 'a2' },
    expandedRowIds: expanded.value, rowDetailHeight: 90,
    renderRowDetail: ({ row }) => h('input', { 'aria-label': 'V01 Detail owner', value: `${typeof row.id}:${row.id}`, readonly: true }),
      ...(mode === 'flat' ? { columnFiltering } : { rowGrouping: grouping }),
    };
  };
  const read = () => { output.value = JSON.stringify({ rows: rows.value, commits, parses, errors, fillChecks,
    selection: api.value?.getSelection(), expanded: expanded.value, originalUnchanged: JSON.stringify(initial) === original,
    groupsUnchanged: JSON.stringify(groups) === originalGroups }); };
  const host = document.createElement('div'); target.append(host);
  createApp({ render: () => h('section', { 'data-testid': `v01-${mode}`, style: { width: '800px', maxWidth: '100%', marginBottom: '30px' } }, [
    button('Toggle active filter', () => { filtered.value = !filtered.value; }),
    button('Allow Fill validation', () => { rejectFill = false; }),
    button('Fill down', () => { api.value?.fillSelection('down'); }), button('Read state', read),
    h(CominsTable<Row, Group>, { ...props(), ref: api,
      onChangeExpandedRowIds: (ids: Array<string | number>) => { expanded.value = ids; },
      onChangeData: (next: Row[]) => { rows.value = next; commits++; },
      onClipboardError: (error: Error) => errors.push(error.message) }),
    h('output', { 'data-testid': 'v01-state' }, output.value),
  ]) }).mount(host);
}

function mountViewport() {
  const initial: Row[] = Array.from({ length: 6 }, (_, index) => ({ id: index === 1 ? '0' : index === 4 ? '' : index,
    profile: { score: (index + 1) * 10 }, name: `Sparse ${index}`, active: true, group: 0 }));
  const original = JSON.stringify(initial), host = document.createElement('div'); target.append(host);
  createApp({ setup() {
    const api = ref<CominsTableRef<Row>>(), output = ref(''), errors: string[] = [], edits: Array<Array<{ index: number; id: string | number; score: number }>> = [];
    const parses: Observation[] = [];
    const viewport = useCominsViewport<Row>(() => ({ rowCount: 6, queryKey: 'v01-sparse', blockSize: 2, cacheSize: 3,
      maxConcurrentRequests: 3, getRowId,
      getRows: request => request.startIndex === 2
        ? new Promise<readonly Row[]>(resolve => { request.signal.addEventListener('abort', () => resolve([]), { once: true }); })
        : initial.slice(request.startIndex, request.endIndex),
      onEdit: changes => { edits.push(changes.map(change => ({ index: change.index, id: change.row.id, score: change.row.profile.score }))); },
    }));
    const columns: CominsTableColumn<Row>[] = [{ field: 'profile.score', id: 'score', label: 'Sparse score', width: 160, pinned: 'left',
      cell: { parseClipboard: ({ row, text }) => { parses.push({ id: row.id, dataIndex: row.dataIndex, index: row.index, text });
        const value = Number(text); if (!Number.isFinite(value)) throw new Error('V01 finite number required'); return value; } } },
      { field: 'name', label: 'Name', width: 240 }];
    return () => h('section', { 'data-testid': 'v01-viewport', style: { width: '800px', maxWidth: '100%' } }, [
      button('Fill down', () => { api.value?.fillSelection('down'); }),
      button('Read state', () => { output.value = JSON.stringify({ edits, errors, parses, selection: api.value?.getSelection(),
        loaded: viewport.tableProps.value.viewportDatasource.indices,
        values: viewport.tableProps.value.data.map(row => ({ id: row.id, score: row.profile.score })),
        originalUnchanged: JSON.stringify(initial) === original }); }),
      h(CominsTable<Row>, { ...viewport.tableProps.value, ref: api, columns, body: { height: 280 }, bufferSize: 2,
        clipboard: true, clipboardPaste: true, cellSelection: true, rowSelectionOnClick: false, fillHandle: true,
        onClipboardError: (error: Error) => errors.push(error.message) }),
      h('output', { 'data-testid': 'v01-state' }, output.value),
    ]);
  } }).mount(host);
}

mountArrayPanel('flat'); mountArrayPanel('grouped'); mountViewport();
