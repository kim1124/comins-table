<script setup lang="ts">
import { CominsTable, type CominsTableColumn } from '../../../src/vue';
type Link = { value: number; next?: Link };
type Row = { id: string; profile?: { score: number; name: string } | null;
  detail: { amount: number } | { label: string }; tags: string[]; created: Date; link: Link };
const data: Row[] = [{ id: 'a', profile: { score: 42, name: 'Alpha' }, detail: { amount: 5 },
  tags: ['one'], created: new Date(0), link: { value: 1 } }];
const columns: CominsTableColumn<Row>[] = [
  { field: 'id', label: 'ID', cell: { format: ({ value }) => value.toUpperCase() } },
  { field: 'profile.score', label: 'Score', sort: (left, right) => (left ?? 0) - (right ?? 0),
    filter: { kind: 'number', getValue: ({ value }) => { const score: number | undefined = value; return score; } },
    cell: { format: ({ value }) => { const score: number | undefined = value; return score?.toFixed(1); },
      render: ({ value }) => value?.toFixed(0), tooltip: ({ value }) => value?.toFixed(2),
      parseClipboard: ({ text, value }) => { const old: number | undefined = value; return text ? Number(text) : old; },
      props: { copyable: ({ value }) => value !== undefined, class: ({ value }) => value?.toFixed(0) },
    } },
  { field: 'profile.name', label: 'Name', cell: { format: ({ value }) => value?.toUpperCase() } },
  { field: 'detail.amount', label: 'Union amount', cell: { format: ({ value }) => value?.toFixed(0) } },
  { field: 'tags', label: 'Tags', cell: { format: ({ value }) => value.join(',') } },
  { field: 'created', label: 'Created', cell: { format: ({ value }) => value.toISOString() } },
  { field: 'link.next.next.next.value', label: 'Bounded recursive path', cell: { format: ({ value }) => value?.toFixed(0) } },
];
const numeric: CominsTableColumn<Row, number | undefined> = { field: 'profile.score', label: 'Numeric' };
// @ts-expect-error Missing nested paths must remain invalid.
const missing: CominsTableColumn<Row> = { field: 'profile.missing', label: 'Missing' };
// @ts-expect-error Array index traversal is outside the typed object path contract.
const index: CominsTableColumn<Row> = { field: 'tags.0', label: 'Index' };
// @ts-expect-error Array methods must not become nested data fields.
const method: CominsTableColumn<Row> = { field: 'tags.map', label: 'Method' };
// @ts-expect-error Date methods must not become nested data fields.
const dateMethod: CominsTableColumn<Row> = { field: 'created.toISOString', label: 'Method' };
// @ts-expect-error Recursive object paths are bounded to five field segments.
const deep: CominsTableColumn<Row> = { field: 'link.next.next.next.next.value', label: 'Too deep' };
// @ts-expect-error A numeric-only column must not accept a nested string field.
const wrongKind: CominsTableColumn<Row, number | undefined> = { field: 'profile.name', label: 'Wrong kind' };
const wrongValue: CominsTableColumn<Row> = { field: 'profile.score', label: 'Wrong value', cell: { format: ({ value }) => {
  // @ts-expect-error Nullable parent traversal retains undefined.
  const required: number = value;
  // @ts-expect-error A numeric nested value has no string methods.
  value?.toUpperCase();
  return required;
} } };
const wrongParser: NonNullable<Extract<CominsTableColumn<Row>, { field: 'profile.score' }>['cell']> = {
  // @ts-expect-error Nested numeric parsers cannot return strings.
  parseClipboard: () => 'wrong',
};
void [numeric, missing, index, method, dateMethod, deep, wrongKind, wrongValue, wrongParser];
const getRowId = (row: Row) => row.id;
</script>
<template><CominsTable :data="data" :columns="columns" :get-row-id="getRowId" /></template>
