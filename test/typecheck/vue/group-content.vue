<script setup lang="ts">
import { h } from 'vue';
import { CominsTable, type CominsTableProps } from '../../../src/vue';
type Row = { id: string; groupId: string; amount: number };
const data: Row[] = [{ id: 'a', groupId: 'product', amount: 42 }];
const getRowId = (row: Row) => row.id;
const grouping: NonNullable<CominsTableProps<Row>['rowGrouping']> = {
  groups: [{ id: 'product', label: 'Product' }],
  getGroupId: group => (group as { id: string }).id,
  getRowGroupId: row => row.groupId,
  aggregations: { amount: 'sum' },
  getGroupRowProps: ({ groupId, groupIndex, isEmpty, rowCount, expanded, aggregateValues }) => {
    const index: number = groupIndex;
    const empty: boolean = isEmpty;
    const count: number = rowCount;
    const open: boolean = expanded;
    const amount: number | null | undefined = aggregateValues.amount;
    return { class: `${groupId}-${index}-${count}-${open}-${amount}`,
      style: { '--comins-table-group-row-background': empty ? '#eee' : '#fff' } };
  },
  renderGroupContent: ({ groupIndex, isEmpty, rowCount }) => h('strong', `${groupIndex + 1}: ${rowCount} / ${isEmpty}`),
};
const badClass: typeof grouping = {
  ...grouping,
  // @ts-expect-error Group class is a finite string, not a number.
  getGroupRowProps: () => ({ class: 42 }),
};
const badStyle: typeof grouping = {
  ...grouping,
  // @ts-expect-error Group style is a CSSProperties object, not a CSS string.
  getGroupRowProps: () => ({ style: 'color: red' }),
};
const badAttribute: typeof grouping = {
  ...grouping,
  // @ts-expect-error Group row props do not expose arbitrary native listeners.
  getGroupRowProps: () => ({ onClick: () => {} }),
};
const badPayload: typeof grouping = {
  ...grouping,
  renderGroupContent: ({ groupIndex, isEmpty }) => {
    // @ts-expect-error Group coordinates retain their numeric type.
    groupIndex.toUpperCase();
    // @ts-expect-error Emptiness is a boolean, not a row data object.
    isEmpty.amount;
    return undefined;
  },
};
void [badClass, badStyle, badAttribute, badPayload];
</script>
<template>
  <CominsTable :data="data" :columns="[{ field: 'amount', label: 'Amount' }]" :get-row-id="getRowId" :row-grouping="grouping" />
</template>
