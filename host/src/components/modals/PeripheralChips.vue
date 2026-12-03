<script setup lang="ts">
import { PERIPHERALS } from '../../lib/peripherals'
import { useWindowsStore } from '../../stores'

withDefaults(
  defineProps<{
    lowerId: string
    disabled?: boolean
  }>(),
  { disabled: false },
)

const windows = useWindowsStore()
</script>

<template>
  <div class="chips" @click.stop @keydown.stop>
    <button
      v-for="item in PERIPHERALS"
      :key="item.device"
      type="button"
      class="chip"
      :class="{ 'is-on': windows.isOpen(lowerId, item.device) }"
      :disabled="disabled"
      :title="item.label"
      :aria-pressed="windows.isOpen(lowerId, item.device)"
      @click="windows.toggle(lowerId, item.device)"
    >
      {{ item.label }}
    </button>
  </div>
</template>
