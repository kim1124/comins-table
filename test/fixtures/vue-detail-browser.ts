import { createApp, h, ref, shallowRef } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsTableColumn, CominsTableProps } from '../../src/vue/types';
import '../../styles.css';

type Row = { id: string | number; name: string };
type HeightMode = 'default' | 'auto' | 'zero' | 'negative' | 'nan' | 'infinity' | 'negative-infinity' | 'fixed240' | 'fixed960';
const modes: HeightMode[] = ['default', 'auto', 'zero', 'negative', 'nan', 'infinity', 'negative-infinity', 'fixed240', 'fixed960'];
const columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name', minWidth: 140 }];
const getRowId = (row: Row) => row.id;

function mountPanel(name: 'primary' | 'secondary') {
  const initial: Row[] = [{ id: 1, name: 'Numeric owner' }, { id: '1', name: 'String owner' }];
  const initialJson = JSON.stringify(initial);
  const data = shallowRef(initial), expanded = shallowRef<Array<string | number>>([1, '1']);
  const mode = ref<HeightMode>('default'), width = ref(760), grown = ref(false), pageIndex = ref(0);
  const automatic = () => 'auto' as const;
  const height = (): CominsTableProps<Row>['rowDetailHeight'] => {
    switch (mode.value) {
      case 'default': return undefined;
      case 'auto': return automatic;
      case 'zero': return 0;
      case 'negative': return -1;
      case 'nan': return NaN;
      case 'infinity': return Infinity;
      case 'negative-infinity': return -Infinity;
      case 'fixed240': return 240;
      case 'fixed960': return 960;
    }
  };
  const detail: NonNullable<CominsTableProps<Row>['renderRowDetail']> = ({ row }) => h('div', [
    h('input', { 'aria-label': 'Detail native input', defaultValue: row.data.name }),
    h('button', { type: 'button', onClick: () => { expanded.value = expanded.value.filter(id => id !== row.id); } }, 'Close this Detail'),
    h('button', { type: 'button', onClick: () => { grown.value = true; }, disabled: grown.value }, 'Grow Detail content'),
    h('div', { style: { display: 'grid', gap: '8px', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' } },
      Array.from({ length: 6 }, (_, index) => h('div', { key: index, style: {
        border: '1px solid #cbd5e1', minHeight: '40px', padding: '8px',
      } }, `Width-sensitive content ${index + 1}`))),
    ...(grown.value ? [h('div', { 'data-testid': 'detail-grown-content', style: { height: '140px' } }, 'Additional measured content')] : []),
  ]);
  const target = document.createElement('div'); document.getElementById('detail-browser-root')!.append(target);
  createApp({ render: () => h('section', { 'data-testid': `detail-${name}`, style: { width: `${width.value}px`, maxWidth: '100%', margin: '24px 0' } }, [
    h('h2', `${name} Detail fixture`),
    h('label', ['Detail height mode', h('select', { 'aria-label': 'Detail height mode', value: mode.value,
      onChange: (event: Event) => { mode.value = (event.target as HTMLSelectElement).value as HeightMode; },
    }, modes.map(value => h('option', { value }, value)))]),
    h('button', { type: 'button', onClick: () => { width.value = 330; } }, 'Narrow Detail width'),
    h('button', { type: 'button', onClick: () => { pageIndex.value = pageIndex.value === 0 ? 1 : 0; } }, 'Change Detail page'),
    h('button', { type: 'button', onClick: () => { data.value = data.value.filter(row => row.id !== 1); } }, 'Remove numeric owner'),
    h(CominsTable<Row>, { data: data.value, columns, getRowId, expandedRowIds: expanded.value,
      renderRowDetail: detail, rowDetailHeight: height(), estimatedRowDetailHeight: 80,
      virtualized: name === 'primary', body: { height: 360 }, bufferSize: 2,
      ...(name === 'secondary' ? { pagination: { pageIndex: pageIndex.value, pageSize: 1 } } : {}),
      onChangeExpandedRowIds: (ids: Array<string | number>) => { expanded.value = ids; },
    }),
    h('output', { 'data-testid': 'detail-expanded-ids' }, JSON.stringify(expanded.value)),
    h('output', { 'data-testid': 'detail-original-unchanged' }, String(JSON.stringify(initial) === initialJson)),
  ]) }).mount(target);
}
mountPanel('primary');
mountPanel('secondary');
