<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useId, watch } from 'vue';
const props = defineProps<{ label: string; values: string[]; options: { label: string; value: string }[]; testId: string }>();
const emit = defineEmits<{ change: [values: string[]] }>();
const open = ref(false);
const trigger = ref<HTMLButtonElement>();
const popover = ref<HTMLElement>();
const position = ref({ left: '0px', top: '0px', minWidth: '220px' });
const id = useId();
function update() {
  const rect = trigger.value?.getBoundingClientRect();
  if (rect) position.value = { left: `${rect.left}px`, top: `${rect.bottom + 6}px`, minWidth: `${Math.max(rect.width, 220)}px` };
}
function outside(event: PointerEvent) { if (!trigger.value?.contains(event.target as Node) && !popover.value?.contains(event.target as Node)) open.value = false; }
function key(event: KeyboardEvent) { if (event.key === 'Escape') { open.value = false; trigger.value?.focus(); } }
function cleanup() {
  document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', key);
  document.removeEventListener('scroll', update, true); window.removeEventListener('resize', update);
}
watch(open, async value => {
  cleanup();
  if (!value) return;
  update();
  document.addEventListener('pointerdown', outside); document.addEventListener('keydown', key);
  document.addEventListener('scroll', update, true); window.addEventListener('resize', update);
  await nextTick();
});
onBeforeUnmount(cleanup);
function toggle(value: string) { emit('change', props.values.includes(value) ? props.values.filter(item => item !== value) : [...props.values, value]); }
</script>
<template>
  <div class="ui-multi-select">
    <button ref="trigger" type="button" class="ui-selectbox-trigger" :data-testid="`${testId}-trigger`" :aria-expanded="open" aria-haspopup="dialog" :aria-controls="open ? id : undefined" @click="open = !open">
      <span class="ui-selectbox-trigger__label">{{ label }}</span><strong>{{ values.length }}개 컬럼</strong><span class="ui-selectbox-trigger__chevron" aria-hidden="true" />
    </button>
    <Teleport to="body">
      <div v-if="open" :id="id" ref="popover" role="dialog" :aria-label="label" class="ui-selectbox-popover ui-selectbox-popover--fixed" :style="position" :data-testid="`${testId}-content`">
        <label v-for="option in options" :key="option.value" class="ui-selectbox-option" :data-testid="`${testId}-option-${option.value}`">
          <input type="checkbox" :checked="values.includes(option.value)" @change="toggle(option.value)" />
          <span class="ui-selectbox-option__check" aria-hidden="true" :data-selected="values.includes(option.value) ? 'true' : undefined" /><span>{{ option.label }}</span>
        </label>
      </div>
    </Teleport>
  </div>
</template>
