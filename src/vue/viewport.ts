import { computed, onScopeDispose, ref, shallowRef, watch, type Ref, type ShallowRef, type ComputedRef } from 'vue';
import { createCominsViewportData, reduceCominsViewportData, type CominsViewportData, type CominsViewportRange } from '../core/viewport/data';
import { planViewportRequests, type CoreActiveViewportRequest } from '../core/viewport/requests';
import { createViewportRequestExecutor, runViewportRequest, type CominsViewportRequest } from '../browser/viewport-requests';
let requestNumber=0;
export type VueViewportConfig<T> = { data: CominsViewportData<T>; indices: readonly number[]; onRequest: (request:CominsViewportRequest)=>void|Promise<void>; onChangeData:(data:CominsViewportData<T>)=>void; maxConcurrentRequests?:number };
export function useVueViewportRequests<T>(getConfig:()=>VueViewportConfig<T>|undefined,range:Ref<CominsViewportRange>){
  const active=new Map<number,CoreActiveViewportRequest>(),retryStarts=new Set<number>(),revision=ref(0);
  let executor:ReturnType<typeof createViewportRequestExecutor>|undefined;
  const reset=()=>{executor?.dispose();active.clear();retryStarts.clear();executor=createViewportRequestExecutor({onRequest:request=>getConfig()?.onRequest(request),onSettled:id=>{const entry=[...active.values()].find(entry=>entry.request.requestId===id);if(entry){entry.done=true;revision.value++;}}});};
  watch([()=>getConfig()?.data.revision,()=>getConfig()?.data.rowCount,()=>getConfig()?.data.blockSize],reset,{immediate:true});
  watch(()=>[getConfig()?.data,range.value.startIndex,range.value.endIndex,revision.value] as const,()=>{
    const config=getConfig();if(!config || !executor)return;
    const data=config.data,retained=reduceCominsViewportData(data,{type:'retain',range:range.value});if(retained!==data)config.onChangeData(retained);
    const plan=planViewportRequests({data,range:range.value,active:[...active.values()],retryStarts:[...retryStarts],maxConcurrent:config.maxConcurrentRequests});
    for(const [index,entry]of active){if(plan.cancelRequestIds.includes(entry.request.requestId)){executor.cancel(entry.request.requestId);active.delete(index);}else if(plan.releaseRequestIds.includes(entry.request.requestId)){executor.release(entry.request.requestId);active.delete(index);}}
    for(const index of plan.consumedRetryStarts)retryStarts.delete(index);
    for(const block of plan.startRanges){const request={...block,revision:data.revision,requestId:`comins-vue-viewport-${++requestNumber}`,retainRange:range.value};active.set(block.startIndex,{request,done:false});executor.start(request);}
  },{immediate:true,flush:'post'});
  onScopeDispose(()=>{executor?.dispose();active.clear();retryStarts.clear();});
  return (index:number)=>{const config=getConfig();if(config){retryStarts.add(Math.floor(index/config.data.blockSize)*config.data.blockSize);revision.value++;}};
}
export type VueViewportController<T>={data:ShallowRef<CominsViewportData<T>>;tableProps:ComputedRef<{data:T[];virtualized:true;getRowId:(row:T,index:number)=>string|number;viewportDatasource:VueViewportConfig<T>}>};
/** Consumer-owned sparse snapshot. Changing queryKey aborts the Table's old requests. */
export function useCominsViewport<T extends object>(getOptions:()=>{rowCount:number;queryKey:string|number;getRows:(request:CominsViewportRequest)=>readonly T[]|Promise<readonly T[]>;getRowId:(row:T,index:number)=>string|number;blockSize?:number;cacheSize?:number;maxConcurrentRequests?:number;onEdit?:(changes:readonly import('../core/viewport/data').CominsViewportPatch<T>[])=>void}):VueViewportController<T>{
  const data=shallowRef(createCominsViewportData<T>({revision:getOptions().queryKey,rowCount:getOptions().rowCount,blockSize:getOptions().blockSize,cacheSize:getOptions().cacheSize}));
  let disposed=false;
  watch(()=>[getOptions().queryKey,getOptions().rowCount,getOptions().blockSize,getOptions().cacheSize],()=>{const options=getOptions();data.value=createCominsViewportData({revision:options.queryKey,rowCount:options.rowCount,blockSize:options.blockSize,cacheSize:options.cacheSize});});
  onScopeDispose(()=>{disposed=true;});
  const loaded=computed(()=>{const rows:T[]=[],indices:number[]=[];for(const block of data.value.blocks)for(const [offset,row]of block.rows.entries()){rows.push(row);indices.push(block.startIndex+offset);}return {rows,indices};});
  const onRequest=async(request:CominsViewportRequest)=>{const snapshot=data.value;if(request.revision!==snapshot.revision)return;await runViewportRequest({request,getRows:request=>getOptions().getRows(request),dispatch:event=>{if(!disposed && data.value.revision===snapshot.revision && (!request.signal.aborted || event.type==='cancel'))data.value=reduceCominsViewportData(data.value,event);}});};
  const change=(next:CominsViewportData<T>)=>{if(next.revision!==data.value.revision)return;if(next.changes.length)getOptions().onEdit?.(next.changes);data.value=next;};
  const tableProps=computed(()=>({data:loaded.value.rows,virtualized:true as const,getRowId:(row:T,index:number)=>getOptions().getRowId(row,loaded.value.indices[index]!),viewportDatasource:{data:data.value,indices:loaded.value.indices,onRequest,onChangeData:change,maxConcurrentRequests:getOptions().maxConcurrentRequests} satisfies VueViewportConfig<T>}));
  return {data,tableProps};
}
