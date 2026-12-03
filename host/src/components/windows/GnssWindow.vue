<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useDevicesStore } from '../../stores'
import { gnssStale, parseGnss } from '../../lib/gnss'
import { createGnssMap, type GnssMapHandle } from './gnssMap'
import InlineButton from '../ui/InlineButton.vue'

const props = defineProps<{
  lowerId: string
}>()

const CLOCK_INTERVAL_MS = 1000

const devices = useDevicesStore()
const mapElement = ref<HTMLElement | null>(null)
const following = ref(true)
const now = ref(Date.now())

const fix = computed(() => parseGnss(devices.feedbackOf(props.lowerId, 'gnss')))
const lastFixAt = ref<number | null>(fix.value ? Date.now() : null)
const stale = computed(() => gnssStale(lastFixAt.value, now.value))

let map: GnssMapHandle | null = null
let clock: ReturnType<typeof setInterval> | null = null

watch(fix, (value) => {
  lastFixAt.value = value ? Date.now() : null
})

onMounted(() => {
  if (mapElement.value) {
    map = createGnssMap(mapElement.value, {
      onDragStart: () => {
        following.value = false
      },
    })
    map.setFollowing(following.value)
    map.setFix(fix.value, stale.value)
  }
  clock = setInterval(() => {
    now.value = Date.now()
  }, CLOCK_INTERVAL_MS)
})

watch([fix, stale], () => {
  map?.setFix(fix.value, stale.value)
})

watch(following, (value) => {
  map?.setFollowing(value)
})

function resume(): void {
  following.value = true
  map?.resume()
}

onBeforeUnmount(() => {
  if (clock !== null) {
    clearInterval(clock)
    clock = null
  }
  map?.destroy()
  map = null
})
</script>

<template>
  <div class="gnss" :class="{ 'is-stale': stale }">
    <aside class="gnss-side">
      <h3 class="gnss-title">定位数据</h3>
      <p v-if="!fix || stale" class="empty-note">无定位</p>
      <dl v-else class="gnss-fields">
        <template v-for="field in fix.fields" :key="field.label">
          <dt>{{ field.label }}</dt>
          <dd>{{ field.value }}</dd>
        </template>
      </dl>
      <InlineButton v-if="!following" @click="resume">恢复跟随</InlineButton>
    </aside>
    <div ref="mapElement" class="gnss-map" />
  </div>
</template>
