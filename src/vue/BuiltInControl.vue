<script setup lang="ts" generic="TPayload extends object">
import { computed, onUnmounted, onUpdated, ref, watch, type VNodeChild } from 'vue';
import { createRenderArea } from './render-content';
import { releaseRadioAfterDOM, type RadioScope, type RadioIdentity, type RadioLease } from './radio-identity';
import { validateComponentOptions, validateComponentProps } from './component-validation';
import type { ComponentConfig, ComponentNativeProps } from './component-types';
const props = defineProps<{ component: Exclude<ComponentConfig<TPayload>, { type: 'menu' | 'virtual-list' }>; payload: TPayload; radioScope?: RadioScope; radioIdentity?: RadioIdentity }>();
const Content = createRenderArea<{ content: VNodeChild }>();
const native = computed(() => {
  const value: ComponentNativeProps = typeof props.component.props === 'function' ? props.component.props(props.payload) : props.component.props ?? {};
  validateComponentProps(value, props.component.type); return value;
});
const attributes = computed(() => {
  const owned = new Set(['children', 'class', 'style', 'defaultValue', 'checked', 'defaultChecked', 'type', 'height', 'itemHeight', 'limit', 'more', 'searchable', 'onClick', 'onKeydown', 'onMousedown', 'onPointerdown']);
  const type = props.component.type;
  if (type !== 'button' && type !== 'toggle') owned.add('value');
  if (type === 'progress') owned.add('max');
  if (type === 'input') { owned.add('onInput'); owned.add('onBlur'); }
  if (type === 'input' || type === 'checkbox' || type === 'select') owned.add('onChange');
  // 일반 listener는 실제 요소에 바인딩하고, 내부 상태를 갱신하는 listener만 합성한다.
  return Object.fromEntries(Object.entries(native.value).filter(([key]) => !owned.has(key)));
});
const options = computed(() => {
  const component = props.component;
  if (component.type !== 'radio' && component.type !== 'select') return [];
  const value = typeof component.options === 'function' ? component.options(props.payload) : component.options;
  validateComponentOptions(value); return value;
});
const input = ref<HTMLInputElement>();
const draft = ref(''); let committed = '';
watch(() => String(native.value.value ?? native.value.defaultValue ?? ''), value => { draft.value = value; committed = value; }, { immediate: true });
const checked = ref(Boolean(native.value.checked ?? native.value.defaultChecked));
watch(() => native.value.checked, value => { if (value !== undefined) checked.value = value; });
type Reservation = { scope: RadioScope; lease: RadioLease; elements: Set<HTMLInputElement> };
let reservation: Reservation | undefined;
let currentKey: string | undefined;
const retired: Reservation[] = [];
const radioName = ref<string>();
const radioGroup = ref<HTMLElement>();
const radioRef = ref<(element: unknown) => void>();
watch(() => [props.component.type, props.radioScope, JSON.stringify(props.radioIdentity)] as const, () => {
  const current = reservation;
  if (props.component.type === 'radio') {
    if (!props.radioScope || !props.radioIdentity) throw new Error('Built-in radio requires an internal identity');
    if (current?.scope === props.radioScope && current.lease.name === radioName.value
      && currentKey === JSON.stringify(props.radioIdentity)) return;
    const next = { scope: props.radioScope, lease: props.radioScope.acquire(props.radioIdentity), elements: new Set<HTMLInputElement>() };
    reservation = next; radioName.value = next.lease.name;
    // A callback captures its own lease even when Vue clears an old template ref after a prop patch.
    radioRef.value = element => { if (element) next.elements.add(element as HTMLInputElement); };
    currentKey = JSON.stringify(props.radioIdentity);
  } else { reservation = undefined; radioName.value = undefined; radioRef.value = undefined; currentKey = undefined; }
  if (current) retired.push(current);
}, { immediate: true, flush: 'sync' });
function releaseRetired() {
  for (const item of retired.splice(0)) releaseRadioAfterDOM(item.lease, item.elements);
}
onUpdated(() => {
  releaseRetired();
  if (reservation) for (const element of reservation.elements) {
    // KeepAlive may update in a detached tree; only discard inputs no longer owned by this group.
    if (!radioGroup.value?.contains(element) || element.name !== reservation.lease.name) reservation.elements.delete(element);
  }
});
onUnmounted(() => { if (reservation) retired.push(reservation); reservation = undefined; releaseRetired(); });
const selected = computed(() => native.value.value ?? native.value.defaultValue ?? ('value' in props.payload ? props.payload.value : undefined));
const progress = computed(() => { const value = Number(native.value.value ?? 0), max = Number(native.value.max ?? 100); return { value: Number.isFinite(value) ? value : 0, max: Number.isFinite(max) ? Math.max(1, max) : 100 }; });
function invoke(name: string, event: Event) {
  const callback = Reflect.get(native.value, name) as unknown;
  if (typeof callback === 'function') callback(event);
}
function commit(event: FocusEvent | KeyboardEvent) {
  if (native.value.disabled || native.value.readonly || props.component.type !== 'input' || draft.value === committed) return;
  committed = draft.value;
  props.component.onChange?.({ ...props.payload, event, value: draft.value });
  props.component.onValueChange?.({ ...props.payload, value: draft.value });
}
function key(event: KeyboardEvent) {
  invoke('onKeydown', event);
  if (props.component.type === 'input' && event.key === 'Enter' && !event.isComposing && !event.defaultPrevented) { event.preventDefault(); commit(event); input.value?.blur(); }
}
function click(event: MouseEvent) {
  if (native.value.disabled) return;
  invoke('onClick', event);
  if (props.component.type === 'button') props.component.onClick?.({ ...props.payload, event });
  if (props.component.type === 'toggle' && !event.defaultPrevented) { checked.value = !checked.value; props.component.onCheckedChange?.({ ...props.payload, checked: checked.value }); }
}
function change(event: Event) {
  if (native.value.disabled) return;
  if (props.component.type !== 'radio') invoke('onChange', event);
  const component = props.component;
  if (component.type === 'checkbox') { checked.value = (event.target as HTMLInputElement).checked; component.onCheckedChange?.({ ...props.payload, checked: checked.value }); }
  if (component.type === 'select' || component.type === 'radio') component.onValueChange?.({ ...props.payload, value: (event.target as HTMLInputElement | HTMLSelectElement).value });
}
</script>
<template>
  <span style="display: contents" @click.stop @mousedown.stop @pointerdown.stop @keydown.stop @contextmenu.stop>
    <input v-if="component.type === 'input'" ref="input" v-bind="attributes" :type="native.type ?? 'text'" :class="['comins-table__component comins-table__component-input', native.class]" :style="native.style" :value="draft"
      @input="draft = ($event.target as HTMLInputElement).value; invoke('onInput', $event)" @change="invoke('onChange', $event)" @click="click" @blur="invoke('onBlur', $event); commit($event)" @keydown="key" @mousedown="invoke('onMousedown', $event)" @pointerdown="invoke('onPointerdown', $event)" />
    <input v-else-if="component.type === 'checkbox'" v-bind="attributes" type="checkbox" :class="['comins-table__component comins-table__component-checkbox', native.class]" :style="native.style" :checked="checked" :value="native.value" @change="change" @click="click" @keydown="key" @mousedown="invoke('onMousedown', $event)" @pointerdown="invoke('onPointerdown', $event)" />
    <button v-else-if="component.type === 'button' || component.type === 'toggle'" v-bind="attributes" :type="native.type === 'submit' || native.type === 'reset' ? native.type : 'button'" :class="[`comins-table__component comins-table__component-${component.type}`, native.class]" :style="native.style" :aria-pressed="component.type === 'toggle' ? checked : native['aria-pressed']" @click="click" @keydown="key" @mousedown="invoke('onMousedown', $event)" @pointerdown="invoke('onPointerdown', $event)">
      <Content :payload="{ content: native.children }" :default-render="() => component.type === 'toggle' && (native.children === 'ON' || native.children === 'OFF') ? checked ? 'ON' : 'OFF' : native.children" />
    </button>
    <select v-else-if="component.type === 'select'" v-bind="attributes" :class="['comins-table__component comins-table__component-select', native.class]" :style="native.style" :value="selected" @change="change" @click="click" @keydown="key" @mousedown="invoke('onMousedown', $event)" @pointerdown="invoke('onPointerdown', $event)">
      <option v-for="(option, index) in options" :key="index" :value="String(option.value)" :disabled="option.disabled"><Content :payload="{ content: option.label }" :default-render="() => option.label" /></option>
    </select>
    <span v-else-if="component.type === 'radio'" ref="radioGroup" v-bind="attributes" role="radiogroup" :class="['comins-table__component comins-table__component-radio', native.class]" :style="native.style" @click="click" @keydown="key" @mousedown="invoke('onMousedown', $event)" @pointerdown="invoke('onPointerdown', $event)">
      <label v-for="(option, index) in options" :key="index"><input :ref="radioRef" type="radio" :name="radioName" :value="String(option.value)" :checked="selected !== undefined && String(selected) === String(option.value)" :disabled="native.disabled || option.disabled" @change="change" /><Content :payload="{ content: option.label }" :default-render="() => option.label" /></label>
    </span>
    <div v-else v-bind="attributes" role="progressbar" :class="['comins-table__component comins-table__component-progress', native.class]" :style="native.style" :aria-valuemin="0" :aria-valuemax="progress.max" :aria-valuenow="progress.value" @click="click" @keydown="key" @mousedown="invoke('onMousedown', $event)" @pointerdown="invoke('onPointerdown', $event)"><span :style="{ width: `${Math.max(0, Math.min(100, progress.value / progress.max * 100))}%` }" /></div>
  </span>
</template>
