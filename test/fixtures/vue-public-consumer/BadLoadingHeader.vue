<script setup lang="ts">
import { CominsTable } from 'comins-table/vue';
const data = [{ id: 1, name: 'Name' }];
</script>
<template><CominsTable :data="data" :columns="[{ field: 'name', label: 'Name' }]" :get-row-id="row => row.id" :persist-header-when-empty="'yes'" /></template>
