<script setup lang="ts">
import { createCominsTableTransferCoordinator } from 'comins-table/vue';
type Row = { id: string; name: string };
createCominsTableTransferCoordinator<Row>({ onTransfer: () => undefined, onTransferRejected: payload => {
  if (payload.kind === 'row') { const invalid: 'group' | undefined = payload.rejection?.kind; void invalid; }
} });
</script>
<template><span /></template>
