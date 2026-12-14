<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';
import type { CominsCellRange, CominsRowId } from '../model';
import { getCoreCellBounds } from '../core/selection/navigation';
const props = defineProps<{ source: CominsCellRange; rowIds: readonly CominsRowId[]; columnIds: readonly string[]; consumeClick:()=>boolean; onBegin: (event:PointerEvent,source:CominsCellRange)=>void; onFill: (source:CominsCellRange,target:CominsCellRange)=>boolean; onDirection: (direction:'down'|'right')=>boolean }>();
const menu = ref(false), root = ref<HTMLElement>(), trigger = ref<HTMLButtonElement>(), popover = ref<HTMLElement>();
const menuOwner = computed(() => root.value?.closest<HTMLElement>('.comins-table') ?? null);
const position = ref({ left: '0px', top: '0px' });
const box = computed(() => getCoreCellBounds(props.source, props.rowIds, props.columnIds));
const downEnabled = computed(() => !!box.value && box.value.top < box.value.bottom);
const rightEnabled = computed(() => !!box.value && box.value.left < box.value.right);

function close(restoreFocus = true) {
  menu.value = false;
  if (restoreFocus) trigger.value?.focus({ preventScroll: true });
}
function outside(event: Event) {
  if (event.target instanceof Node && !root.value?.contains(event.target) && !popover.value?.contains(event.target)) close(false);
}
function dismiss() { close(false); }
function cleanup() {
  document.removeEventListener('pointerdown', outside, true);
  window.removeEventListener('scroll', dismiss, true);
  window.removeEventListener('blur', dismiss);
}
function toggle() {
  if (props.consumeClick()) return;
  if (menu.value) { close(); return; }
  const bounds = trigger.value?.getBoundingClientRect();
  if (bounds) position.value = {
    left: `${Math.max(4, Math.min(window.innerWidth - 188, bounds.right))}px`,
    top: `${Math.max(4, Math.min(window.innerHeight - 90, bounds.bottom))}px`,
  };
  menu.value = true;
}
function choose(direction: 'down' | 'right') {
  if (!(direction === 'down' ? downEnabled.value : rightEnabled.value)) return;
  props.onDirection(direction);
  close();
}
function focusOut(event: FocusEvent) {
  if (!(event.relatedTarget instanceof Node) || !popover.value?.contains(event.relatedTarget)) close(false);
}
watch(menu, async open => {
  cleanup();
  if (!open) return;
  document.addEventListener('pointerdown', outside, true);
  window.addEventListener('scroll', dismiss, true);
  window.addEventListener('blur', dismiss);
  await nextTick();
  if (menu.value) popover.value?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true });
});
watch(() => [props.source, props.rowIds, props.columnIds], () => close(false));
onBeforeUnmount(cleanup);
</script>
<template>
  <span ref="root" style="position: absolute; right: 0; bottom: 0; z-index: 4" @click.stop @keydown.stop @keydown.esc.prevent="close()" @pointerdown.stop>
    <button ref="trigger" type="button" aria-label="Fill selection" aria-haspopup="menu" :aria-expanded="menu" data-testid="cell-fill-handle" class="comins-fill-handle"
      @pointerdown="onBegin($event,source)" @click="toggle"><span aria-hidden="true" /></button>
    <Teleport :to="menuOwner ?? 'body'" :disabled="!menuOwner">
      <span v-if="menu" ref="popover" role="menu" aria-label="Fill directions" class="comins-fill-menu" :style="position"
        @click.stop @pointerdown.stop @keydown.stop @keydown.esc.prevent="close()" @focusout="focusOut">
        <button type="button" role="menuitem" :disabled="!downEnabled" @click="choose('down')">Fill down</button>
        <button type="button" role="menuitem" :disabled="!rightEnabled" @click="choose('right')">Fill right</button>
      </span>
    </Teleport>
  </span>
</template>
