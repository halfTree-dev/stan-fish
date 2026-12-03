<script setup lang="ts">
defineProps<{
  index: string
  text: string
}>()
</script>

<template>
  <div class="section-label">
    <span class="section-index">{{ index }}</span>
    <span class="section-rule" />
    <span class="section-text">{{ text }}</span>
  </div>
</template>
