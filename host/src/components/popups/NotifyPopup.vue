<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from 'vue'

const props = defineProps<{
  title: string
  message: string
  duration?: number
  remove: () => void
}>()

const DEFAULT_DURATION = 3000
const visible = ref(false)
let timer: ReturnType<typeof setTimeout> | null = null

onMounted(() => {
  visible.value = true
  if (props.duration !== 0) {
    timer = setTimeout(() => {
      visible.value = false
    }, props.duration ?? DEFAULT_DURATION)
  }
})

onBeforeUnmount(() => {
  if (timer !== null) {
    clearTimeout(timer)
  }
})
</script>

<template>
  <transition name="notify-slide" @after-leave="remove">
    <div v-show="visible" class="notify-popup" role="status">
      <h3 class="notify-title">{{ title }}</h3>
      <p class="notify-message">{{ message }}</p>
    </div>
  </transition>
</template>
