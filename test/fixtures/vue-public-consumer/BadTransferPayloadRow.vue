<script setup lang="ts">
import { createCominsTableTransferCoordinator } from 'comins-table/vue';
type Row = { id: string; name: string };
createCominsTableTransferCoordinator<Row>({ onTransfer: () => undefined, onTransferRejected: payload => {
  const conflict = payload.rejection?.conflict;
  if (conflict?.kind === 'row') conflict.source.row.missing;
} });
</script>
<template><span /></template>
