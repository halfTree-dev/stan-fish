<script setup lang="ts">
import { useDevicesStore, useWindowsStore } from '../../stores'
import { peripheralLabel } from '../../lib/peripherals'

const windows = useWindowsStore()
const devices = useDevicesStore()

function title(item: { kind: string; lowerId: string }): string {
  return `${peripheralLabel(item.kind)}(${devices.nameOf(item.lowerId)})`
}

function boxStyle(item: { x: number; y: number; width: number; height: number; z: number }): Record<string, string> {
  return {
    left: `${item.x}px`,
    top: `${item.y}px`,
    width: `${item.width}px`,
    height: `${item.height}px`,
    zIndex: String(item.z),
  }
}
</script>

<template>
  <div
    v-for="item in windows.items"
    :key="item.id"
    class="window"
    :style="boxStyle(item)"
    @pointerdown="windows.focus(item.id)"
  >
    <header class="window-head">
      <span>{{ title(item) }}</span>
      <button type="button" class="window-close" aria-label="关闭" @click="windows.close(item.id)">×</button>
    </header>
    <div class="window-body">
      <p class="window-note">{{ peripheralLabel(item.kind) }} 弹窗内容在后续阶段实现</p>
    </div>
  </div>
</template>
