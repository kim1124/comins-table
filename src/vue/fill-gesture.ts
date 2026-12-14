import { onBeforeUnmount, shallowRef, watch, type Ref } from 'vue';
import { applyCominsDragScroll, captureCominsPointer, registerCominsPointerListeners, startCominsPointerFrames } from '../browser/pointer';
import { getCominsDragAutoScrollVelocity, getCoreCellBounds, resolveCoreFillTarget } from '../core/selection/navigation';
import type { CominsCellAddress, CominsCellRange, CominsRowId } from '../model';
import type { CominsTableProps } from './types';
import type { createVueStateBridge } from './state';
/** The gesture belongs to the Table, so a windowed source cell may unmount while dragging. */
export function useVueFillGesture<T extends object, TGroup = unknown>(props:CominsTableProps<T, TGroup>,bridge:ReturnType<typeof createVueStateBridge<T, TGroup>>,viewport:Ref<HTMLElement|undefined>,addressAtPoint:(x:number,y:number)=>CominsCellAddress|null){
  let stop=()=>{},suppressClick=false;
  const preview = shallowRef<CominsCellRange | null>(null);
  let previewBox: ReturnType<typeof getCoreCellBounds> = null;
  let rowPositions = new Map<CominsRowId, number>(), columnPositions = new Map<string, number>();
  function isPreview(address: CominsCellAddress) {
    if (!preview.value || !previewBox) return false;
    const row = rowPositions.get(address.rowId) ?? -1, column = columnPositions.get(address.columnId) ?? -1;
    return row >= previewBox.top && row <= previewBox.bottom && column >= previewBox.left && column <= previewBox.right;
  }
  function begin(event:PointerEvent,source:CominsCellRange){
    if(event.button!==0||!props.fillHandle||!props.cellSelection||props.loading||props.loadingMore)return;
    event.preventDefault();stop();suppressClick=false;
    const rows=bridge.getRows().map(row=>row.rowId),columns=bridge.state.value.columnOrder.filter(id=>!bridge.state.value.columnState[id]?.hidden),release=captureCominsPointer(event.currentTarget as HTMLElement,event.pointerId);
    rowPositions = new Map(rows.map((id, index) => [id, index]));
    columnPositions = new Map(columns.map((id, index) => [id, index]));
    let target:CominsCellRange|null=null,x=event.clientX,y=event.clientY,moved=false,lastTime=0;
    const update=()=>{const rect=viewport.value?.getBoundingClientRect();target=resolveCoreFillTarget({source,address:addressAtPoint(rect?Math.max(rect.left+1,Math.min(rect.right-1,x)):x,rect?Math.max(rect.top+1,Math.min(rect.bottom-1,y)):y),rowIds:rows,columnIds:columns});previewBox=target?getCoreCellBounds(target,rows,columns):null;preview.value=target;};
    const frames=typeof requestAnimationFrame==='function'?startCominsPointerFrames(time=>{if(moved&&viewport.value){const rect=viewport.value.getBoundingClientRect(),delta=lastTime?time-lastTime:16;applyCominsDragScroll(viewport.value,{top:rect.top,bottom:rect.bottom,clientY:y,deltaMs:delta});const horizontal=getCominsDragAutoScrollVelocity({top:rect.left,bottom:rect.right,clientY:x});if(horizontal)viewport.value.scrollLeft+=horizontal*Math.min(delta,32)/1000;update();}lastTime=time;}):()=>{};
    const remove=registerCominsPointerListeners({move:next=>{if(next.pointerId!==event.pointerId)return;x=next.clientX;y=next.clientY;moved ||= Math.hypot(x-event.clientX,y-event.clientY)>=4;if(moved){suppressClick=true;update();}},up:next=>{if(next.pointerId!==event.pointerId)return;const to=moved?target:null;stop();if(to)bridge.fill(source,to);},cancel:()=>stop(),blur:()=>stop(),key:event=>{if(event.key==='Escape'){event.preventDefault();stop();suppressClick=false;}},keyCapture:true});
    stop=()=>{frames();remove();release();preview.value=null;previewBox=null;stop=()=>{};};
  }
  watch(()=>[props.data,props.columns,props.pagination,props.columnFiltering,props.fillHandle,props.cellSelection,props.loading,props.loadingMore,bridge.state.value.selection,bridge.state.value.sortModel],()=>stop());
  onBeforeUnmount(()=>stop());return {begin,preview,isPreview,consumeClick:()=>{const value=suppressClick;suppressClick=false;return value;}};
}
