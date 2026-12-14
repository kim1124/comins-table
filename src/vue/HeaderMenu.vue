<script lang="ts">
let nextMenuId = 0;
</script>
<script setup lang="ts" generic="TPayload extends object">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch, type VNodeChild } from 'vue';
import type { ComponentConfig, CominsTableMenuItem } from './component-types';
import { validateComponentProps, validateMenuItems } from './component-validation';
import { createRenderArea } from './render-content';
const props = defineProps<{ component: Extract<ComponentConfig<TPayload>, { type: 'menu' }>; payload: TPayload }>();
const Content = createRenderArea<{ content: VNodeChild }>();
const open = ref(false), trigger = ref<HTMLButtonElement>(), menu = ref<HTMLElement>();
const menuId = `comins-menu-${useId()}-${nextMenuId++}`;
const position = ref({ left: '0px', top: '0px' });
const native = computed(() => {
  const value = typeof props.component.props === 'function' ? props.component.props(props.payload) : props.component.props ?? {};
  validateComponentProps(value, 'menu'); return value;
});
const attributes = computed(() => Object.fromEntries(Object.entries(native.value).filter(([key]) => !['children', 'class', 'style', 'type', 'onClick', 'onKeydown', 'onMousedown', 'onPointerdown', 'onBlur'].includes(key))));
const items = computed(() => {
  const value = typeof props.component.items === 'function' ? props.component.items(props.payload) : props.component.items;
  validateMenuItems(value); return value;
});
function buttons() { return Array.from(menu.value?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? []); }
function place() {
  if (!trigger.value || !menu.value) return;
  const rect = trigger.value.getBoundingClientRect(), popup = menu.value.getBoundingClientRect();
  position.value = { left: `${Math.max(8, Math.min(rect.left, window.innerWidth - popup.width - 8))}px`, top: `${Math.max(8, Math.min(rect.bottom + 4, window.innerHeight - popup.height - 8))}px` };
}
function request(next: boolean, event?: Event, restore = false) {
  if (next === open.value || (next && native.value.disabled)) return false;
  if (props.component.onBeforeChange?.({ ...props.payload, event, open: next }) === false) return false;
  open.value = next;
  props.component.onOpenChange?.({ ...props.payload, event, open: next });
  if (restore && trigger.value?.isConnected) trigger.value.focus({ preventScroll: true });
  return true;
}
function outside(event: PointerEvent) {
  if (event.target instanceof Node && !trigger.value?.contains(event.target) && !menu.value?.contains(event.target)) request(false, event);
}
function escape(event: KeyboardEvent) {
  if (event.key === 'Escape' && open.value) { event.preventDefault(); request(false, event, true); }
}
function cleanup() {
  document.removeEventListener('pointerdown', outside, true);
  document.removeEventListener('keydown', escape);
  window.removeEventListener('resize', place);
  window.removeEventListener('scroll', place, true);
}
watch(open, value => {
  cleanup();
  if (!value) return;
  document.addEventListener('pointerdown', outside, true);
  document.addEventListener('keydown', escape);
  window.addEventListener('resize', place);
  window.addEventListener('scroll', place, true);
  void nextTick(() => { if (open.value) { place(); buttons()[0]?.focus({ preventScroll: true }); } });
}, { flush: 'post' });
watch(() => [props.component, props.payload], () => { if (open.value) void nextTick(place); });
watch(() => native.value.disabled, disabled => { if (disabled && open.value) { open.value = false; props.component.onOpenChange?.({ ...props.payload, open: false }); } });
onBeforeUnmount(cleanup);
function invoke(name: string, event: Event) {
  const callback = Reflect.get(native.value, name) as unknown;
  if (typeof callback === 'function') callback(event);
}
function toggle(event: MouseEvent) { invoke('onClick', event); if (!event.defaultPrevented) { event.preventDefault(); request(!open.value, event); } }
function triggerKey(event: KeyboardEvent) {
  invoke('onKeydown', event);
  if (event.defaultPrevented) return;
  if (event.key === 'Escape') escape(event);
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault();
    if (open.value) (event.key === 'ArrowDown' ? buttons()[0] : buttons().at(-1))?.focus({ preventScroll: true });
    else if (request(true, event)) void nextTick(() => (event.key === 'ArrowDown' ? buttons()[0] : buttons().at(-1))?.focus({ preventScroll: true }));
  }
}
function menuKey(event: KeyboardEvent) {
  if (event.key === 'Escape') { escape(event); return; }
  if (event.key === 'Tab') { request(false, event, true); return; }
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const enabled = buttons(), current = enabled.indexOf(document.activeElement as HTMLButtonElement);
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? enabled.length - 1 : (current + (event.key === 'ArrowDown' ? 1 : -1) + enabled.length) % enabled.length;
  enabled[next]?.focus({ preventScroll: true });
}
function select(item: CominsTableMenuItem, event: MouseEvent) {
  if (!('value' in item) || item.disabled) return;
  event.preventDefault(); request(false, event, true);
  props.component.onSelect?.({ ...props.payload, event, item, value: item.value });
}
</script>
<template>
  <span class="comins-table__component comins-table__component-menu" @click.stop @mousedown.stop @pointerdown.stop @contextmenu.stop @keydown.stop>
    <button ref="trigger" v-bind="attributes" :type="native.type === 'submit' || native.type === 'reset' ? native.type : 'button'" :class="['comins-table__component-menu-trigger', native.class]" :style="native.style" aria-haspopup="menu" :aria-expanded="open" :aria-controls="open ? menuId : undefined" :aria-label="native['aria-label'] ?? 'Header menu'" @click="toggle" @keydown="triggerKey" @mousedown="invoke('onMousedown', $event)" @pointerdown="invoke('onPointerdown', $event)" @blur="invoke('onBlur', $event)">
      <Content :payload="{ content: native.children }" :default-render="() => native.children ?? 'Menu'" />
    </button>
    <span v-if="open" :id="menuId" ref="menu" class="comins-table__component-menu-popover" role="menu" aria-label="Header menu" :style="[position, { maxWidth: 'calc(100vw - 16px)', maxHeight: 'calc(100vh - 16px)', overflow: 'auto' }]" @keydown="menuKey">
      <template v-for="(item, index) in items" :key="index">
        <span v-if="item.type === 'divider'" class="comins-table__component-menu-divider" role="separator" aria-orientation="horizontal" />
        <span v-else-if="item.type === 'label'" class="comins-table__component-menu-label" role="presentation"><Content :payload="{ content: item.label }" :default-render="() => item.label" /></span>
        <button v-else type="button" class="comins-table__component-menu-item" role="menuitem" :disabled="item.disabled" @click="select(item, $event)"><Content :payload="{ content: item.label }" :default-render="() => item.label" /></button>
      </template>
    </span>
  </span>
</template>
