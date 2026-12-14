<script setup lang="ts">
defineProps<{ id: string; title: string; description: string }>();
</script>
<template>
  <section class="ui-card feature-option-container" :data-feature-option="id" data-testid="feature-sample-card" role="region">
    <div class="feature-option-container__body" data-testid="feature-option-container">
      <header class="ui-card__header feature-option-copy" data-testid="feature-sample-card-header">
        <h2 class="ui-card__title" data-testid="feature-option-heading">{{ title }}</h2>
        <p class="ui-card__description feature-option-description" data-testid="feature-option-description">{{ description }}</p>
      </header>
      <div class="ui-card__content feature-option-sample" data-testid="feature-sample-card-content">
        <div class="feature-option-sample__inner" data-testid="feature-option-sample"><slot /></div>
      </div>
    </div>
  </section>
</template>
