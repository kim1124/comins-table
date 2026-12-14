<script setup lang="ts">
import { computed, h, nextTick, onMounted, ref, watch, type VNodeChild } from 'vue';

const props = defineProps<{ content: VNodeChild; x: number; y: number }>();
const element = ref<HTMLElement>();
const placement = ref<'above' | 'below'>('below');
const left = ref(props.x + 12);
const top = ref(props.y + 12);
const style = computed(() => ({ left: `${left.value}px`, top: `${top.value}px` }));
const Content = () => h('span', { class: 'comins-tooltip-surface__content' }, [props.content]);

async function position() {
  await nextTick();
  const node = element.value;
  if (!node) return;
  const bounds = node.getBoundingClientRect();
  const margin = 8;
  const offset = 12;
  const below = props.y + offset + bounds.height <= window.innerHeight - margin;
  placement.value = below ? 'below' : 'above';
  left.value = Math.min(Math.max(margin, props.x + offset), Math.max(margin, window.innerWidth - bounds.width - margin));
  top.value = below ? props.y + offset : Math.max(margin, props.y - bounds.height - offset);
}
onMounted(position);
watch(() => [props.content, props.x, props.y], position);
</script>
<template>
  <div ref="element" role="status" aria-atomic="true" aria-live="polite" class="comins-pointer-tooltip"
    data-testid="transfer-rejection-tooltip" :data-placement="placement" :style="style">
    <div class="comins-tooltip-surface comins-tooltip-surface--danger">
      <span class="comins-tooltip-surface__icon" aria-hidden="true"><span class="comins-tooltip-surface__warning">!</span></span>
      <Content />
    </div>
  </div>
</template>
