import { computed, shallowRef } from 'vue'
import { defineStore } from 'pinia'
import type { Snapshot } from '../services/snapshot'

export const useSnapshotsStore = defineStore('snapshots', () => {
  const items = shallowRef<Snapshot[]>([])
  const count = computed(() => items.value.length)
  const isEmpty = computed(() => items.value.length === 0)
  const oldest = computed(() => items.value[0]?.timestamp ?? null)
  const newest = computed(() => items.value.at(-1)?.timestamp ?? null)

  function sync(list: readonly Snapshot[]): void {
    items.value = [...list]
  }

  return { items, count, isEmpty, oldest, newest, sync }
})
