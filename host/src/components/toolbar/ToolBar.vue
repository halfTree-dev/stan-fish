<script setup lang="ts">
// ToolBar.vue
// 工具栏
import { computed } from 'vue'
import { useConnectionStore, useDevicesStore } from '../../stores'
import { TABS, type TabId } from './tabs'
import ToolMarker from '../ui/ToolMarker.vue'

defineProps<{
  active: TabId | null
}>()

const emit = defineEmits<{
  select: [tab: TabId]
}>()

const connection = useConnectionStore()
const devices = useDevicesStore()

// deviceCount 是字符串："关注数/存活数"
const deviceCount = computed(() => `${devices.followedCount}/${devices.aliveCount}`)

// 返回连接状态以供面板显示
function isConnected(tab: TabId): boolean {
  if (tab === 'connection') {
    return connection.isConnected
  }
  if (tab === 'control') {
    return devices.isControlling
  }
  return false
}

// select 事件在点击面板时触发，引起 MainView 执行 toggle 方法
function select(tab: TabId): void {
  emit('select', tab)
}
</script>

<template>
  <nav class="toolbar" aria-label="主操作工具栏">
    <!-- 逐个显示表单 -->
    <button
      v-for="tab in TABS"
      :key="tab.id"
      type="button"
      class="tool-tab"
      :class="{ 'is-active': active === tab.id }"
      :aria-pressed="active === tab.id"
      @click="select(tab.id)"
    >
      <span class="tool-index">{{ tab.index }}</span>
      <span class="tool-label">{{ tab.label }}</span>
      <ToolMarker
        v-if="tab.id === 'connection' || tab.id === 'control'"
        :kind="tab.id === 'control' ? 'control' : 'connection'"
        :on="isConnected(tab.id)"
      />
      <span v-else-if="tab.id === 'devices'" class="tool-count">{{ deviceCount }}</span>
    </button>
  </nav>
</template>
