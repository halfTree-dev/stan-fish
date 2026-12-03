<script setup lang="ts">
import { computed } from 'vue'
import { useLogsStore, useSettingsStore } from '../../stores'
import { levelRank, formatLogEntry } from '../../services/logger'
import { formatTimestamp, toLocalInputValue } from '../../lib/time'
import { downloadText } from '../../lib/download'
import InlineButton from '../ui/InlineButton.vue'
import ModalShell from './ModalShell.vue'

const emit = defineEmits<{
  close: []
}>()

const logs = useLogsStore()
const settings = useSettingsStore()

const visible = computed(() => {
  const min = levelRank(settings.value.logLevel)
  return logs.entries.filter((entry) => levelRank(entry.level) >= min)
})

function exportLog(): void {
  const stamp = toLocalInputValue(Date.now()).replace(/[:T]/g, '-')
  downloadText(`logs-${stamp}.txt`, visible.value.map(formatLogEntry).join('\n'))
}
</script>

<template>
  <ModalShell index="05" title="日志" @close="emit('close')">
    <template #actions>
      <InlineButton @click="exportLog()">导出日志</InlineButton>
      <InlineButton @click="emit('close')">退出</InlineButton>
    </template>
    <p class="modal-note">显示等级不低于“{{ settings.value.logLevel.toUpperCase() }}”的条目，共 {{ visible.length }} 条。等级在设置中调整。</p>
    <div class="log-list">
      <p v-if="visible.length === 0" class="empty-note">没有符合条件的日志</p>
      <div v-for="(entry, index) in visible" :key="`${entry.time}-${index}`" class="log-row" :class="`is-${entry.level}`">
        <span class="log-time">{{ formatTimestamp(entry.time) }}</span>
        <span class="log-level">{{ entry.level.toUpperCase() }}</span>
        <span class="log-scope">{{ entry.scope }}</span>
        <span class="log-message">{{ entry.message }}</span>
      </div>
    </div>
  </ModalShell>
</template>
