<script setup lang="ts">
import { useDevicesStore } from '../../stores'
import PeripheralChips from './PeripheralChips.vue'

const props = defineProps<{
  mode: 'follow' | 'control'
}>()

const devices = useDevicesStore()

function isControlTarget(lowerId: string): boolean {
  return props.mode === 'control' && devices.control.target === lowerId
}

function isDisabled(lowerId: string): boolean {
  return props.mode === 'control' && devices.control.state !== 'idle' && !isControlTarget(lowerId)
}

function rowClass(lowerId: string): Record<string, boolean> {
  return {
    'is-followed': devices.isFollowed(lowerId),
    'is-controlled': isControlTarget(lowerId) && devices.control.state === 'established',
    'is-pending': isControlTarget(lowerId) && devices.control.state === 'pending',
    'is-disabled': isDisabled(lowerId),
  }
}

async function activate(lowerId: string): Promise<void> {
  if (isDisabled(lowerId)) {
    return
  }
  if (props.mode === 'follow') {
    await devices.toggleFollow(lowerId)
  } else {
    await devices.toggleControl(lowerId)
  }
}
</script>

<template>
  <div class="device-list">
    <p v-if="devices.alive.length === 0" class="empty-note">存活列表为空，等待下位机的 alive 广播</p>
    <div
      v-for="(item, index) in devices.alive"
      :key="item.id"
      class="device"
      :class="rowClass(item.id)"
      :tabindex="isDisabled(item.id) ? -1 : 0"
      role="button"
      :aria-disabled="isDisabled(item.id)"
      :aria-pressed="mode === 'follow' ? devices.isFollowed(item.id) : isControlTarget(item.id)"
      @click="activate(item.id)"
      @keydown.enter.prevent="activate(item.id)"
      @keydown.space.prevent="activate(item.id)"
    >
      <div class="device-main">
        <span class="device-index">{{ String(index + 1).padStart(2, '0') }}</span>
        <span class="device-name">{{ item.name }}</span>
        <span class="device-id">{{ item.id }}</span>
      </div>
      <Transition name="fade">
        <PeripheralChips
          v-if="devices.isFollowed(item.id)"
          :lower-id="item.id"
          :disabled="isDisabled(item.id)"
        />
      </Transition>
    </div>
  </div>
</template>
