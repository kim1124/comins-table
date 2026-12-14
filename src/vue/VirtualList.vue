<script setup lang="ts" generic="TPayload extends object">
import { computed, isVNode, nextTick, onBeforeUnmount, onMounted, ref, watch, type VNodeChild } from 'vue';
import { observeCominsViewport } from '../browser/measurements';
import { createRenderArea } from './render-content';
import { validateVirtualListItems, validateComponentProps } from './component-validation';
import type { ComponentConfig, CominsVirtualListItem } from './component-types';
const props = defineProps<{ component: Extract<ComponentConfig<TPayload>, { type: 'virtual-list' }>; payload: TPayload & { row?: { selected: boolean }; selection?: { selectedRowCount: number } }; requestRowSelection?: (event: MouseEvent | KeyboardEvent, exclusive: boolean) => boolean }>();
const Content = createRenderArea<{ content: VNodeChild }>();
const viewport = ref<HTMLElement>(), query = ref(''), expanded = ref(false), scrollTop = ref(0), measuredHeight = ref(140);
const selected = ref<string | number | boolean | null>(null);
const native = computed(() => {
  const value = typeof props.component.props === 'function' ? props.component.props(props.payload) : props.component.props ?? {};
  validateComponentProps(value, 'virtual-list');
  for (const size of [value.itemHeight, value.limit]) if (size !== undefined && (!Number.isFinite(size) || size <= 0)) throw new Error('Invalid Vue list size');
  return value;
});
const attributes = computed(() => Object.fromEntries(Object.entries(native.value).filter(([key]) => !['height', 'itemHeight', 'limit', 'more', 'searchable', 'class', 'style', 'onClick', 'onPointerdown', 'onMousedown', 'onKeydown', 'onContextmenu', 'onWheel'].includes(key))));
const items = computed(() => { const value = typeof props.component.items === 'function' ? props.component.items(props.payload) : props.component.items; validateVirtualListItems(value); return value; });
const itemHeight = computed(() => native.value.itemHeight ?? 28), limit = computed(() => Math.max(1, Math.floor(native.value.limit ?? 5)));
const single = computed(() => props.payload.row?.selected && props.payload.selection?.selectedRowCount === 1);
const searchEnabled = computed(() => single.value && native.value.searchable);
const activeQuery = computed(() => searchEnabled.value ? query.value : '');
function text(value: VNodeChild): string { return Array.isArray(value) ? value.map(text).join('') : isVNode(value) ? text(value.children as VNodeChild) : value === null || typeof value === 'boolean' ? '' : String(value ?? ''); }
const filtered = computed(() => items.value.map((item, itemIndex) => ({ item, itemIndex })).filter(({ item, itemIndex }) => !activeQuery.value.trim() || (props.component.searchFilter ? props.component.searchFilter({ item, itemIndex, value: activeQuery.value }) : (item.searchText ?? text(item.label)).toLowerCase().includes(activeQuery.value.trim().toLowerCase()))));
const overflow = computed(() => filtered.value.length > limit.value);
const virtualized = computed(() => single.value && (expanded.value || !!activeQuery.value.trim() || (!native.value.more && overflow.value)));
const windowRange = computed(() => {
  const overscan = searchEnabled.value && !expanded.value ? 0 : 2;
  const height = native.value.height !== undefined || native.value.style?.height !== undefined ? measuredHeight.value : Math.min(measuredHeight.value, itemHeight.value * 5);
  const start = Math.max(0, Math.floor(scrollTop.value / itemHeight.value) - overscan);
  const end = Math.min(filtered.value.length, Math.ceil((scrollTop.value + Math.max(itemHeight.value, height)) / itemHeight.value) + overscan);
  return { start, end };
});
const visible = computed(() => virtualized.value ? filtered.value.slice(windowRange.value.start, windowRange.value.end) : filtered.value.slice(0, overflow.value ? limit.value : filtered.value.length));
const rootStyle = computed(() => ({ ...native.value.style, height: typeof native.value.height === 'number' ? `${native.value.height}px` : native.value.height ?? native.value.style?.height ?? `${itemHeight.value * 5}px`, '--comins-table-virtual-list-item-height': `${itemHeight.value}px` }));
function resetScroll() { scrollTop.value = 0; if (viewport.value) viewport.value.scrollTop = 0; }
watch(activeQuery, resetScroll);
watch(() => [items.value.length, limit.value], () => { expanded.value = false; resetScroll(); });
watch(single, value => { if (!value) { expanded.value = false; query.value = ''; resetScroll(); } });
function invoke(name:string,event:Event){const callback=Reflect.get(native.value,name) as unknown;if(typeof callback==='function')callback(event);}
function choose(item: CominsVirtualListItem, itemIndex: number, event: MouseEvent | KeyboardEvent) {
  if (item.disabled || props.requestRowSelection?.(event, false) === false) return;
  selected.value = item.value; props.component.onClickItem?.({ ...props.payload, event, item, itemIndex, value: item.value });
}
function context(item: CominsVirtualListItem, itemIndex: number, event: MouseEvent) { if (!item.disabled) props.component.onContextMenuItem?.({ ...props.payload, event, item, itemIndex, value: item.value }); }
function more(event: MouseEvent) { if (props.requestRowSelection?.(event, true) !== false) expanded.value = true; }
function key(item: CominsVirtualListItem, itemIndex: number, event: KeyboardEvent) { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(item, itemIndex, event); } }
let stop = () => {};
onMounted(() => { if (viewport.value) { measuredHeight.value = viewport.value.clientHeight || itemHeight.value * 5; stop = observeCominsViewport(viewport.value, size => { if (size.height > 0) measuredHeight.value = size.height; }); } });
onBeforeUnmount(() => { stop(); });
watch(rootStyle, () => void nextTick(() => { if (viewport.value?.clientHeight) measuredHeight.value = viewport.value.clientHeight; }));
</script>
<template>
  <div v-bind="attributes" class="comins-table__component comins-table__component-virtual-list" role="listbox" :aria-label="native['aria-label'] ?? 'Virtual list'" :style="rootStyle" :class="native.class" :data-comins-virtual-list-expanded="virtualized ? 'true' : undefined" :data-comins-virtual-list-visible-count="visible.length" @click.stop="invoke('onClick',$event)" @pointerdown.stop="invoke('onPointerdown',$event)" @mousedown.stop="invoke('onMousedown',$event)" @keydown.stop="invoke('onKeydown',$event)" @contextmenu.stop="invoke('onContextmenu',$event)" @wheel.stop="invoke('onWheel',$event)" @dblclick.stop>
    <div ref="viewport" class="comins-table__component-virtual-list-items" role="presentation" style="overflow-anchor: none" @scroll.stop="scrollTop = viewport?.scrollTop ?? 0">
      <span v-if="virtualized && windowRange.start > 0" aria-hidden="true" class="comins-table__component-virtual-list-spacer" :style="{ height: `${windowRange.start * itemHeight}px` }" />
      <button v-for="{ item, itemIndex } in visible" :key="itemIndex" type="button" role="option" class="comins-table__component-virtual-list-item" data-comins-virtual-list-item :aria-selected="selected === item.value" :disabled="item.disabled" @click.stop.prevent="choose(item, itemIndex, $event)" @keydown="key(item, itemIndex, $event)" @contextmenu.stop="context(item, itemIndex, $event)"><span class="comins-table__component-virtual-list-item-label"><Content :payload="{ content: item.label }" :default-render="() => item.label" /></span></button>
      <span v-if="virtualized && windowRange.end < filtered.length" aria-hidden="true" class="comins-table__component-virtual-list-spacer" :style="{ height: `${(filtered.length - windowRange.end) * itemHeight}px` }" />
    </div>
    <div class="comins-table__component-virtual-list-controls">
      <button v-if="native.more && overflow" type="button" class="comins-table__component-virtual-list-overflow comins-table__component-virtual-list-more" aria-label="전체 목록 보기" :aria-expanded="virtualized" @click.stop.prevent="more">...</button>
      <span v-else-if="overflow && !virtualized" aria-hidden="true" class="comins-table__component-virtual-list-overflow comins-table__component-virtual-list-more">...</span>
      <input v-if="searchEnabled" v-model="query" class="comins-table__component-virtual-list-search" :aria-label="`${native['aria-label'] ?? 'Virtual list'} 검색`" placeholder="검색" />
    </div>
  </div>
</template>
