<script setup lang="ts">
import { CominsTable, type CominsTableColumn, type CominsTableProps, type CominsTreeSlotPayload } from 'comins-table/vue';
type Row = { id: string; name: string; kind: 'folder' | 'file' };
const columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name', cell: { format: ({ value }) => value.toUpperCase() } }];
const tree: NonNullable<CominsTableProps<Row>['tree']> = {
  nodes: [{ item: { id: 'root', name: 'Root', kind: 'folder' }, expand: true,
    children: [{ item: { id: 'child', name: 'Child', kind: 'file' } }] }],
  rowDrag: { allowReparent: true, canDrop: ({ source, target, destination, position }) =>
    source.item.name !== target.item.name && (destination.parentId === null || position === 'inside') },
};
const getRowId = (row: Row) => row.id;
function describe(payload: CominsTreeSlotPayload<Row>) {
  const path: readonly number[] = payload.path;
  return `${payload.item.name}:${payload.depth}:${path.join('.')}:${payload.rowId}:${payload.expanded}:${payload.hasChildren}`;
}
const before: NonNullable<CominsTableProps<Row>['onBeforeRowDrag']> = ({ event, row }) =>
  event instanceof KeyboardEvent ? event.key !== 'Escape' && row.data.name.length > 0 : event.button === 0;
function action(event: MouseEvent) { event.preventDefault(); }
</script>
<template>
  <CominsTable :data="[]" :tree="tree" :columns="columns" :get-row-id="getRowId" :on-before-row-drag="before"
    @row-drag="payload => { const native: PointerEvent | KeyboardEvent = payload.event; void native; payload.target.tree?.position; }"
    @after-drag-row="payload => { const native: PointerEvent | KeyboardEvent | null = payload.event; void native; payload.target?.tree?.parentId; }">
    <template #tree-leading="payload"><span :title="describe(payload)">{{ payload.item.kind }}</span></template>
    <template #tree-content="{ item, depth, path, defaultContent, DefaultContent }">
      <strong :data-tree-path="path.join('.')">{{ item.name.toUpperCase() }}:{{ depth }}</strong>
      <component :is="DefaultContent" /><component :is="() => defaultContent" />
    </template>
    <template #tree-trailing="{ item, DefaultContent }"><button type="button" @click="action">{{ item.id }}<component :is="DefaultContent" /></button></template>
  </CominsTable>
</template>
