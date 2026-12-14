import { createApp, h, nextTick, reactive, ref, Transition } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsCellSlotPayload, CominsTableColumn } from '../../src/vue/types';
import '../../styles.css';
type Row = { id: number; value: string };
const data = ref<Row[]>(Array.from({ length: 100 }, (_, id) => ({ id, value: 'one' })));
const shown = ref(true), generation = ref(0), disabled = ref(false);
const values = reactive(new Map<string, string>());
const events = reactive<Array<{ table: string; component: string; id?: number; row?: Row; value: string }>>([]);
let outerClicks = 0, outerKeys = 0;
const options = [{ value: 'one', label: 'One' }, { value: 'two', label: 'Two' }, { value: 'off', label: 'Disabled', disabled: true }];
function columns(table: string): CominsTableColumn<Row>[] {
  return ['left', 'right'].map(column => ({ id: column, field: 'value', label: column,
    header: { components: [{ type: 'radio', id: 'choice', options,
      props: () => ({ value: values.get(`${table}:${column}:header`) ?? 'one', 'aria-label': `${table} ${column} header` }),
      onValueChange: ({ value }) => { values.set(`${table}:${column}:header`, value); events.push({ table, component: `${column}:header`, value }); } }] },
    cell: { components: ['choice', 'other'].map(component => ({ type: 'radio', id: component, options,
      props: ({ row }) => ({ value: values.get(`${table}:${column}:${component}:${row.id}`) ?? row.data.value, disabled: disabled.value,
        'aria-label': `${table} ${column} ${component} row ${row.id}` }),
      onValueChange: ({ row, value }) => { values.set(`${table}:${column}:${component}:${row.id}`, value); events.push({ table, component: `${column}:${component}`, id: row.data.id, row: row.data, value }); },
    })) },
  }));
}
const primary = columns('primary'), sibling = columns('sibling');
const copies = ({ DefaultContent, defaultContent }: CominsCellSlotPayload<Row>) => h('div', { style: 'display: flex; flex-direction: column; gap: 12px' }, [defaultContent, h(DefaultContent), h(DefaultContent)]);
const leaveCallbacks: Array<() => void> = [];
const app = createApp({ render: () => h('section', { 'data-testid': 'radio-lifetime-fixture',
  onClick: () => { outerClicks++; }, onKeydown: () => { outerKeys++; } }, [
  h('button', { onClick: async () => { shown.value = false; await nextTick(); shown.value = true; } }, 'Remount radio table'),
  h('button', { onClick: () => { generation.value++; } }, 'Overlap radio table'),
  h('button', { onClick: () => { leaveCallbacks.splice(0).forEach(done => done()); } }, 'Finish radio leave'),
  h('button', { onClick: () => { disabled.value = !disabled.value; } }, 'Toggle disabled radio'),
  h('button', { onClick: () => { data.value = data.value.map(row => ({ ...row, value: 'replacement' })); } }, 'Replace radio data'),
  h('div', { 'data-testid': 'primary-radio-table' }, [h(Transition, { css: false, onLeave: (_element: Element, done: () => void) => leaveCallbacks.push(done) },
    () => shown.value ? h(CominsTable<Row>, { key: generation.value, data: data.value, columns: primary, getRowId: (row: Row) => row.id,
      virtualized: true, body: { height: 240 }, bufferSize: 2, rowHeight: 100 }, { cell: copies }) : null)]),
  h('div', { 'data-testid': 'sibling-radio-table' }, [h(CominsTable<Row>, { data: data.value.slice(0, 1), columns: sibling, getRowId: (row: Row) => row.id })]),
]) });
app.mount('#radio-lifetime-root');
export function snapshot() { return { events: [...events], outerClicks, outerKeys }; }
export function finishLeaves() { leaveCallbacks.splice(0).forEach(done => done()); }
export async function visitFreshRows(visit: number) {
  data.value = Array.from({ length: 100 }, (_, offset) => ({ id: (visit + 1) * 1000 + offset, value: visit % 2 ? 'two' : 'one' }));
  await nextTick();
}
export async function remount() { shown.value = false; await nextTick(); finishLeaves(); await nextTick(); shown.value = true; await nextTick(); }
export async function shutdown() { finishLeaves(); app.unmount(); await nextTick(); document.querySelector('#radio-lifetime-root')?.remove(); }
