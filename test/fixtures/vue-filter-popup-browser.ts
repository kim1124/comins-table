import { computed, createApp, h, ref, shallowRef } from 'vue';
import { CominsTable, type CominsTableColumn, type CominsTableProps, type CominsTableRef } from '../../src/vue';
import '../../styles.css';
type Row = { id: string; name: string; amount: number; note: string };
type Filtering = NonNullable<CominsTableProps<Row>['columnFiltering']>;
const data: Row[] = Array.from({ length: 40 }, (_, index) => ({ id: `row-${index}`, name: `Name ${index}`, amount: index, note: `Note ${index}` }));
const getRowId = (row: Row) => row.id;
const first = ref<CominsTableRef<Row>>(), show = ref(true), deleted = ref(false), booleanKind = ref(false);
const open = ref<string | null | undefined>(null), secondOpen = ref<string | null>(null), echo = ref(false);
const firstModel = shallowRef<Filtering['model']>([]), secondModel = shallowRef<Filtering['model']>([]);
const firstRequests = ref<Array<string | null>>([]), secondRequests = ref<Array<string | null>>([]);
const offset = ref(0), rtl = ref(false), dark = ref(false);
const columns = computed<CominsTableColumn<Row>[]>(() => [
  ...(deleted.value ? [] : [{ field: 'name' as const, label: 'Name', pinned: 'left' as const, width: 140, filter: { kind: booleanKind.value ? 'boolean' as const : 'text' as const } }]),
  { field: 'amount', label: 'Amount', filter: { kind: 'number' }, width: 220 },
  { field: 'note', label: 'Note', width: 400 }, { field: 'id', label: 'ID', width: 200 },
]);
const secondColumns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Other Name', filter: { kind: 'text' }, width: 200 }];
function firstRequest(id: string | null) { firstRequests.value = [...firstRequests.value, id]; if (echo.value) open.value = id; }
function secondRequest(id: string | null) { secondRequests.value = [...secondRequests.value, id]; secondOpen.value = id; }
const props = computed<CominsTableProps<Row>>(() => ({ data, columns: columns.value, getRowId,
  body: { height: 50 }, theme: { density: 'compact' }, dir: rtl.value ? 'rtl' : 'ltr',
  style: { width: '600px', height: '90px', overflow: 'hidden', transform: `translateX(${offset.value}px)`,
    fontFamily: 'monospace', fontSize: '17px',
    '--comins-table-component-surface': dark.value ? 'rgb(44, 55, 66)' : 'rgb(12, 34, 56)',
    '--comins-table-component-foreground': 'rgb(230, 220, 210)',
  },
  columnFiltering: { model: firstModel.value, onChangeModel: model => { firstModel.value = model; },
    openColumnId: open.value, onChangeOpenColumnId: firstRequest },
}));
function control(label: string, action: () => void) { return h('button', { type: 'button', onClick: action }, label); }
createApp({ render: () => h('section', { 'data-testid': 'filter-popup-fixture', style: { position: 'fixed', left: '30px', top: '70px', zIndex: 100, padding: '10px', background: 'white' } }, [
  h('div', { style: { display: 'flex', flexWrap: 'wrap', gap: '4px', maxWidth: '600px' } }, [
    control('Set first open', () => { open.value = 'name'; }),
    control('Set first closed', () => { open.value = null; }),
    control('Echo popup requests', () => { echo.value = true; }),
    control('Release popup control', () => { open.value = undefined; }),
    control('Move filter anchor', () => { offset.value = 180; }),
    control('Change popup theme', () => { dark.value = true; rtl.value = true; }),
    control('Hide first column', () => { first.value?.setColumnLayout({ columns: { name: { hidden: true } } }); }),
    control('Show first column', () => { first.value?.setColumnLayout({ columns: { name: { hidden: false } } }); }),
    control('Delete first column', () => { deleted.value = true; }),
    control('Change filter kind', () => { booleanKind.value = true; }),
    control('Unmount first table', () => { show.value = false; }),
  ]),
  show.value ? h('div', { 'data-testid': 'filter-first' }, [h(CominsTable<Row>, { ...props.value, ref: first })]) : null,
  h('div', { 'data-testid': 'filter-second', style: { marginTop: '160px', width: '280px' } }, [h(CominsTable<Row>, {
    data, columns: secondColumns, getRowId, body: { height: 70 }, theme: { density: 'spacious' },
    style: { fontFamily: 'serif', fontSize: '19px', '--comins-table-component-surface': 'rgb(90, 80, 70)' },
    columnFiltering: { model: secondModel.value, onChangeModel: (model: Filtering['model']) => { secondModel.value = model; }, openColumnId: secondOpen.value, onChangeOpenColumnId: secondRequest },
  })]),
  h('output', { 'data-testid': 'filter-popup-state' }, JSON.stringify({ firstRequests: firstRequests.value, secondRequests: secondRequests.value, open: open.value ?? null, controlled: open.value !== undefined, model: firstModel.value })),
]) }).mount('#filter-popup-root');
