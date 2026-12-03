<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'

defineProps<{
  index: string
  title: string
}>()

const emit = defineEmits<{
  close: []
}>()

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    emit('close')
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <div class="modal" role="dialog" aria-modal="true" :aria-label="title">
    <header class="modal-head">
      <span class="modal-index">{{ index }}</span>
      <span class="modal-rule" />
      <h2 class="modal-title">{{ title }}</h2>
    </header>
    <div class="modal-body">
      <slot />
    </div>
    <footer class="modal-foot">
      <slot name="actions" />
    </footer>
  </div>
</template>
