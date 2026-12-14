<script setup lang="ts">
import { ref } from 'vue';
const props = defineProps<{ initial: string; label: string }>();
// The consumer owns this draft. Table updates must preserve this component.
const draft = ref(props.initial);
</script>
<template>
  <label class="consumer-editor">
    <input v-model="draft" aria-label="Consumer draft" />
    <span class="consumer-editor__label">{{ label }}</span>
  </label>
</template>
