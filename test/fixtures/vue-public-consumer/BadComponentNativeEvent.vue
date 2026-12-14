<script setup lang="ts">
import type { CominsCellComponent } from 'comins-table/vue';
type Row = { id: string; score: number };
const invalid: CominsCellComponent<Row, number> = { type: 'input', props: { onFocus: 'code' } };
void invalid;
</script>
<template><span /></template>
