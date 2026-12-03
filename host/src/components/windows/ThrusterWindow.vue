<script setup lang="ts">
import { computed } from 'vue'
import { useDevicesStore } from '../../stores'
import { percent, thrusterValues } from '../../lib/mixing'

const props = defineProps<{
  lowerId: string
}>()

const CENTER = 100
const RADIUS = 86

const devices = useDevicesStore()

const markerId = `thruster-arrow-${props.lowerId}`
const values = computed(() => thrusterValues(devices.feedbackOf(props.lowerId, 'thruster')))
const input = computed(() => devices.input)
const operable = computed(() => devices.isControlTarget(props.lowerId))

const hasInput = computed(() => input.value.x !== 0 || input.value.y !== 0)
const arrowEnd = computed(() => ({ x: CENTER + input.value.x * RADIUS, y: CENTER - input.value.y * RADIUS }))

function fill(value: number | null): Record<string, string> {
  if (value === null) {
    return { top: '50%', height: '0%' }
  }
  const size = Math.min(1, Math.abs(value)) * 50
  return value > 0 ? { top: `${50 - size}%`, height: `${size}%` } : { top: '50%', height: `${size}%` }
}

function statusLine(): string {
  const parts: string[] = []
  if (input.value.gamepadConnected) {
    parts.push(input.value.gamepadName ? `手柄 ${input.value.gamepadName} 已连接` : '手柄已连接')
  } else {
    parts.push('未检测到手柄')
  }
  parts.push('键盘 W/A/S/D')
  parts.push(operable.value ? '可操作' : '只读，未取得控制')
  return parts.join(' · ')
}
</script>

<template>
  <div class="thruster">
    <div class="thruster-bar">
      <span class="thruster-value">{{ percent(values.left) }}</span>
      <div class="bar">
        <span class="bar-center" />
        <span class="bar-fill" :style="fill(values.left)" />
      </div>
      <span class="thruster-label">推进器 1</span>
    </div>

    <svg class="thruster-dial" viewBox="0 0 200 200" role="img" aria-label="当前输入方向">
      <defs>
        <marker :id="markerId" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M 0 0 L 10 5 L 0 10 z" class="dial-tip" />
        </marker>
      </defs>
      <circle :cx="CENTER" :cy="CENTER" :r="RADIUS" class="dial-ring" />
      <line :x1="CENTER - RADIUS" :y1="CENTER" :x2="CENTER + RADIUS" :y2="CENTER" class="dial-axis" />
      <line :x1="CENTER" :y1="CENTER - RADIUS" :x2="CENTER" :y2="CENTER + RADIUS" class="dial-axis" />
      <line
        v-if="hasInput"
        :x1="CENTER"
        :y1="CENTER"
        :x2="arrowEnd.x"
        :y2="arrowEnd.y"
        class="dial-arrow"
        :marker-end="`url(#${markerId})`"
      />
      <circle v-else :cx="CENTER" :cy="CENTER" r="4" class="dial-dot" />
    </svg>

    <div class="thruster-bar">
      <span class="thruster-value">{{ percent(values.right) }}</span>
      <div class="bar">
        <span class="bar-center" />
        <span class="bar-fill" :style="fill(values.right)" />
      </div>
      <span class="thruster-label">推进器 2</span>
    </div>

    <p class="thruster-status">{{ statusLine() }}</p>
  </div>
</template>
