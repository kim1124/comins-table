<script setup lang="ts">
import { computed, h, onBeforeUnmount, ref, shallowRef } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import { createCominsTableTransferCoordinator } from '../../src/vue/transfer-coordinator';
import { useCominsViewport } from '../../src/vue/viewport';
import { createCominsTreeExportOptions, createCominsGroupedExportOptions, exportCominsRowsToCsv, exportCominsRowsToJson, importCominsRowsFromCsv } from '../../src/core';
import type { CominsTableColumn, CominsTableProps, CominsTableRef } from '../../src/vue/types';
import type { CominsColumnFilterRule } from '../../src/core/rows/filtering';
import type { CominsTreeNode } from '../../src/tree';
import { createExampleRows, type PersonRow } from '../src/fixtures/people';
import type { PlaygroundLocale } from '../src/i18n/types';
import FeatureSample from './FeatureSample.vue';
import { dataExamples } from './data-examples';
const props = defineProps<{ featureId: keyof typeof dataExamples; locale: PlaygroundLocale }>();
const text = (ko:string,en:string)=>props.locale==='ko'?ko:en;
type Row=PersonRow;
const cards = computed(()=>dataExamples[props.featureId].filter(card=>card.id!=='column-filtering-virtual'||new URLSearchParams(window.location.search).get('fixture')==='large'));
const initial=(id:string)=>props.featureId==='lazy-load'?[]:createExampleRows(id.includes('virtual')?(props.featureId==='tree-grid'?10000:100000):props.featureId==='pagination'?100:30);
const data=shallowRef<Record<string,Row[]>>(Object.fromEntries(cards.value.map(card=>[card.id,initial(card.id)])));
const expanded=ref<Record<string,(string|number)[]>>({}),pages=ref<Record<string,number>>({}),filters=ref<Record<string,CominsColumnFilterRule[]>>({}),auto=ref(false),grown=ref(false),fail=ref(false),query=ref(0),log=ref(''),commits=ref(0);
const tables:Record<string,CominsTableRef<Row>>={};
const nodes=shallowRef<Record<string,CominsTreeNode<Row>[]>>(Object.fromEntries(cards.value.map(card=>{const source=createExampleRows(card.id.includes('virtual')?10000:6);return[card.id,[{item:source[0]!,children:source.slice(1).map(item=>({item}))}]];})));
const groups=[{id:'Owner',label:'Owner'},{id:'Viewer',label:'Viewer'},{id:'Editor',label:'Editor'},{id:'Empty',label:'Empty'}];
type Group = (typeof groups)[number];
const groupData=shallowRef<Record<string,typeof groups>>({});
const conflictPolicy=ref<'reject'|'overwrite'>('reject');
const groupIds=ref<Record<string,(string|number)[]>>({});
const getRowId=(row:Row)=>row.id;
const commonColumns:CominsTableColumn<Row>[]=[{field:'name',label:'name',width:200,sort:true,filter:{kind:'text'}},{field:'age',label:'age',width:140,sort:true,filter:{kind:'number'},cell:{parseClipboard:({text})=>{const number=Number(text);if(!text.trim()||!Number.isFinite(number))throw new Error('age: enter a finite number');return number;},validateFill:({value})=>typeof value==='number'&&Number.isFinite(value)}},{field:'role',label:'role',width:180,filter:{kind:'text'}},{field:'locked',label:'locked',width:180,cell:{props:{pasteable:false}}}];
const baseColumns=computed<CominsTableColumn<Row>[]>(()=>props.featureId==='tree-grid'?commonColumns.map(column=>column.field==='name'&&cards.value.some(card=>card.id.includes('renderer'))?{...column}:column):commonColumns);
function patch(id:string,rows:Row[]){data.value={...data.value,[id]:rows};commits.value++;}
const appRequests=new Map<string,AbortController>();
onBeforeUnmount(()=>{for(const request of appRequests.values())request.abort();appRequests.clear();});
function reset(id:string){appRequests.get(id)?.abort();appRequests.delete(id);patch(id,initial(id));expanded.value={...expanded.value,[id]:[]};filters.value={...filters.value,[id]:[]};pages.value={...pages.value,[id]:0};tables[id]?.clearSort();tables[id]?.setSelectedRows([]);log.value='';}
const pending=ref<Record<string,boolean>>({});
const loaders:Record<string,(request:{offset:number;limit:number;signal:AbortSignal})=>Promise<void>>={};
for(const card of cards.value)loaders[card.id]=async({offset,limit,signal})=>{pending.value={...pending.value,[card.id]:true};try{await new Promise(resolve=>setTimeout(resolve,40));if(signal.aborted)return;if(fail.value)throw new Error('Example request failed');const rows=createExampleRows(Math.min(120,offset+limit)).slice(offset);patch(card.id,[...data.value[card.id]!,...rows]);}finally{pending.value={...pending.value,[card.id]:false};}};
const viewport=useCominsViewport<Row>(()=>({rowCount:1000000,queryKey:query.value,getRowId,blockSize:100,cacheSize:8,getRows:async request=>{await new Promise(resolve=>setTimeout(resolve,30));if(fail.value)throw new Error('Example request failed');return Array.from({length:request.endIndex-request.startIndex},(_,offset)=>{const index=request.startIndex+offset;return {id:`viewport-${index}`,name:`Row ${index}`,age:index,role:'Owner',locked:grown.value?'Long content '.repeat(30):'Content'};});}}));
function grouping(id:string){const currentGroups=groupData.value[id]??groups;return {groups:currentGroups,groupDraggable:true,onChangeGroups:(next:Group[])=>{groupData.value={...groupData.value,[id]:next};},getGroupId:(group:Group)=>group.id,getGroupLabel:(group:Group)=>group.label,getRowGroupId:(row:Row)=>row.role,expandedGroupIds:groupIds.value[id]??currentGroups.map(group=>group.id),onChangeExpandedGroupIds:(ids:(string|number)[])=>{groupIds.value={...groupIds.value,[id]:ids};},aggregations:{age:'sum' as const},setRowGroupId:({row,toGroupId}:{row:Row;toGroupId:string|number})=>({...row,role:String(toGroupId)}),renderGroupContent:({groupId,aggregateValues}:{groupId:string|number;aggregateValues:Readonly<Record<string,number|null>>})=>h('strong',`${groupId} sum:${aggregateValues.age}`)};}
function tableOptions(id: string): CominsTableProps<Row, Group> {
  const feature = props.featureId;
  const value: Pick<CominsTableProps<Row, Group>, 'data' | 'columns' | 'getRowId' | 'body' | 'theme' | 'virtualized' | 'rowProps' | 'clipboard' | 'clipboardPaste' | 'fillHandle'> = {
    data: data.value[id]!, columns: baseColumns.value, getRowId, body: { height: 360 }, theme: { density: 'compact' },
    virtualized: id.includes('virtual') || feature === 'visual-fill-handle',
    rowProps: { draggable: feature === 'row-grouping', disabled: feature === 'visual-fill-handle' ? (_row, index) => index === 4 : undefined },
    clipboard: true, clipboardPaste: feature === 'visual-fill-handle', fillHandle: feature === 'visual-fill-handle',
  };
  const detail: Pick<CominsTableProps<Row, Group>, 'expandedRowIds' | 'renderRowDetail' | 'rowDetailHeight' | 'virtualized'> =
    feature === 'row-expand' || id === 'row-grouping-nested' ? {
      expandedRowIds: expanded.value[id] ?? [], virtualized: true,
      renderRowDetail: ({ row }) => h('div', { style: { padding: '16px' }, 'data-testid': `detail-${row.id}` }, [
        h('strong', `Detail ${row.data.name}`), h('button', { onClick: () => { grown.value = !grown.value; } }, 'Grow detail'),
        grown.value ? h('p', 'Content '.repeat(200)) : 'Detail content',
      ]),
      rowDetailHeight: id.includes('auto') ? () => 'auto' : id.includes('tall') ? 720 : 240,
    } : {};
  // 모드별 완성 객체를 반환해 금지된 중간 상태를 공개 Props로 만들지 않는다.
  if (feature === 'pagination') return { ...value, pagination: { pageIndex: pages.value[id] ?? 0, pageSize: 30 } };
  if (feature === 'summary-row') {
    const summary: NonNullable<CominsTableProps<Row, Group>['summary']> = { label: 'Total', columns: {
      name: id.includes('colspan') ? { aggregate: 'count', colSpan: 2 } : 'count',
      age: id.includes('format') ? { aggregate: 'avg', format: ({ value }) => `${Number(value).toFixed(1)} years` }
        : id.includes('style') ? { aggregate: 'sum', class: 'vue-summary-accent', style: { color: 'teal' } } : 'sum', role: 'count',
    } };
    return { ...value, summary };
  }
  if (feature === 'column-filtering') return {
    ...value, rowProps: { disabled: value.rowProps?.disabled },
    columnFiltering: { model: filters.value[id] ?? [], onChangeModel: model => { filters.value = { ...filters.value, [id]: model }; } },
    ...(id === 'column-filtering-grouping' ? { rowGrouping: grouping(id) } : {}),
  };
  if (feature === 'row-grouping') return { ...value, ...detail, rowGrouping: grouping(id) };
  if (feature === 'tree-grid') {
    let treeColumns = baseColumns.value;
    if (id.includes('renderer')) treeColumns = [{ field: 'name', label: 'name', cell: { render: ({ value }) => h('strong', `Vue ${value}`) } }, ...commonColumns.slice(1)];
    if (id.includes('components')) treeColumns = [{ field: 'name', label: 'name', cell: { components: [{ type: 'button',
      props: ({ value }) => ({ children: String(value) }), onClick: ({ row }) => { log.value = row.id + ''; } }] } }, ...commonColumns.slice(1)];
    return { ...value, data: [], columns: treeColumns, tree: { nodes: nodes.value[id]!, defaultExpandAll: false },
      rowProps: { class: id.includes('style') ? 'vue-tree-styled' : undefined } };
  }
  if (feature === 'infinite-scroll') return {
    ...value, infiniteScroll: true, hasMoreRows: data.value[id]!.length < 120, loadingMore: pending.value[id],
    onLoadMore: () => {
      const controller = new AbortController(); appRequests.set(id, controller);
      void loaders[id]!({ offset: data.value[id]!.length, limit: 30, signal: controller.signal })
        .catch(error => { log.value = String(error); }).finally(() => { if (appRequests.get(id) === controller) appRequests.delete(id); });
    },
  };
  if (feature === 'lazy-load') return { ...value, lazyLoad: true, hasMoreRows: data.value[id]!.length < 120, onLazyLoad: loaders[id] };
  if (feature === 'viewport-datasource') return { ...value, ...viewport.tableProps.value, getRowHeight: auto.value ? () => 'auto' : undefined, estimatedRowHeight: 56 };
  return { ...value, ...detail };
}
const options = computed<Record<string, CominsTableProps<Row, Group>>>(() => Object.fromEntries(cards.value.map(card => [card.id, tableOptions(card.id)])));
const structureMode=ref<'tree'|'group'>('tree');
const exportMode=ref<'csv'|'json'>('csv'),csv=ref('name,age,role\nImported,42,Viewer');
function exportOutput(id:string){const source=data.value[id]??[];const input={rows:source,columns:[{id:'name',label:'name',value:(row:Row)=>row.name},{id:'age',label:'age',value:(row:Row)=>row.age},{id:'role',label:'role',value:(row:Row)=>row.role}]};const options=id==='structured-export'?structureMode.value==='tree'?createCominsTreeExportOptions({...input,nodes:nodes.value[id]!,getRowId}):createCominsGroupedExportOptions({...input,groups,getRowId,getGroupId:group=>group.id,getRowGroupId:row=>row.role}):input;return exportMode.value==='csv'?exportCominsRowsToCsv(options):exportCominsRowsToJson(options);}
function download(id:string){const url=URL.createObjectURL(new Blob([exportOutput(id)],{type:exportMode.value==='csv'?'text/csv':'application/json'}));const anchor=document.createElement('a');anchor.href=url;anchor.download=`${id}.${exportMode.value}`;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),0);}
async function readFile(event:Event,id:string){const file=(event.target as HTMLInputElement).files?.[0];if(file){csv.value=await file.text();importCsv(id);}}
function importCsv(id:string){try{const rows=importCominsRowsFromCsv({text:csv.value,mapRow:({cells:values,rowIndex:index})=>{if(!Number.isFinite(Number(values[1])))throw new Error('age must be finite');return {id:`import-${index}`,name:values[0]??'',age:Number(values[1]),role:values[2]??'Viewer',locked:''};}});patch(id,rows);log.value='Imported';}catch(error){log.value=String(error);}}
const transferData=shallowRef<Record<string,Row[]>>({});
const coordinators=Object.fromEntries(cards.value.map(card=>{transferData.value[`${card.id}-left`]=createExampleRows(3).map(row=>({...row,id:`left-${row.id}`}));transferData.value[`${card.id}-right`]=createExampleRows(3).map(row=>({...row,id:`right-${row.id}`}));return[card.id,createCominsTableTransferCoordinator<Row, Group>({onTransfer:result=>{transferData.value={...transferData.value,[result.source.tableId]:result.source.data,[result.target.tableId]:result.target.data};if(result.source.groups)groupData.value={...groupData.value,[result.source.tableId]:result.source.groups,[result.target.tableId]:result.target.groups!};log.value=`Transferred ${result.details.kind}`;},onTransferRejected:()=>{log.value='Transfer rejected';}})];}));
</script>
<template>
  <div data-testid="vue-playground-table"><output data-testid="vue-data-event">{{ log }}</output>
    <FeatureSample v-for="card in cards" :key="card.id" :id="card.id" :title="card[locale].title" :description="card[locale].description">
      <div class="table-toolbar">
        <button type="button" class="ui-button" @click="reset(card.id)">{{ text('초기화','Reset') }}</button>
        <template v-if="featureId==='pagination'"><button type="button" :disabled="!(pages[card.id]??0)" @click="pages[card.id]=0">First page</button><button type="button" :disabled="!(pages[card.id]??0)" @click="pages[card.id]=Math.max(0,(pages[card.id]??0)-1)">Previous page</button><span>{{ (pages[card.id]??0)+1 }} / 4</span><button type="button" :disabled="(pages[card.id]??0)>=3" @click="pages[card.id]=(pages[card.id]??0)+1">Next page</button><button type="button" :disabled="(pages[card.id]??0)>=3" @click="pages[card.id]=3">Last page</button></template>
        <template v-if="featureId==='tree-grid'"><button type="button" @click="tables[card.id]?.expand()">Expand all</button><button type="button" @click="tables[card.id]?.fold()">Fold all</button></template>
        <template v-if="featureId==='row-grouping'"><button type="button" @click="tables[card.id]?.expandGroups()">Expand groups</button><button type="button" @click="tables[card.id]?.foldGroups()">Fold groups</button></template>
        <template v-if="featureId==='visual-fill-handle'"><button type="button" @click="tables[card.id]?.fillSelection('down')">Fill down</button><button type="button" @click="tables[card.id]?.fillSelection('right')">Fill right</button><span>{{ commits }}</span></template>
        <template v-if="featureId==='export'"><button type="button" @click="exportMode='csv'">CSV</button><button type="button" @click="exportMode='json'">JSON</button></template>
        <template v-if="featureId==='viewport-datasource'"><button type="button" @click="auto=!auto">Auto height</button><button type="button" @click="fail=!fail">Fail requests</button><button type="button" @click="query++">Change query</button><button type="button" @click="grown=!grown">Change content length</button><span>{{ viewport.data.value.blocks.reduce((sum,block)=>sum+block.rows.length,0) }} / 1,000,000</span></template>
        <template v-if="featureId==='lazy-load'"><button type="button" @click="fail=!fail">Fail requests</button></template>
      </div>
      <template v-if="featureId==='cross-table-drag'"><label>Duplicate policy<select v-model="conflictPolicy"><option value="reject">reject</option><option value="overwrite">overwrite</option></select></label><div class="cross-table-grid"><CominsTable v-for="side in ['left','right']" :key="side" :data="transferData[`${card.id}-${side}`]!" :columns="commonColumns" :get-row-id="getRowId" :row-props="{draggable:true}" :row-grouping="card.id.includes('grouped')?grouping(`${card.id}-${side}`):undefined" :table-transfer="{coordinator:coordinators[card.id]!,scope:card.id,tableId:`${card.id}-${side}`,resolveConflict:()=>conflictPolicy}" :data-testid="`vue-${card.id}-${side}`" :body="{height:360}" /></div></template>
      <CominsTable v-else :ref="(value:unknown)=>{if(value)tables[card.id]=value as CominsTableRef<Row>}" v-bind="options[card.id]!" :data-testid="`vue-${card.id}`" @change-data="patch(card.id,$event)" @change-tree-data="nodes={...nodes,[card.id]:$event}" @change-expanded-row-ids="expanded={...expanded,[card.id]:$event}" @clipboard-error="log=$event.message" />
      <pre v-if="featureId==='export'" :data-testid="`vue-export-output-${card.id}`">{{ exportOutput(card.id) }}</pre>
      <template v-if="featureId==='export'"><button type="button" @click="download(card.id)">Download</button><label>CSV file<input type="file" accept=".csv,text/csv" @change="readFile($event,card.id)" /></label><template v-if="card.id==='structured-export'"><button type="button" @click="structureMode='tree'">Tree export</button><button type="button" @click="structureMode='group'">Group export</button></template><textarea v-model="csv" aria-label="CSV source" /><button type="button" @click="importCsv(card.id)">Import CSV</button></template>
      <output v-if="featureId==='column-filtering'">{{ JSON.stringify(filters[card.id]??[]) }}</output>
    </FeatureSample>
  </div>
</template>
