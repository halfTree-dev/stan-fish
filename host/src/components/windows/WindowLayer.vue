<script setup lang="ts">
import { useDevicesStore, useWindowsStore } from '../../stores'
import { peripheralLabel } from '../../lib/peripherals'
import WindowFrame from './WindowFrame.vue'
import ThrusterWindow from './ThrusterWindow.vue'
import MagnetWindow from './MagnetWindow.vue'
import LightWindow from './LightWindow.vue'
import { HELP_TEXTS } from './HELP_TEXTS'

const windows = useWindowsStore()
const devices = useDevicesStore()

function title(item: { kind: string; lowerId: string }): string {
  return `${peripheralLabel(item.kind)}(${devices.nameOf(item.lowerId)})`
}
</script>

<template>
  <WindowFrame
    v-for="item in windows.items"
    :key="item.id"
    :item="item"
    :title="title(item)"
    :help="HELP_TEXTS[item.kind]"
    :readonly="!devices.isControlTarget(item.lowerId)"
  >
    <ThrusterWindow v-if="item.kind === 'thruster'" :lower-id="item.lowerId" />
    <MagnetWindow v-else-if="item.kind === 'magnet'" :lower-id="item.lowerId" />
    <LightWindow v-else-if="item.kind === 'light'" :lower-id="item.lowerId" />
    <p v-else class="window-note">{{ peripheralLabel(item.kind) }} 弹窗内容在后续阶段实现</p>
  </WindowFrame>
</template>
