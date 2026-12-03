<script setup lang="ts">
// MainView.vue
// 主显示界面的入口 vue 文件
import { onBeforeUnmount, onMounted, ref } from 'vue'
import ToolBar from '../components/toolbar/ToolBar.vue'
import type { TabId } from '../components/toolbar/tabs'
import ConnectionModal from '../components/modals/ConnectionModal.vue'
import DevicesModal from '../components/modals/DevicesModal.vue'
import ControlModal from '../components/modals/ControlModal.vue'
import ObservationModal from '../components/modals/ObservationModal.vue'
import LogModal from '../components/modals/LogModal.vue'
import SettingsModal from '../components/modals/SettingsModal.vue'
import WindowLayer from '../components/windows/WindowLayer.vue'
import { useWindowsStore } from '../stores'
import { input } from '../services/runtime'

const windows = useWindowsStore()

// active 储存当前起用的工具栏选项
const active = ref<TabId | null>(null)

function toggle(tab: TabId): void {
  active.value = active.value === tab ? null : tab
}

function close(): void {
  active.value = null
}

onMounted(() => {
  input.start()
})

onBeforeUnmount(() => {
  input.stop()
})
</script>

<template>
  <div class="main">
    <!-- 工具栏 -->
    <ToolBar :active="active" @select="toggle" />

    <!-- 操作面板 -->
    <section class="workspace" :class="{ 'is-empty': windows.isEmpty }">
      <Transition name="fade">
        <span v-if="windows.isEmpty" class="workspace-mark" aria-hidden="true">STAN-FISH</span>
      </Transition>
      <WindowLayer />
    </section>


    <!-- 选项弹窗 -->
    <Transition name="fade" mode="out-in">
      <ConnectionModal v-if="active === 'connection'" @close="close" />
      <DevicesModal v-else-if="active === 'devices'" @close="close" />
      <ControlModal v-else-if="active === 'control'" @close="close" />
      <ObservationModal v-else-if="active === 'observation'" @close="close" />
      <LogModal v-else-if="active === 'logs'" @close="close" />
      <SettingsModal v-else-if="active === 'settings'" @close="close" />
    </Transition>
  </div>
</template>
