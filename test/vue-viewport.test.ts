import { effectScope, nextTick, shallowReactive, shallowRef } from 'vue';
import { expect, it } from 'vitest';
import { useVueViewportRequests, useCominsViewport } from '../src/vue/viewport';
it('keeps sparse consumer state, ignores stale query results and preserves native abort signals', async()=>{
  const pending:Array<(rows:{id:number}[])=>void>=[];
  const options=shallowReactive({rowCount:1000000,queryKey:1,blockSize:2,getRowId:(row:{id:number})=>row.id,getRows:()=>new Promise<{id:number}[]>(resolve=>pending.push(resolve))});
  const scope=effectScope(),viewport=scope.run(()=>useCominsViewport(()=>options))!;
  const controller=new AbortController();
  const first=viewport.tableProps.value.viewportDatasource.onRequest({revision:1,requestId:'one',startIndex:0,endIndex:2,retainRange:{startIndex:0,endIndex:2},signal:controller.signal});
  expect(viewport.data.value.requests).toHaveLength(1);
  options.queryKey=2;await nextTick();pending[0]!([{id:1},{id:2}]);await first;
  expect(viewport.data.value.blocks).toHaveLength(0);
  const second=viewport.tableProps.value.viewportDatasource.onRequest({revision:2,requestId:'two',startIndex:0,endIndex:2,retainRange:{startIndex:0,endIndex:2},signal:controller.signal});
  pending[1]!([{id:3},{id:4}]);await second;
  expect(viewport.tableProps.value.data).toEqual([{id:3},{id:4}]);expect(viewport.data.value.rowCount).toBe(1000000);expect(viewport.data.value.blocks).toHaveLength(1);
  scope.stop();
});

it('retains an active executor when the consumer acknowledges a request with a new snapshot', async()=>{
  const scope=effectScope();
  let resolveRows:((rows:{id:number}[])=>void)|undefined;
  const options={rowCount:2,queryKey:1,blockSize:2,getRowId:(row:{id:number})=>row.id,getRows:()=>new Promise<{id:number}[]>(resolve=>{resolveRows=resolve;})};
  const viewport=scope.run(()=>useCominsViewport(()=>options))!;
  const range=shallowRef({startIndex:0,endIndex:2});
  scope.run(()=>useVueViewportRequests(()=>viewport.tableProps.value.viewportDatasource,range));
  await nextTick();await Promise.resolve();await nextTick();
  expect(viewport.data.value.requests).toHaveLength(1);
  resolveRows!([{id:1},{id:2}]);await Promise.resolve();await nextTick();await Promise.resolve();await nextTick();
  expect(viewport.data.value.blocks).toHaveLength(1);
  scope.stop();
});
