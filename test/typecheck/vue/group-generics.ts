import { h } from 'vue';
import { CominsTable, createCominsTableTransferCoordinator, type CominsTableColumn, type CominsTableProps } from '../../../src/vue';

type Row = { id: string; rowName: string; groupId: string };
type Group = { id: string; groupTitle: string; budget: number };
type OtherGroup = { id: string; unrelated: boolean };
type Grouping = NonNullable<CominsTableProps<Row, Group>['rowGrouping']>;
const rows: Row[] = [{ id: 'r', rowName: 'Alpha', groupId: 'g' }];
const groups: Group[] = [{ id: 'g', groupTitle: 'Team', budget: 500 }];
const columns: CominsTableColumn<Row>[] = [{ field: 'rowName', label: 'Name', cell: { format: ({ row, value }) => `${row.data.rowName}: ${value.toUpperCase()}` } }];
const getRowId = (row: Row) => row.id;
const grouping: Grouping = {
  groups,
  getGroupId: group => { const typed: Group = group; return typed.id; },
  getGroupLabel: group => group.groupTitle,
  getGroupRowProps: ({ group, groupIndex, aggregateValues }) => {
    const amount: number = group.budget, index: number = groupIndex;
    const aggregate: number | null | undefined = aggregateValues.budget; void [amount, index, aggregate];
    return { class: group.groupTitle, style: { color: group.budget > 0 ? 'blue' : 'red' } };
  },
  renderGroupContent: ({ group, rowCount }) => h('strong', `${group.groupTitle}: ${group.budget}/${rowCount}`),
  onChangeGroups: next => { const typed: Group[] = next; groups.splice(0, groups.length, ...typed); },
  getRowGroupId: row => row.groupId,
  setRowGroupId: ({ row, toGroupId }) => ({ ...row, groupId: String(toGroupId) }),
};
const coordinator = createCominsTableTransferCoordinator<Row, Group>({
  onTransfer: result => {
    const row: Row | undefined = result.source.data[0], group: Group | undefined = result.target.groups?.[0]; void [row, group];
    if (group) group.budget.toFixed(0);
    if (result.details.kind === 'group') { const id: string | number = result.details.sourceGroupId; void id; }
  },
  onTransferRejected: payload => {
    const legacy: 'rejected' = payload.reason; void legacy;
    if (payload.kind === 'group') { const operation: 'group' | undefined = payload.rejection?.kind; void operation; }
    const conflict = payload.rejection?.conflict;
    if (conflict?.kind === 'group') { const typed: Group = conflict.source.group; typed.groupTitle.toUpperCase(); conflict.target.group.budget.toFixed(1); }
    if (conflict?.kind === 'row') { const typed: Row = conflict.source.row; typed.rowName.toUpperCase(); }
  },
});
const props: CominsTableProps<Row, Group> = { data: rows, columns, getRowId, rowGrouping: grouping,
  tableTransfer: { coordinator, scope: 'groups', tableId: 'source', canTransfer: intent => {
    if (intent.kind === 'group') { const group: Group = intent.group; group.budget.toFixed(1); const data: readonly Row[] = intent.rows; void data; }
    else intent.row.rowName.toUpperCase();
    return true;
  }, resolveConflict: conflict => {
    if (conflict.kind === 'group') conflict.source.group.groupTitle.toUpperCase(); else conflict.target.row.rowName.toUpperCase();
    return 'reject';
  }, rejectionFeedback: { renderTooltip: rejection => rejection.conflict.kind === 'group' ? rejection.conflict.target.group.groupTitle : rejection.conflict.target.row.rowName } },
};
// Render-function callers explicitly retain both row and group generic arguments.
export function renderTypedGroups() { return h(CominsTable<Row, Group>, props); }

// Existing one-argument consumers keep unknown groups and ordinary Row columns.
const legacy: CominsTableProps<Row> = { data: rows, columns, getRowId,
  rowGrouping: { groups, getGroupId: group => typeof group === 'object' && group !== null && 'id' in group && typeof group.id === 'string' ? group.id : '', getRowGroupId: row => row.groupId } };
const legacyCoordinator = createCominsTableTransferCoordinator<Row>({ onTransfer: result => { const untyped: unknown[] | undefined = result.target.groups; void untyped; } });
void [legacy, legacyCoordinator];

// @ts-expect-error Group fields cannot be invented by the label callback.
const badProperty: Grouping['getGroupLabel'] = group => group.missing;
// @ts-expect-error A callback requiring an extra Group field is narrower than the declared group model.
const badNarrowCallback: Grouping['getGroupId'] = (group: Group & { secret: string }) => group.secret;
// @ts-expect-error Row arrays cannot be passed as Group arrays.
const badGroups: Grouping = { ...grouping, groups: rows };
// @ts-expect-error A Group-only callback cannot replace the Row membership callback.
const badMembership: Grouping['getRowGroupId'] = (group: Group) => group.id;
const otherCoordinator = createCominsTableTransferCoordinator<Row, OtherGroup>({ onTransfer: () => undefined });
// @ts-expect-error A coordinator with another Group model cannot enter this Table.
const badCoordinator: NonNullable<CominsTableProps<Row, Group>['tableTransfer']> = { coordinator: otherCoordinator, scope: 'bad', tableId: 'bad' };
void [badProperty, badNarrowCallback, badGroups, badMembership, badCoordinator];
