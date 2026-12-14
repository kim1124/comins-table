<script setup lang="ts">
import { computed, h, ref, shallowRef } from 'vue';
import CominsTable from '../../src/vue/CominsTable.vue';
import type { CominsTableColumn, CominsTableRef } from '../../src/vue';
import { updateCominsTreeItem, type CominsTreeNode } from '../../src/tree';
import type { CominsRowId } from '../../src/model';
import { createThirtyNodeTree, createTenThousandNodeTree } from '../src/fixtures/treeGrid';
import type { PersonRow } from '../src/fixtures/people';
import type { PlaygroundLocale } from '../src/i18n/types';
import FeatureSample from './FeatureSample.vue';

const props = defineProps<{ locale: PlaygroundLocale }>();
const text = (ko: string, en: string) => props.locale === 'ko' ? ko : en;
const basic = shallowRef(createThirtyNodeTree()), controls = shallowRef(createThirtyNodeTree());
const styled = shallowRef(createThirtyNodeTree()), components = shallowRef(createThirtyNodeTree());
const rendered = shallowRef(createThirtyNodeTree()), virtual = shallowRef(createTenThousandNodeTree());
const controlsTable = ref<CominsTableRef<PersonRow>>();
const basicColumns: CominsTableColumn<PersonRow>[] = [{ field: 'name', label: 'name', minWidth: 100, sort: true },
  { field: 'age', label: 'age', minWidth: 100, sort: true }, { field: 'role', label: 'role', minWidth: 100 }];
const getRowId = (row: PersonRow) => row.id;
const componentColumns = computed<CominsTableColumn<PersonRow>[]>(() => [
  { field: 'name', label: 'name', minWidth: 180 },
  { field: 'active', label: 'active', minWidth: 120, cell: { components: [{ type: 'checkbox',
    props: ({ row, value }) => ({ 'aria-label': text(`${row.data.name} 활성 상태`, `Active ${row.data.name}`), checked: Boolean(value) }),
    onCheckedChange: ({ checked, row }) => { components.value = updateCominsTreeItem(components.value, row.id, getRowId, item => ({ ...item, active: checked })); },
  }] } },
  { field: 'role', label: 'role', minWidth: 140, cell: { components: [{ type: 'select',
    options: [{ label: text('소유자', 'Owner'), value: 'Owner' }, { label: text('편집자', 'Editor'), value: 'Editor' }, { label: text('조회자', 'Viewer'), value: 'Viewer' }],
    props: ({ row, value }) => ({ 'aria-label': text(`${row.data.name} 역할`, `Role ${row.data.name}`), value: String(value) }),
    onValueChange: ({ row, value }) => { components.value = updateCominsTreeItem(components.value, row.id, getRowId, item => ({ ...item, role: value })); },
  }] } },
]);
const rendererColumns: CominsTableColumn<PersonRow>[] = [{ field: 'name', label: 'name', minWidth: 220,
  cell: { render: ({ row, value }) => h('span', { 'data-testid': `tree-custom-renderer-${String(row.id)}` }, [h('strong', String(value)), ' ', h('small', row.data.role)]) } },
{ field: 'age', label: 'age', minWidth: 100 }];

type DragRow = { id: string; name: string };
const dragNode = (id: string, children?: CominsTreeNode<DragRow>[]): CominsTreeNode<DragRow> => ({ item: { id, name: id }, children, expand: id !== 'a-2' });
const initialDrag = () => [dragNode('root-a', [dragNode('a-1'), dragNode('a-2', [dragNode('hidden-child')])]), dragNode('root-b', [dragNode('b-1')])];
const dragData = shallowRef(initialDrag()), reparent = ref(true), automaticHeight = ref(true);
const dragColumns: CominsTableColumn<DragRow>[] = [{ field: 'name', label: 'name', width: 500, sort: true }];
const dragId = (row: DragRow) => row.id;
const dragTree = computed(() => ({ nodes: dragData.value, rowDrag: { allowReparent: reparent.value } }));
const dragResult = ref<{ rowId: CominsRowId; result: string; reason: string; destination?: { parentId: CominsRowId | null; beforeRowId: CominsRowId | null; position: string } }>();
const dragSelection = ref<CominsRowId[]>([]);
function manyRows() { dragData.value = [dragNode('root-a', Array.from({ length: 200 }, (_, index) => dragNode(`child-${index}`)))]; dragResult.value = undefined; }
function resetDrag() { dragData.value = initialDrag(); dragResult.value = undefined; }

type SlotRow = { id: string; name: string; kind: string };
const slotData = shallowRef<CominsTreeNode<SlotRow>[]>([{ item: { id: 'documents', name: 'Documents', kind: 'Folder' }, expand: true,
  children: [{ item: { id: 'guide', name: 'Getting started', kind: 'Document' } }] }]);
const slotColumns: CominsTableColumn<SlotRow>[] = [{ field: 'name', label: 'Name', minWidth: 340 }, { field: 'kind', label: 'Kind', width: 140 }];
const slotId = (row: SlotRow) => row.id;
const selectedCount = ref(0), actions = ref(0);
</script>
<template>
  <div class="tree-grid-example-showcase" data-testid="vue-tree-showcase">
    <FeatureSample id="tree-row-drag" :title="text('Tree Row 이동', 'Tree row movement')" :description="text('모든 깊이의 형제 이동과 선택적인 부모 변경을 지원합니다. Space·방향키·Enter로도 조작할 수 있습니다.', 'Reorder siblings at any depth, with optional parent changes. Space, arrow keys and Enter also move rows.')">
      <div class="table-toolbar">
        <button type="button" class="ui-button ui-button--outline ui-button--default" data-testid="tree-allow-reparent" :aria-pressed="reparent" @click="reparent = !reparent">{{ text('부모 변경 허용', 'Allow parent changes') }}</button>
        <button type="button" class="ui-button ui-button--outline ui-button--default" data-testid="tree-auto-height" :aria-pressed="automaticHeight" @click="automaticHeight = !automaticHeight">{{ text('자동 높이', 'Automatic height') }}</button>
        <button type="button" class="ui-button ui-button--outline ui-button--default" data-testid="tree-many-rows" @click="manyRows">{{ text('많은 형제 노드', 'Many siblings') }}</button>
      </div>
      <div class="table-toolbar" role="group" :aria-label="text('추가 예제 조작', 'Additional example controls')">
        <span>{{ text('추가 예제 조작', 'Additional example controls') }}</span>
        <button type="button" class="ui-button ui-button--outline ui-button--default" data-testid="tree-reset" @click="resetDrag">{{ text('Tree 초기화', 'Reset tree') }}</button>
      </div>
      <CominsTable class="example-table" data-testid="tree-drag-viewport" :data="[]" :tree="dragTree" :columns="dragColumns" :get-row-id="dragId"
        :get-row-height="automaticHeight ? () => 'auto' : undefined" :body="{ height: 340 }" virtualized @change-tree-data="dragData = $event"
        @change-selection="dragSelection = [...$event.rowIds]"
        @after-drag-row="dragResult = { rowId: $event.row.id, result: $event.result, reason: $event.reason, destination: $event.target?.tree }" />
      <output data-testid="tree-drag-result">{{ dragResult ? JSON.stringify(dragResult) : text('이동 대기', 'Ready to move') }}</output>
      <output data-testid="tree-drag-selected">{{ JSON.stringify(dragSelection) }}</output>
    </FeatureSample>
    <FeatureSample id="tree-grid-slots" :title="text('Tree 노드 슬롯', 'Tree node slots')" :description="text('왼쪽 이미지, 중앙 콘텐츠와 오른쪽 버튼을 추가합니다. 버튼은 행 선택을 변경하지 않으며, 펼침 버튼과 들여쓰기는 유지됩니다.', 'Add a leading image, custom content, and a trailing action. Actions preserve row selection; disclosure and indentation remain intact.')">
      <CominsTable class="example-table" data-testid="tree-slots-viewport" :data="[]" :tree="{ nodes: slotData }" :columns="slotColumns" :get-row-id="slotId" :row-height="48" clipboard
        @change-tree-data="slotData = $event" @change-selection="selectedCount = $event.rowIds.length">
        <template #tree-leading="{ item }"><img src="/comins-symbol.svg" :alt="item.kind" width="20" height="20" /></template>
        <template #tree-content="{ depth, DefaultContent }"><span><component :is="DefaultContent" /> <small>({{ depth }})</small></span></template>
        <template #tree-trailing="{ item }"><button type="button" class="ui-button ui-button--outline ui-button--default" :aria-label="text(`${item.name} 상세`, `${item.name} details`)" @click="actions++">{{ text('상세', 'Details') }}</button></template>
      </CominsTable>
      <p class="state-output">{{ text('선택한 행', 'Selected rows') }}: <output data-testid="tree-slots-selected">{{ selectedCount }}</output> · {{ text('버튼 실행', 'Actions') }}: <output data-testid="tree-slots-actions">{{ actions }}</output></p>
    </FeatureSample>
    <FeatureSample id="tree-grid-basic" :title="text('기본 Tree Grid', 'Basic Tree Grid')" :description="text('defaultExpandAll true로 3개 Department, 9개 Team, 18개 Member를 모두 출력합니다.', 'With defaultExpandAll set to true, all 3 departments, 9 teams, and 18 members are displayed.')">
      <p class="tree-example-count" data-testid="tree-basic-node-count">{{ text('30개 node', '30 nodes') }}</p>
      <CominsTable class="example-table" data-testid="vue-tree-grid-basic" :data="[]" :tree="{ nodes: basic, defaultExpandAll: true }" :columns="basicColumns" :get-row-id="getRowId"
        :body="{ height: 360 }" :summary="{ columns: { age: 'sum' } }" :theme="{ density: 'compact' }" @change-tree-data="basic = $event" />
    </FeatureSample>
    <FeatureSample id="tree-grid-controls" :title="text('펼치기 / 접기', 'Expand / Fold')" :description="text('ref의 expand/fold는 node id 배열 또는 인수 생략으로 특정 node와 전체 branch를 제어합니다.', 'The ref expand/fold methods control selected nodes with an ID array or all branches when called without arguments.')">
      <div class="feature-controls" data-testid="tree-grid-controls">
        <button type="button" class="ui-button ui-button--outline ui-button--default" @click="controlsTable?.expand(['department-1'])">{{ text('department 1 펼치기', 'Expand department 1') }}</button>
        <button type="button" class="ui-button ui-button--outline ui-button--default" @click="controlsTable?.expand(['team-1-1'])">{{ text('team 1-1 펼치기', 'Expand team 1-1') }}</button>
        <button type="button" class="ui-button ui-button--primary ui-button--default" @click="controlsTable?.expand()">{{ text('모두 펼치기', 'Expand all') }}</button>
        <button type="button" class="ui-button ui-button--outline ui-button--default" @click="controlsTable?.fold()">{{ text('모두 접기', 'Fold all') }}</button>
      </div>
      <CominsTable ref="controlsTable" class="example-table" data-testid="tree-grid-controls-viewport" :data="[]" :tree="{ nodes: controls, defaultExpandAll: false }"
        :columns="basicColumns" :get-row-id="getRowId" :body="{ height: 360 }" @change-tree-data="controls = $event" />
    </FeatureSample>
    <FeatureSample id="tree-grid-style" :title="text('Tree Grid 스타일 / 클래스', 'Tree Grid Style / Class')" :description="text('Tree node의 item을 기준으로 rowProps class와 style을 적용합니다.', 'Apply rowProps class and style from each Tree node item.')">
      <CominsTable class="example-table tree-style-table" data-testid="tree-style-viewport" :data="[]" :tree="{ nodes: styled, defaultExpandAll: true }" :columns="basicColumns" :get-row-id="getRowId"
        :row-props="{ class: row => row.role === 'Owner' ? 'tree-row-root' : undefined, style: row => row.active ? { fontWeight: 800 } : undefined }" :body="{ height: 360 }" @change-tree-data="styled = $event" />
    </FeatureSample>
    <FeatureSample id="tree-grid-components" :title="text('Tree Grid 컴포넌트 Cell', 'Tree Grid Component Cell')" :description="text('기존 checkbox와 select Component Cell이 Tree node.item을 동일한 payload와 immutable update로 처리합니다.', 'Existing checkbox and select Component Cells handle Tree node.item with the same payload and immutable update flow.')">
      <CominsTable class="example-table" data-testid="tree-components-viewport" :data="[]" :tree="{ nodes: components, defaultExpandAll: true }" :columns="componentColumns" :get-row-id="getRowId" :body="{ height: 360 }" @change-tree-data="components = $event" />
    </FeatureSample>
    <FeatureSample id="tree-grid-renderer" :title="text('Tree Grid 사용자 정의 Renderer', 'Tree Grid Custom Renderer')" :description="text('첫 번째 Tree Cell의 expander와 사용자 정의 Vue renderer를 함께 출력합니다.', 'Render the first Tree Cell expander together with a custom Vue renderer.')">
      <CominsTable class="example-table" data-testid="tree-renderer-viewport" :data="[]" :tree="{ nodes: rendered, defaultExpandAll: true }" :columns="rendererColumns" :get-row-id="getRowId" :body="{ height: 360 }" @change-tree-data="rendered = $event" />
    </FeatureSample>
    <FeatureSample id="tree-grid-virtual" :title="text('Tree Grid 가상 Row', 'Tree Grid Virtual Row')" :description="text('100 Department, 900 Team, 9,000 Member로 구성된 10,000 node를 fixed-height virtual row로 출력합니다.', 'Render 10,000 nodes made up of 100 departments, 900 teams, and 9,000 members as fixed-height virtual rows.')">
      <p class="tree-example-count" data-testid="tree-virtual-node-count">{{ text('10000개 node', '10000 nodes') }}</p>
      <CominsTable class="example-table tree-virtual-table" data-testid="vue-tree-grid-virtual" :data="[]" :tree="{ nodes: virtual, defaultExpandAll: true }" :columns="basicColumns" :get-row-id="getRowId"
        :row-height="32" :body="{ height: 360 }" :buffer-size="2" virtualized @change-tree-data="virtual = $event" />
    </FeatureSample>
  </div>
</template>
