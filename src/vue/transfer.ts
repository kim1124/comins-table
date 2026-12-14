import { Fragment, h, onBeforeUnmount, onMounted, shallowRef, watch, type Ref, type VNodeChild } from 'vue';
import { createTableTransferRegistry, getCrossTableTransferHit, getRegisteredTransferSnapshot } from '../browser/table-transfer';
import { transferCominsGroupBetweenTables, transferCominsRowBetweenTables, type CominsTableTransferConflict, type CominsTableTransferIntent, type CominsTableTransferRejection } from '../core/transfer/policy';
import type { CominsTableProps } from './types';
import type { createVueStateBridge } from './state';
import type { Snapshot, VueTransferOutcome } from './transfer-types';
let nextInstance=0;
export function useVueTransfer<T extends object, TGroup = unknown>(props:CominsTableProps<T, TGroup>,bridge:ReturnType<typeof createVueStateBridge<T, TGroup>>,root:Ref<HTMLElement|undefined>,viewport:Ref<HTMLElement|undefined>){
  const instanceId=`comins-vue-table-${++nextInstance}`;
  const feedback = shallowRef<{ content: VNodeChild; x: number; y: number }>();
  let feedbackTarget: HTMLElement | null = null;
  let feedbackTimer: ReturnType<typeof setTimeout> | undefined;
  function clearFeedback() {
    if (feedbackTimer !== undefined) clearTimeout(feedbackTimer);
    feedbackTimer = undefined;
    feedbackTarget?.removeAttribute('data-comins-transfer-rejected');
    feedbackTarget = null;
    feedback.value = undefined;
  }
  function showFeedback(rejection: CominsTableTransferRejection<T, TGroup>, target: Snapshot<T, TGroup>, x: number, y: number) {
    const options = target.config.rejectionFeedback;
    if (options === false) return;
    clearFeedback();
    const id = rejection.conflict.kind === 'group' ? rejection.conflict.groupId : rejection.conflict.rowId;
    const content = options?.renderTooltip?.(rejection) ?? h(Fragment, [
      h('strong', 'Duplicate ID'), h('span', `The ID "${String(id)}" already exists.`),
    ]);
    const requested = options?.duration ?? 1800;
    const duration = Number.isFinite(requested) ? Math.max(500, Math.min(10000, requested)) : 1800;
    target.root?.setAttribute('data-comins-transfer-rejected', 'true');
    feedbackTarget = target.root;
    feedback.value = { content, x, y };
    feedbackTimer = setTimeout(clearFeedback, duration);
  }
  let release=()=>{},mounted=false;
  const snapshot=():Snapshot<T, TGroup>|null=>{const config=props.tableTransfer;if(!config)return null;const group=props.rowGrouping;return {config,instanceId,root:root.value??null,viewport:viewport.value??null,endpoint:{tableId:config.tableId,data:bridge.state.value.rows,getRowId:props.getRowId,groups:group?.groups,getGroupId:group?.getGroupId,getRowGroupId:group?.getRowGroupId,setRowGroupId:group?.setRowGroupId}};};
  const register=()=>{release();const config=props.tableTransfer;if(mounted&&config)release=config.coordinator.registry.register(config.scope,config.tableId,{getSnapshot:snapshot});};
  onMounted(()=>{mounted=true;register();});watch(()=>props.tableTransfer,register);onBeforeUnmount(()=>{mounted=false;release();clearFeedback();});
  function transfer(x: number, y: number, sourceRowId: string | number, group = false): VueTransferOutcome {
    const source = snapshot();
    if (!source?.root) return false;
    const { config } = source;
    const hit = getCrossTableTransferHit<Snapshot<T, TGroup>>({
      sourceTableId: config.tableId, scope: config.scope, instanceId, root: source.root,
      clientX: x, clientY: y, document: source.root.ownerDocument,
      getSnapshot: tableId => getRegisteredTransferSnapshot<Snapshot<T, TGroup>>(
        config.coordinator.registry, config.coordinator, config.scope, tableId),
    });
    if (!hit) return false;
    const target = hit.snapshot;
    let rejectedConflict: CominsTableTransferConflict<T, TGroup> | undefined;
    const resolveConflict = (conflict: CominsTableTransferConflict<T, TGroup>) => {
      const policy = target.config.resolveConflict?.(conflict) ?? config.resolveConflict?.(conflict);
      if (policy !== 'overwrite' && rejectedConflict === undefined) rejectedConflict = conflict;
      return policy;
    };
    const showRejection = <TKind extends 'row' | 'group'>(kind: TKind): (CominsTableTransferRejection<T, TGroup> & { kind: TKind }) | undefined => {
      if (!rejectedConflict) return;
      const rejection: CominsTableTransferRejection<T, TGroup> & { kind: TKind } = Object.freeze({ conflict: rejectedConflict, kind, reason: 'duplicate-id',
        sourceTableId: config.tableId, targetTableId: target.config.tableId });
      showFeedback(rejection, target, x, y);
      return rejection;
    };
    const groupElement = hit.element.closest<HTMLElement>('tr[data-comins-group-index]');
    const targetGroup = groupElement ? target.endpoint.groups?.[Number(groupElement.dataset.cominsGroupIndex)] : undefined;
    const outcome = (moved: boolean, reason: 'drop' | 'invalid-target' | 'duplicate-id',
      rowId?: string | number, groupId?: string | number, dataIndex?: number): VueTransferOutcome => ({
      moved, reason, target: { tableId: target.config.tableId, rowId, groupId, dataIndex, valid: moved },
    });
    if (group) {
      const sourceGroup = source.endpoint.groups?.find(item => source.endpoint.getGroupId?.(item) === sourceRowId);
      if (sourceGroup === undefined) return outcome(false, 'invalid-target');
      const intent: CominsTableTransferIntent<T, TGroup> = {
        kind: 'group', group: sourceGroup,
        rows: source.endpoint.data.filter((row, index) => source.endpoint.getRowGroupId?.(row, index) === sourceRowId),
        sourceGroupId: sourceRowId, sourceTableId: config.tableId, targetTableId: target.config.tableId,
        targetGroupId: targetGroup !== undefined ? target.endpoint.getGroupId?.(targetGroup) : undefined,
      };
      if (config.canTransfer?.(intent) === false || target.config.canTransfer?.(intent) === false) {
        return outcome(false, 'invalid-target', undefined, intent.targetGroupId);
      }
      const result = transferCominsGroupBetweenTables({
        source: source.endpoint, target: target.endpoint, sourceGroupId: sourceRowId,
        targetGroupId: intent.targetGroupId,
        resolveConflict,
      });
      if (result) config.coordinator.options.onTransfer(result);
      else {
        const rejection = showRejection('group');
        config.coordinator.options.onTransferRejected?.({
          sourceTableId: config.tableId, targetTableId: target.config.tableId, reason: 'rejected', kind: 'group',
          ...(rejection ? { rejection } : {}),
        });
      }
      return outcome(Boolean(result), result ? 'drop' : rejectedConflict ? 'duplicate-id' : 'invalid-target', undefined, intent.targetGroupId);
    }
    const sourceRow = bridge.state.value.rows[bridge.state.value.rowIds.indexOf(sourceRowId)];
    if (!sourceRow) return outcome(false, 'invalid-target');
    const element = hit.element.closest<HTMLElement>('tr[data-comins-row-data-index]');
    const index = Number(element?.dataset.cominsRowDataIndex);
    const targetRow = Number.isInteger(index) && index >= 0 ? target.endpoint.data[index] : undefined;
    const targetRowId = targetRow ? target.endpoint.getRowId(targetRow, index) : undefined;
    const targetGroupId = targetGroup !== undefined ? target.endpoint.getGroupId?.(targetGroup)
      : targetRow && target.endpoint.getRowGroupId ? target.endpoint.getRowGroupId(targetRow, index) : undefined;
    const intent: CominsTableTransferIntent<T, TGroup> = {
      kind: 'row', row: sourceRow, sourceRowId, sourceTableId: config.tableId,
      targetTableId: target.config.tableId, targetRowId, targetGroupId,
    };
    if (config.canTransfer?.(intent) === false || target.config.canTransfer?.(intent) === false) {
      return outcome(false, 'invalid-target', targetRowId, targetGroupId, index);
    }
    const result = transferCominsRowBetweenTables({
      source: source.endpoint, target: target.endpoint, sourceRowId, targetRowId, targetGroupId,
      resolveConflict,
    });
    if (result) config.coordinator.options.onTransfer(result);
    else {
      const rejection = showRejection('row');
      config.coordinator.options.onTransferRejected?.({
        sourceTableId: config.tableId, targetTableId: target.config.tableId, reason: 'rejected', kind: 'row',
        ...(rejection ? { rejection } : {}),
      });
    }
    return outcome(Boolean(result), result ? 'drop' : rejectedConflict ? 'duplicate-id' : 'invalid-target',
      targetRowId, targetGroupId, index);
  }
  return {instanceId,transfer,feedback};
}
