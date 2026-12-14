import { computed, createApp, h, ref, shallowRef } from 'vue';
import { CominsTable, createCominsTableTransferCoordinator, type CominsTableColumn, type CominsTableProps } from '../../src/vue';
import '../../styles.css';
type Row = { id: string | number; name: string; groupId: string | number };
type Source = Parameters<NonNullable<CominsTableProps<Row>['onBeforeRowDrag']>>[0];
const columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name', sort: true, width: 240 }];
const getRowId = (row: Row) => row.id;
const pair = shallowRef({ source: [{ id: 'keep', name: 'Zulu keep', groupId: 0 }, { id: 0, name: 'Alpha source', groupId: 0 }] as Row[],
  target: [{ id: 0, name: 'Target duplicate', groupId: 0 }, { id: '0', name: 'Target string', groupId: 0 }] as Row[] });
const grouped = ref(false), veto = ref(false), overwrite = ref(false);
const before = ref<object[]>([]), progress = ref<object[]>([]), after = ref<object[]>([]), rejected = ref<object[]>([]), results = ref<object[]>([]);
function metadata(payload: Pick<Source, 'row' | 'sourceGroupId' | 'sourceTableId'>) {
  return { row: { id: payload.row.id, dataIndex: payload.row.dataIndex, index: payload.row.index },
    sourceGroupId: payload.sourceGroupId ?? null, sourceTableId: payload.sourceTableId ?? null };
}
const coordinator = createCominsTableTransferCoordinator<Row>({ onTransfer: result => {
  results.value = [...results.value, result]; pair.value = { source: result.source.data, target: result.target.data };
}, onTransferRejected: payload => { rejected.value = [...rejected.value, payload]; } });
const grouping = { groups: [{ id: 0 }], getGroupId: (group: { id: string | number }) => group.id,
  getGroupLabel: () => 'Shared group', getRowGroupId: (row: Row) => row.groupId,
  setRowGroupId: ({ row, toGroupId }: { row: Row; toGroupId: string | number }) => ({ ...row, groupId: toGroupId }), groupDraggable: true };
const sourceProps = computed<CominsTableProps<Row>>(() => ({ data: pair.value.source, columns, getRowId,
  rowProps: { draggable: true }, ...(grouped.value ? { rowGrouping: grouping } : {}),
  onBeforeRowDrag: payload => { before.value = [...before.value, metadata(payload)]; },
  tableTransfer: { coordinator, scope: 'payload-browser', tableId: '__proto__', rejectionFeedback: false },
}));
const targetProps = computed<CominsTableProps<Row>>(() => ({ data: pair.value.target, columns, getRowId,
  ...(grouped.value ? { rowGrouping: grouping } : {}),
  tableTransfer: { coordinator, scope: 'payload-browser', tableId: 'constructor', rejectionFeedback: false,
    canTransfer: () => !veto.value, resolveConflict: () => overwrite.value ? 'overwrite' : 'reject' },
}));
createApp({ render: () => h('section', { 'data-testid': 'transfer-payload-fixture' }, [
  h('button', { onClick: () => { veto.value = true; } }, 'Veto transfer'),
  h('button', { onClick: () => { veto.value = false; } }, 'Allow transfer'),
  h('button', { onClick: () => { overwrite.value = true; } }, 'Overwrite duplicate'),
  h('button', { onClick: () => { grouped.value = true; } }, 'Use grouped transfer'),
  h('div', { style: { display: 'flex', gap: '40px', width: '680px' } }, [
    h('div', { 'data-testid': 'payload-source', style: { width: '300px' } }, [h(CominsTable<Row>, { ...sourceProps.value,
      onRowDrag: (payload: Source) => { progress.value = [...progress.value, metadata(payload)]; },
      onAfterDragRow: (payload: Omit<Source, 'event'> & { result: string; reason: string; event: Event | null; target?: object }) => { after.value = [...after.value, { ...metadata(payload), result: payload.result, reason: payload.reason, target: payload.target }]; },
    })]),
    h('div', { 'data-testid': 'payload-target', style: { width: '300px' } }, [h(CominsTable<Row>, targetProps.value)]),
  ]),
  h('output', { 'data-testid': 'transfer-payload-state' }, JSON.stringify({ before: before.value, progress: progress.value, after: after.value, rejected: rejected.value, results: results.value,
    source: pair.value.source, target: pair.value.target })),
]) }).mount('#transfer-payload-root');
