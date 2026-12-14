<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
export type MenuItem = { label: string; disabled?: boolean; onSelect: () => void };
const props = defineProps<{ label: string; items: readonly MenuItem[]; position: { x: number; y: number }; opener?: HTMLElement | null }>();
const emit = defineEmits<{ close: [] }>();
const menu = ref<HTMLElement>();
const position = ref({ left: '0px', top: '0px' });
let opener: HTMLElement | null = null;
function buttons() { return Array.from(menu.value?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? []); }
function place() {
  const rect = menu.value?.getBoundingClientRect();
  if (!rect) return;
  position.value = { left: `${Math.max(8, Math.min(props.position.x, window.innerWidth - rect.width - 8))}px`,
    top: `${Math.max(8, Math.min(props.position.y, window.innerHeight - rect.height - 8))}px` };
}
function close() { if (opener?.isConnected) opener.focus({ preventScroll: true }); emit('close'); }
function key(event: KeyboardEvent) {
  event.stopPropagation();
  if (event.key === 'Escape' || event.key === 'Tab') {
    if (event.key === 'Escape') event.preventDefault();
    close(); return;
  }
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  event.preventDefault();
  const enabled = buttons();
  if (!enabled.length) return;
  const current = enabled.indexOf(document.activeElement as HTMLButtonElement);
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? enabled.length - 1
    : (current + (event.key === 'ArrowDown' ? 1 : -1) + enabled.length) % enabled.length;
  enabled[next]?.focus({ preventScroll: true });
}
function outside(event: Event) { if (event.target instanceof Node && !menu.value?.contains(event.target)) close(); }
watch(() => props.position, () => { void nextTick(place); });
onMounted(() => {
  opener = props.opener ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
  place(); buttons()[0]?.focus({ preventScroll: true });
  window.addEventListener('pointerdown', outside, true);
  window.addEventListener('resize', place);
});
onBeforeUnmount(() => {
  window.removeEventListener('pointerdown', outside, true);
  window.removeEventListener('resize', place);
  opener = null;
});
</script>
<template>
  <Teleport to="body">
    <div ref="menu" class="ui-context-menu" role="menu" :aria-label="label" :style="[position, { maxWidth: 'calc(100vw - 16px)', maxHeight: 'calc(100vh - 16px)', overflow: 'auto', zIndex: 100 }]" @click.stop @contextmenu.prevent @keydown="key">
      <button v-for="(item, index) in items" :key="index" type="button" role="menuitem" :disabled="item.disabled" :aria-disabled="item.disabled || undefined" @click="!item.disabled && (item.onSelect(), close())">{{ item.label }}</button>
    </div>
  </Teleport>
</template>
