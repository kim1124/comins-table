import type { createTableTransferRegistry } from '../browser/table-transfer';
import type { VNodeChild } from 'vue';
import type { CominsTableTransferEndpoint, CominsTableTransferIntent, CominsTableTransferResult, CominsTableTransferConflictResolver, CominsTableTransferRejection } from '../core/transfer/policy';
import type { VueRowDragTarget } from './feature-types';
/** false means no foreign hit; a handled hit may still reject the move. */
export type VueTransferOutcome = false | { moved: boolean; target: VueRowDragTarget; reason: 'drop' | 'invalid-target' | 'duplicate-id' };
export type VueTransferConfig<T extends object, TGroup = unknown>={coordinator:VueTransferCoordinator<T, TGroup>;scope:string;tableId:string;canTransfer?:(intent:CominsTableTransferIntent<T,TGroup>)=>boolean;resolveConflict?:CominsTableTransferConflictResolver<T,TGroup>;rejectionFeedback?:false|{duration?:number;renderTooltip?:(rejection:CominsTableTransferRejection<T,TGroup>)=>VNodeChild}};
export type Snapshot<T extends object, TGroup = unknown>={config:VueTransferConfig<T, TGroup>;endpoint:CominsTableTransferEndpoint<T,TGroup>;instanceId:string;root:HTMLElement|null;viewport:HTMLElement|null};
type VueTransferRejection<T extends object, TGroup = unknown> = {
  sourceTableId: string; targetTableId: string; reason: 'rejected';
} & (
  | { kind: 'row'; rejection?: CominsTableTransferRejection<T, TGroup> & { kind: 'row' } }
  | { kind: 'group'; rejection?: CominsTableTransferRejection<T, TGroup> & { kind: 'group' } }
);
export interface VueTransferCoordinator<T extends object, TGroup = unknown> {registry:ReturnType<typeof createTableTransferRegistry<Snapshot<T, TGroup>>>;options:{onTransfer:(result:CominsTableTransferResult<T,TGroup>)=>void;onTransferRejected?:(rejection:VueTransferRejection<T, TGroup>)=>void}}
