<script setup lang="ts" generic="TData extends object">
import type { VNodeChild } from 'vue';
import type { CominsVisibleTreeRow } from '../tree';
import type { CominsTreeSlotPayload } from './types';
import { createRenderArea } from './render-content';
import { CominsTreeDisclosureIcon } from './icons';

const props = defineProps<{
  entry: CominsVisibleTreeRow<TData>;
  defaultRender: () => VNodeChild;
  leading?: (payload: CominsTreeSlotPayload<TData>) => VNodeChild;
  content?: (payload: CominsTreeSlotPayload<TData>) => VNodeChild;
  trailing?: (payload: CominsTreeSlotPayload<TData>) => VNodeChild;
  onToggle: () => void;
}>();
const Area = createRenderArea<CominsVisibleTreeRow<TData>>();
function control(event: Event) {
  const target = event.target instanceof Element ? event.target : null;
  const label = target?.closest('label');
  const owner = label instanceof HTMLLabelElement && label.control ? label : target?.closest('input,textarea,select,button,a[href],[contenteditable]:not([contenteditable="false"]),[tabindex],[role="button"],[role="checkbox"],[role="switch"],[role="menuitem"]');
  if (owner && event.currentTarget instanceof Element && event.currentTarget.contains(owner)) event.stopPropagation();
}
const boundary = Object.fromEntries(['Click', 'Dblclick', 'Contextmenu', 'Mousedown', 'Pointerdown', 'Keydown', 'Keyup', 'Copy', 'Paste'].map(name => [`on${name}`, control]));
</script>
<template>
  <span class="comins-tree-cell-content" :class="{ 'comins-tree-cell-content--slots': leading || content || trailing }" :style="{ '--comins-tree-depth': entry.depth }">
    <button v-if="entry.hasChildren" type="button" class="comins-tree-expander" :aria-expanded="entry.expanded" aria-label="Toggle tree row"
      :data-testid="`tree-expander-${String(entry.rowId)}`" @click.stop.prevent="props.onToggle" @mousedown.stop @pointerdown.stop @keydown.stop><CominsTreeDisclosureIcon :expanded="entry.expanded" /></button>
    <span v-else aria-hidden="true" class="comins-tree-expander-spacer" />
    <span v-if="leading" class="comins-tree-slot comins-tree-slot--leading" data-comins-tree-slot="leading" v-bind="boundary">
      <Area :payload="entry" :slot="leading" :default-render="defaultRender" />
    </span>
    <span class="comins-tree-cell-value">
      <span v-if="content" class="comins-tree-slot comins-tree-slot--content" data-comins-tree-slot="content" v-bind="boundary">
        <Area :payload="entry" :slot="content" :default-render="defaultRender" />
      </span>
      <Area v-else :payload="entry" :default-render="defaultRender" />
    </span>
    <span v-if="trailing" class="comins-tree-slot comins-tree-slot--trailing" data-comins-tree-slot="trailing" v-bind="boundary">
      <Area :payload="entry" :slot="trailing" :default-render="defaultRender" />
    </span>
  </span>
</template>
