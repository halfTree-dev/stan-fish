<script setup lang="ts">
withDefaults(
  defineProps<{
    type?: 'button' | 'submit'
    disabled?: boolean
    accent?: boolean
  }>(),
  { type: 'button', disabled: false, accent: false },
)
</script>

<template>
  <button class="inline-button" :class="{ 'is-accent': accent }" :type="type" :disabled="disabled">
    <slot />
  </button>
</template>
