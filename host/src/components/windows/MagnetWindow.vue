<script setup lang="ts">
import { computed, ref } from 'vue'
import { useDevicesStore } from '../../stores'
import { switchState } from '../../lib/mixing'
import InlineButton from '../ui/InlineButton.vue'
import { usePendingSwitch } from './usePendingSwitch'

const props = defineProps<{
  lowerId: string
}>()

const devices = useDevicesStore()
const requested = ref<boolean | null>(null)

const feedback = computed(() => devices.feedbackOf(props.lowerId, 'magnet'))
const enabled = computed(() => switchState(feedback.value))
const operable = computed(() => devices.isControlTarget(props.lowerId))

const { pending, request } = usePendingSwitch({
  device: 'magnet',
  lowerId: () => props.lowerId,
  matches: (value) => switchState(value) !== null && switchState(value) === requested.value,
})

async function toggle(): Promise<void> {
  if (!operable.value || pending.value) {
    return
  }
  requested.value = !(enabled.value ?? false)
  await request([{ enable: requested.value }])
}

function stateText(): string {
  if (enabled.value === null) {
    return '状态未知'
  }
  return enabled.value ? '已启用' : '已停用'
}
</script>

<template>
  <div class="switch-panel">
    <div class="switch-row" :class="{ 'is-readonly': !operable }">
      <div class="switch-text">
        <span class="switch-label">电磁铁</span>
        <span class="switch-state">{{ stateText() }}</span>
        <span v-if="pending" class="switch-pending">等待下位机确认…</span>
      </div>
      <InlineButton :accent="enabled === true" :disabled="!operable || pending" @click="toggle">
        {{ enabled ? '电磁铁启用' : '电磁铁停用' }}
      </InlineButton>
    </div>
  </div>
</template>
