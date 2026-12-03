<script setup lang="ts">
import { onMounted, ref } from 'vue'
import InlineButton from '../ui/InlineButton.vue'

defineProps<{
  title: string
  message: string
  zIndex: number
  remove: () => void
}>()

const visible = ref(false)

onMounted(() => {
  visible.value = true
})

function close(): void {
  visible.value = false
}
</script>

<template>
  <transition name="popup-fade" @after-leave="remove">
    <div v-show="visible" class="alert-overlay" :style="{ zIndex }" @click.self="close">
      <div class="alert-box" role="alertdialog" aria-modal="true">
        <h2 class="alert-title">{{ title }}</h2>
        <p class="alert-message">{{ message }}</p>
        <InlineButton @click="close">确定</InlineButton>
      </div>
    </div>
  </transition>
</template>
