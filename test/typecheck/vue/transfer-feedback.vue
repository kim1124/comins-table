<script setup lang="ts">
import { h } from 'vue';
import { CominsTable, createCominsTableTransferCoordinator, type CominsTableProps } from '../../../src/vue';
type Row = { id: string; name: string };
const data: Row[] = [{ id: 'a', name: 'Alpha' }];
const coordinator = createCominsTableTransferCoordinator<Row>({
  onTransfer: result => { const name: string | undefined = result.source.data[0]?.name; void name; },
  onTransferRejected: rejection => { const reason: 'rejected' = rejection.reason; void reason; },
});
const config: NonNullable<CominsTableProps<Row>['tableTransfer']> = {
  coordinator, scope: 'fixture', tableId: 'source',
  rejectionFeedback: { duration: 2400, renderTooltip: rejection => {
    const reason: 'duplicate-id' = rejection.reason;
    if (rejection.conflict.kind === 'row') {
      const name: string = rejection.conflict.source.row.name;
      return h('strong', `${reason}: ${name}`);
    }
    const name: string | undefined = rejection.conflict.source.rows[0]?.row.name;
    return h('span', `${rejection.conflict.groupId}: ${name}`);
  } },
};
const disabled: typeof config = { ...config, rejectionFeedback: false };
const badDuration: typeof config = { ...config, rejectionFeedback: {
  // @ts-expect-error Feedback duration is numeric.
  duration: 'fast',
} };
const badPayload: typeof config = { ...config, rejectionFeedback: { renderTooltip: rejection => {
  if (rejection.conflict.kind === 'row') {
    // @ts-expect-error The supplied Row name remains a string.
    rejection.conflict.source.row.name.toFixed(2);
    // @ts-expect-error Core conflict payloads do not invent Row fields.
    rejection.conflict.target.row.missing;
  }
  return undefined;
} } };
void [disabled, badDuration, badPayload];
const getRowId = (row: Row) => row.id;
</script>
<template>
  <CominsTable :data="data" :columns="[{ field: 'name', label: 'Name' }]" :get-row-id="getRowId" :table-transfer="config" />
</template>
