<script setup lang="ts">
import { CominsTable, type CominsCellComponent, type CominsHeaderComponent, type CominsTableColumn } from '../../../src/vue';
type Row = { id: string; score: number };
type Component = CominsCellComponent<Row, number>;
const data: Row[] = [{ id: 'a', score: 3 }];
const components: Component[] = [
  { type: 'input', props: ({ value, row }) => ({ type: 'number', value, required: true, min: 1, max: '9', step: 2,
    'aria-invalid': false, 'data-custom': row.data.id, onFocus: (event: FocusEvent) => { event.preventDefault(); },
    onInvalid: (event: Event) => { event.preventDefault(); } }),
    onValueChange: ({ value, row }) => { const draft: string = value; const score: number = row.data.score; void [draft, score]; } },
  { type: 'button', props: { children: 'Action', type: 'button', 'aria-pressed': false, 'data-custom': 'action', onFocus: (event: FocusEvent) => { event.preventDefault(); } } },
  { type: 'checkbox', props: { checked: true, required: true, name: 'enabled', 'data-custom': 'checkbox' } },
  { type: 'select', options: [{ value: 3, label: 'Three' }], props: { required: true, name: 'choice', 'aria-invalid': false, 'data-custom': 'select' } },
];
const header: CominsHeaderComponent<Row, number> = { type: 'button', props: { 'aria-pressed': true, 'data-custom': 'header' } };
// @ts-expect-error Button native props do not have Input validation step.
const wrongControl: Component = { type: 'button', props: { step: 2 } };
// @ts-expect-error Button state is not configured through Checkbox checked props.
const wrongChecked: Component = { type: 'button', props: { checked: true } };
// @ts-expect-error A native listener must be a callback.
const wrongEvent: Component = { type: 'input', props: { onFocus: 'code' } };
// @ts-expect-error Managed content cannot be replaced with raw HTML.
const raw: Component = { type: 'input', props: { innerHTML: 'unsafe' } };
// @ts-expect-error Vue VNode lifecycle hooks are not native element events.
const vnode: Component = { type: 'button', props: { onVnodeMounted: () => undefined } };
const wrongPayload: Component = { type: 'input', onValueChange: ({ value, row }) => {
  // @ts-expect-error Input draft commits remain strings.
  value.toFixed(1);
  // @ts-expect-error The consumer Row payload is preserved.
  row.data.missing;
} };
void [wrongControl, wrongChecked, wrongEvent, raw, vnode, wrongPayload];
const columns: CominsTableColumn<Row>[] = [{ field: 'score', label: 'Score', cell: { components }, header: { components: [header] } }];
const getRowId = (row: Row) => row.id;
</script>
<template><CominsTable :data="data" :columns="columns" :get-row-id="getRowId" /></template>
