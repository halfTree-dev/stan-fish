<script setup lang="ts">
import { computed, ref } from 'vue'
import { useDevicesStore } from '../../stores'
import { switchState } from '../../lib/mixing'
import InlineButton from '../ui/InlineButton.vue'
import { usePendingSwitch } from './usePendingSwitch'

const props = defineProps<{
  lowerId: string
}>()

const LIGHTS = [1, 2] as const

const devices = useDevicesStore()
const requested = ref<Record<number, boolean>>({})

const feedback = computed(() => devices.feedbackOf(props.lowerId, 'light'))
const operable = computed(() => devices.isControlTarget(props.lowerId))

function stateOf(id: number): boolean | null {
  return switchState(feedback.value, id)
}

function switches(id: number) {
  return usePendingSwitch({
    device: 'light',
    lowerId: () => props.lowerId,
    matches: (value) => switchState(value, id) !== null && switchState(value, id) === requested.value[id],
  })
}

const first = switches(1)
const second = switches(2)

function pendingOf(id: number): boolean {
  return id === 1 ? first.pending.value : second.pending.value
}

async function toggle(id: number): Promise<void> {
  if (!operable.value || pendingOf(id)) {
    return
  }
  requested.value = { ...requested.value, [id]: !(stateOf(id) ?? false) }
  const target = id === 1 ? first : second
  await target.request([{ id, enable: requested.value[id] }])
}

function stateText(id: number): string {
  const state = stateOf(id)
  return state === null ? '状态未知' : state ? '已点亮' : '已熄灭'
}
</script>

<template>
  <div class="switch-panel">
    <div v-for="id in LIGHTS" :key="id" class="switch-row" :class="{ 'is-readonly': !operable }">
      <div class="switch-text">
        <span class="switch-label">警示灯 {{ id }}</span>
        <span class="switch-state">{{ stateText(id) }}</span>
        <span v-if="pendingOf(id)" class="switch-pending">等待下位机确认…</span>
      </div>
      <InlineButton :accent="stateOf(id) === true" :disabled="!operable || pendingOf(id)" @click="toggle(id)">
        {{ stateOf(id) ? '警示灯启用' : '警示灯停用' }}
      </InlineButton>
    </div>
  </div>
</template>
