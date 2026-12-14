<script setup lang="ts">
import { CominsTable, createCominsTableTransferCoordinator, type CominsTableColumn, type CominsTableProps } from '../../../src/vue';
type Row = { id: string | number; name: string; groupId: string | number };
const data: Row[] = [{ id: 0, name: 'Alpha', groupId: 0 }], getRowId = (row: Row) => row.id;
const columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name' }];
function source(groupId: string | number | undefined, tableId: string | undefined) { void [groupId, tableId]; }
const before: NonNullable<CominsTableProps<Row>['onBeforeRowDrag']> = ({ sourceGroupId, sourceTableId }) => { source(sourceGroupId, sourceTableId); };
const coordinator = createCominsTableTransferCoordinator<Row>({ onTransfer: result => {
  const name: string | undefined = result.target.data[0]?.name; void name;
}, onTransferRejected: payload => {
  const legacy: 'rejected' = payload.reason; void legacy;
  if (payload.kind === 'row') { const kind: 'row' | undefined = payload.rejection?.kind; void kind; }
  if (payload.kind === 'group') { const kind: 'group' | undefined = payload.rejection?.kind; void kind; }
  if (payload.rejection) {
    const reason: 'duplicate-id' = payload.rejection.reason; void reason;
    const conflict = payload.rejection.conflict;
    if (conflict.kind === 'row') { const row: Row = conflict.source.row; const index: number = conflict.target.dataIndex; void [row, index];
      // @ts-expect-error Conflict rows retain the application data shape.
      conflict.source.row.missing;
    } else { const groupId: string | number = conflict.source.groupId; const rows: readonly Row[] = conflict.source.rows.map(item => item.row); void [groupId, rows]; }
  }
} });
</script>
<template>
  <CominsTable :data="data" :columns="columns" :get-row-id="getRowId" :on-before-row-drag="before"
    :table-transfer="{ coordinator, scope: 'typed', tableId: 'source' }"
    @row-drag="payload => source(payload.sourceGroupId, payload.sourceTableId)"
    @after-drag-row="payload => source(payload.sourceGroupId, payload.sourceTableId)" />
</template>
