import { createApp, h, reactive, ref } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsTableColumn, CominsTableRef } from '../../src/vue/types';
import '../../styles.css';
type Row = { id: string; score: number };
const data: Row[] = [{ id: 'a', score: 3 }], getRowId = (row: Row) => row.id;
const source = ref('3'), decorated = ref(true), disabled = ref(false), checked = ref(false);
const table = ref<CominsTableRef<Row>>();
const counts = reactive({ input: 0, focus: 0, invalid: 0, key: 0, vetoed: 0, pointer: 0, commit: 0, button: 0, nativeButton: 0, checkbox: 0 });
let preventNextEnter = true;
const targets: string[] = [];
const target = (event: Event) => { targets.push((event.currentTarget as HTMLElement).tagName); };
type KeyObservation = { id: number; key: string; isComposing: boolean; phase: number; currentTarget: string };
const keyIds = new WeakMap<KeyboardEvent, number>();
const capturedKeys: KeyObservation[] = [], keyEvents: KeyObservation[] = [];
const observeKey = (event: KeyboardEvent): KeyObservation => ({ id: keyIds.get(event) ?? 0,
  key: event.key, isComposing: event.isComposing, phase: event.eventPhase,
  currentTarget: (event.currentTarget as HTMLElement).tagName });
const captureKey = (event: KeyboardEvent) => {
  keyIds.set(event, capturedKeys.length + 1); capturedKeys.push(observeKey(event));
};
const columns: CominsTableColumn<Row>[] = [{ field: 'score', label: 'Score', sort: true, width: 760,
  header: { components: [
    { type: 'input', id: 'number', props: () => ({ type: 'number', value: source.value, disabled: disabled.value,
      required: true, min: 1, max: 9, step: 2, 'aria-label': 'Native amount',
      'aria-invalid': decorated.value ? false : undefined, 'data-custom': decorated.value ? 'number' : undefined,
      onFocus: event => { counts.focus++; target(event); }, onInvalid: event => { counts.invalid++; target(event); },
      onInput: event => { counts.input++; target(event); }, onKeydown: event => {
        keyEvents.push(observeKey(event));
        counts.key++; target(event);
        if (event.key === 'Enter' && !event.isComposing && preventNextEnter) {
          event.preventDefault(); preventNextEnter = false; counts.vetoed++;
        }
      },
      onPointerdown: event => { counts.pointer++; target(event); },
    }), onValueChange: ({ value }) => { counts.commit++; source.value = value; } },
    { type: 'button', props: { children: 'Native action', 'aria-pressed': true, 'data-custom': 'button',
      onClick: event => { counts.nativeButton++; target(event); } }, onClick: () => { counts.button++; } },
  ] }, cell: { components: [
    { type: 'checkbox', props: () => ({ checked: checked.value, disabled: disabled.value, required: true,
      'aria-label': 'Native checked', 'data-custom': 'checkbox' }), onCheckedChange: ({ checked: next }) => { counts.checkbox++; checked.value = next; } },
  ] },
}];
createApp({ render: () => h('section', { 'data-testid': 'component-native-fixture', onKeydownCapture: captureKey }, [
  h('button', { type: 'button', onClick: () => { decorated.value = false; } }, 'Remove native decorations'),
  h('button', { type: 'button', onClick: () => { source.value = '9'; checked.value = true; } }, 'Replace controlled native values'),
  h('button', { type: 'button', onClick: () => { disabled.value = true; } }, 'Disable native controls'),
  h(CominsTable<Row>, { ref: table, data, columns, getRowId }),
  h('output', { 'data-testid': 'native-counters' }, JSON.stringify({ ...counts, targets, capturedKeys, keyEvents,
    rows: table.value?.getSelection().rowIds ?? [], sort: table.value?.getSortState() ?? null })),
]) }).mount('#component-native-root');
