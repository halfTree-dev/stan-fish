<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useDevicesStore, useSnapshotsStore } from '../../stores'
import { filterSnapshots, knownDevices, selectionKey, snapshotCsvRows, snapshotHead } from '../../lib/snapshotFilter'
import { PERIPHERAL_DEVICES, peripheralLabel } from '../../lib/peripherals'
import { formatTimestamp, fromLocalInputValue, toLocalInputValue } from '../../lib/time'
import { CSV_BOM, toCsv } from '../../lib/csv'
import { downloadText } from '../../lib/download'
import type { Snapshot } from '../../services/snapshot'
import InlineButton from '../ui/InlineButton.vue'
import ModalShell from './ModalShell.vue'

interface AppliedFilter {
  readonly from: number
  readonly to: number
  readonly keys: readonly string[]
}

const emit = defineEmits<{
  close: []
}>()

const snapshots = useSnapshotsStore()
const devices = useDevicesStore()

const fromInput = ref('')
const toInput = ref('')
const rangeError = ref('')
const selection = reactive(new Set<string>())
const applied = ref<AppliedFilter | null>(null)
const filterOpen = ref(true)
const detail = ref<Snapshot | null>(null)

const known = computed(() => knownDevices(snapshots.items, devices.followed))
const rows = computed(() => {
  if (applied.value === null) {
    return snapshots.items
  }
  return filterSnapshots(
    snapshots.items,
    { from: applied.value.from, to: applied.value.to },
    new Set(applied.value.keys),
  )
})

function resetRange(): void {
  fromInput.value = toLocalInputValue(snapshots.oldest ?? Date.now())
  toInput.value = toLocalInputValue(Date.now())
  rangeError.value = ''
}

resetRange()

function applyFilter(): boolean {
  const from = fromLocalInputValue(fromInput.value)
  const to = fromLocalInputValue(toInput.value)
  if (from === null || to === null) {
    rangeError.value = '时间格式应为 yyyy-MM-dd HH:mm:ss'
    return false
  }
  if (from > to) {
    rangeError.value = '起始时间晚于结束时间'
    return false
  }
  rangeError.value = ''
  applied.value = { from, to, keys: [...selection] }
  return true
}

function hasKey(lowerId: string, device: string): boolean {
  return selection.has(selectionKey(lowerId, device))
}

function toggleKey(lowerId: string, device: string): void {
  const key = selectionKey(lowerId, device)
  if (selection.has(key)) {
    selection.delete(key)
  } else {
    selection.add(key)
  }
}

function deviceFullySelected(lowerId: string, list: readonly string[]): boolean {
  return list.length > 0 && list.every((device) => hasKey(lowerId, device))
}

function toggleDevice(lowerId: string, list: readonly string[]): void {
  const selectAll = !deviceFullySelected(lowerId, list)
  for (const device of list) {
    const key = selectionKey(lowerId, device)
    if (selectAll) {
      selection.add(key)
    } else {
      selection.delete(key)
    }
  }
}

function exportCsv(): void {
  if (!applyFilter()) {
    return
  }
  const csv = CSV_BOM + toCsv([['timestamp', 'devices'], ...snapshotCsvRows(rows.value)])
  const stamp = toLocalInputValue(Date.now()).replace(/[:T]/g, '-')
  downloadText(`snapshots-${stamp}.csv`, csv, 'text/csv')
}
</script>

<template>
  <ModalShell index="04" title="观测" @close="emit('close')">
    <template #actions>
      <InlineButton @click="filterOpen = !filterOpen">{{ filterOpen ? '收起筛选' : '展开筛选' }}</InlineButton>
      <InlineButton accent @click="applyFilter()">筛选</InlineButton>
      <InlineButton @click="exportCsv()">导出为 CSV</InlineButton>
      <InlineButton @click="emit('close')">退出</InlineButton>
    </template>

    <section v-if="filterOpen" class="filter">
      <h3 class="subheading">时间范围</h3>
      <div class="range">
        <label class="field">
          <span class="field-label">起始时间</span>
          <input v-model="fromInput" type="datetime-local" step="1" />
        </label>
        <label class="field">
          <span class="field-label">结束时间</span>
          <input v-model="toInput" type="datetime-local" step="1" />
        </label>
        <InlineButton @click="resetRange()">重置</InlineButton>
      </div>
      <p v-if="rangeError" class="field-error">{{ rangeError }}</p>

      <h3 class="subheading">事件过滤器</h3>
      <p v-if="known.length === 0" class="empty-note">尚无采样数据</p>
      <div v-for="item in known" :key="item.lowerId" class="event-row">
        <label class="event-device">
          <input
            type="checkbox"
            :checked="deviceFullySelected(item.lowerId, item.devices)"
            :disabled="item.devices.length === 0"
            @change="toggleDevice(item.lowerId, item.devices)"
          />
          <span>{{ devices.nameOf(item.lowerId) }}</span>
          <span class="device-id">{{ item.lowerId }}</span>
        </label>
        <div class="chips">
          <button
            v-for="device in PERIPHERAL_DEVICES"
            :key="device"
            type="button"
            class="chip"
            :class="{ 'is-on': hasKey(item.lowerId, device) }"
            :disabled="!item.devices.includes(device)"
            :title="item.devices.includes(device) ? peripheralLabel(device) : `${peripheralLabel(device)}（无数据）`"
            @click="toggleKey(item.lowerId, device)"
          >
            {{ peripheralLabel(device) }}
          </button>
        </div>
      </div>
      <p v-if="applied" class="modal-note">
        已应用筛选：{{ formatTimestamp(applied.from) }} 至 {{ formatTimestamp(applied.to) }}，{{ applied.keys.length }} 个设备与外设组合
      </p>
    </section>

    <section class="list">
      <p v-if="rows.length === 0" class="empty-note">时间范围内没有采样点</p>
      <div
        v-for="(item, index) in rows"
        :key="item.timestamp"
        class="list-row"
        role="button"
        tabindex="0"
        @click="detail = item"
        @keydown.enter.prevent="detail = item"
      >
        <span class="list-index">{{ String(index + 1).padStart(3, '0') }}</span>
        <span class="list-time">{{ formatTimestamp(item.timestamp) }}</span>
        <span class="list-text">{{ snapshotHead(item) }}</span>
      </div>
    </section>

    <Transition name="fade">
      <div v-if="detail" class="detail" @click.self="detail = null">
        <div class="detail-box">
          <header class="detail-head">
            <span class="section-index">{{ formatTimestamp(detail.timestamp) }}</span>
            <InlineButton @click="detail = null">关闭</InlineButton>
          </header>
          <pre class="detail-json">{{ JSON.stringify(detail.devices, null, 2) }}</pre>
        </div>
      </div>
    </Transition>
  </ModalShell>
</template>
