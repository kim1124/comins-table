<script lang="ts">
let nextFilterId = 0;
</script>
<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch, type CSSProperties } from 'vue';
import { getCominsColumnFilterOperators, type CominsColumnFilterKind, type CominsColumnFilterRule } from '../core/rows/filtering';
const props = withDefaults(defineProps<{
  columnId: string; kind: CominsColumnFilterKind; model: readonly CominsColumnFilterRule[];
  onChange?: (model: CominsColumnFilterRule[]) => void;
  open?: boolean; onOpenChange?: (columnId: string | null) => void; owner?: HTMLElement;
}>(), { open: undefined });
const root = ref<HTMLElement>(), trigger = ref<HTMLButtonElement>(), popup = ref<HTMLElement>();
const localOpen = ref(false), open = computed(() => props.open === undefined ? localOpen.value : props.open);
const operator = ref<CominsColumnFilterRule['operator']>('equals'), value = ref(''), valueTo = ref('');
const operators = computed(() => getCominsColumnFilterOperators(props.kind));
const position = ref({ left: '0px', top: '0px' }), inheritedStyle = ref<CSSProperties>({});
const direction = ref<'ltr' | 'rtl'>('ltr'), density = ref<string>();
const popupId = `comins-filter-${useId()}-${nextFilterId++}`;
const active = computed(() => props.model.some(rule => rule.columnId === props.columnId));
const requiresValue = computed(() => operator.value !== 'isEmpty' && operator.value !== 'isNotEmpty');
let frame: number | undefined, generation = 0, disposed = false;
function draftValue(value: unknown) {
  if (props.kind === 'date' && typeof value === 'number') {
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : '';
  }
  return String(value ?? '');
}
function resetDraft() {
  const rule = props.model.find(rule => rule.columnId === props.columnId);
  const valid = rule && operators.value.includes(rule.operator)
    && (props.kind !== 'boolean' || rule.value === undefined || typeof rule.value === 'boolean');
  operator.value = valid ? rule.operator : props.kind === 'text' ? 'contains' : 'equals';
  value.value = draftValue((valid ? rule.value : undefined) ?? (props.kind === 'boolean' ? true : ''));
  valueTo.value = draftValue(valid ? rule.valueTo : undefined);
}
function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year!, month! - 1, day!));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month! - 1 && date.getUTCDate() === day;
}
function request(next: boolean, restore = false) {
  if (next === open.value || disposed) return;
  if (props.open === undefined) localOpen.value = next;
  props.onOpenChange?.(next ? props.columnId : null);
  if (restore && trigger.value?.isConnected) trigger.value.focus({ preventScroll: true });
}
function close() { request(false, true); }
function outside(event: Event) {
  if (event.target instanceof Node && !root.value?.contains(event.target) && !popup.value?.contains(event.target)) request(false);
}
function escape(event: KeyboardEvent) {
  if (event.key !== 'Escape' || !open.value || event.defaultPrevented) return;
  const target = event.target instanceof Node ? event.target : document.activeElement;
  if (target && !root.value?.contains(target) && !popup.value?.contains(target)) return;
  event.preventDefault(); event.stopPropagation(); close();
}
function inheritOwner() {
  const owner = props.owner ?? root.value;
  if (!owner) return;
  const computed = window.getComputedStyle(owner), style: CSSProperties = {
    fontFamily: computed.fontFamily, fontSize: computed.fontSize, fontWeight: computed.fontWeight,
    fontStyle: computed.fontStyle, lineHeight: computed.lineHeight, letterSpacing: computed.letterSpacing,
    color: 'var(--comins-table-component-foreground)',
  };
  // Keep the Filter's theme local to its portal, without copying transform/overflow.
  for (let index = 0; index < computed.length; index++) {
    const name = computed.item(index);
    if (name.startsWith('--comins-')) Object.assign(style, { [name]: computed.getPropertyValue(name) });
  }
  if (JSON.stringify(inheritedStyle.value) !== JSON.stringify(style)) inheritedStyle.value = style;
  direction.value = computed.direction === 'rtl' ? 'rtl' : 'ltr';
  density.value = owner.getAttribute('data-density') ?? undefined;
}
function place() {
  if (disposed || !open.value || !trigger.value || !popup.value) return;
  const bounds = trigger.value.getBoundingClientRect();
  const width = popup.value.offsetWidth || popup.value.getBoundingClientRect().width || 260;
  const height = popup.value.offsetHeight || popup.value.getBoundingClientRect().height || 220;
  const left = Math.min(Math.max(8, bounds.left), Math.max(8, window.innerWidth - width - 8));
  const below = bounds.bottom + 6;
  const top = below + height <= window.innerHeight - 8 ? below : Math.max(8, bounds.top - height - 6);
  const next = { left: `${left}px`, top: `${top}px` };
  if (position.value.left !== next.left || position.value.top !== next.top) position.value = next;
  inheritOwner();
}
function track() {
  if (disposed || !open.value) return;
  place(); frame = window.requestAnimationFrame(track);
}
function cleanup() {
  generation++;
  if (frame !== undefined) window.cancelAnimationFrame(frame);
  frame = undefined;
  window.removeEventListener('pointerdown', outside, true);
  window.removeEventListener('keydown', escape);
  window.removeEventListener('scroll', place, true);
  window.removeEventListener('resize', place);
}
watch(open, flag => {
  cleanup();
  if (!flag) return;
  resetDraft();
  window.addEventListener('pointerdown', outside, true);
  window.addEventListener('keydown', escape);
  window.addEventListener('scroll', place, true);
  window.addEventListener('resize', place);
  const current = generation;
  void nextTick(() => { if (!disposed && open.value && current === generation) track(); });
}, { immediate: true, flush: 'post' });
watch(() => [props.kind, props.columnId, JSON.stringify(props.model.find(rule => rule.columnId === props.columnId))], () => {
  if (open.value) { resetDraft(); void nextTick(place); }
});
onBeforeUnmount(() => { disposed = true; cleanup(); });
function apply(clear = false) {
  if (!props.onChange) return;
  if (!clear && operator.value === 'between') {
    const bounds = [value.value, valueTo.value];
    if (props.kind === 'number' && bounds.some(bound => bound === '' || !Number.isFinite(Number(bound)))) return;
    if (props.kind === 'date' && bounds.some(bound => !validDate(String(bound)))) return;
  }
  const model = props.model.filter(rule => rule.columnId !== props.columnId);
  if (!clear) model.push({
    columnId: props.columnId, operator: operator.value,
    ...(requiresValue.value ? {
      value: props.kind === 'boolean' ? value.value === 'true' : value.value,
      ...(operator.value === 'between' ? { valueTo: valueTo.value } : {}),
    } : {}),
  });
  props.onChange(model); close();
}
</script>
<template>
  <span ref="root" style="position: relative; display: inline-flex" @click.stop @dblclick.stop @pointerdown.stop @mousedown.stop @keydown.stop="escape">
    <button ref="trigger" type="button" :aria-label="`Filter ${columnId}`" :aria-expanded="open" :aria-controls="open ? popupId : undefined" :aria-pressed="active" @click="request(!open)">⌕</button>
    <Teleport to="body">
      <span v-if="open" :id="popupId" ref="popup" class="comins-table__component-menu-popover" role="dialog" :aria-label="`Filter ${columnId}`" :dir="direction" :data-density="density" :style="[inheritedStyle, position, { position: 'fixed', maxWidth: 'calc(100vw - 16px)', maxHeight: 'calc(100vh - 16px)', overflow: 'auto' }]" @click.stop @dblclick.stop @pointerdown.stop @mousedown.stop @keydown.stop="escape">
        <select v-model="operator" aria-label="Filter operator"><option v-for="item in operators" :key="item" :value="item">{{ item }}</option></select>
        <select v-if="requiresValue && kind === 'boolean'" v-model="value" aria-label="Filter value"><option value="true">true</option><option value="false">false</option></select>
        <input v-else-if="requiresValue" v-model="value" :type="kind === 'date' ? 'date' : kind === 'number' ? 'number' : 'text'" aria-label="Filter value" />
        <input v-if="operator === 'between'" v-model="valueTo" :type="kind === 'date' ? 'date' : 'number'" aria-label="Filter upper value" />
        <button type="button" :disabled="!onChange" @click="apply()">Apply</button><button type="button" :disabled="!onChange" @click="apply(true)">Clear</button><button type="button" @click="close">Cancel</button>
      </span>
    </Teleport>
  </span>
</template>
