<script setup lang="ts">
import type { CominsCellComponent } from 'comins-table/vue';
type Row = { id: string; score: number };
const invalid: CominsCellComponent<Row, number> = { type: 'button', props: { checked: true } };
void invalid;
</script>
<template><span /></template>
