import { computed, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import type { LogEntry } from '../services/logger'

export const useLogsStore = defineStore('logs', () => {
  const entries = shallowRef<LogEntry[]>([])
  const count = computed(() => entries.value.length)

  function replace(list: readonly LogEntry[]): void {
    entries.value = [...list]
  }

  function push(entry: LogEntry): void {
    entries.value = [...entries.value, entry]
  }

  function clear(): void {
    entries.value = []
  }

  return { entries, count, replace, push, clear }
})
