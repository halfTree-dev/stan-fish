<script setup lang="ts">
import { useDevicesStore, useWindowsStore } from '../../stores'
import { peripheralLabel } from '../../lib/peripherals'
import WindowFrame from './WindowFrame.vue'
import ThrusterWindow from './ThrusterWindow.vue'
import MagnetWindow from './MagnetWindow.vue'
import LightWindow from './LightWindow.vue'
import GnssWindow from './GnssWindow.vue'
import CameraWindow from './CameraWindow.vue'
import { HELP_TEXTS } from './HELP_TEXTS'

const windows = useWindowsStore()
const devices = useDevicesStore()

function title(item: { kind: string; lowerId: string }): string {
  return `${peripheralLabel(item.kind)}(${devices.nameOf(item.lowerId)})`
}

function isOperable(item: { kind: string; lowerId: string }): boolean {
  return item.kind === 'gnss' || item.kind === 'camera' || devices.isControlTarget(item.lowerId)
}
</script>

<template>
  <TransitionGroup name="fade">
    <WindowFrame
      v-for="item in windows.items"
      :key="item.id"
      :item="item"
      :title="title(item)"
      :help="HELP_TEXTS[item.kind]"
      :readonly="!isOperable(item)"
      :flush="item.kind === 'gnss' || item.kind === 'camera'"
    >
      <ThrusterWindow v-if="item.kind === 'thruster'" :lower-id="item.lowerId" />
      <MagnetWindow v-else-if="item.kind === 'magnet'" :lower-id="item.lowerId" />
      <LightWindow v-else-if="item.kind === 'light'" :lower-id="item.lowerId" />
      <GnssWindow v-else-if="item.kind === 'gnss'" :lower-id="item.lowerId" />
      <CameraWindow v-else-if="item.kind === 'camera'" :lower-id="item.lowerId" />
    </WindowFrame>
  </TransitionGroup>
</template>
