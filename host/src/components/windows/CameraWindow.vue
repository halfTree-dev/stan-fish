<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useDevicesStore } from '../../stores'
import { parseCamera } from '../../lib/camera'
import { readMediaConfig } from '../../services/config'
import { logger } from '../../services/runtime'
import { VideoService, type VideoStatus } from '../../services/video'
import InlineButton from '../ui/InlineButton.vue'

const props = defineProps<{
  lowerId: string
}>()

const devices = useDevicesStore()
const videoElement = ref<HTMLVideoElement | null>(null)
const status = ref<VideoStatus>({ state: 'idle', message: '' })
const camera = computed(() => parseCamera(devices.feedbackOf(props.lowerId, 'camera')))

const video = new VideoService({ config: readMediaConfig(import.meta.env), log: logger.scope('video') })
video.events.on('status', (next) => {
  status.value = next
})

let path: string | null = null

function sync(): void {
  const value = camera.value
  if (!value || !value.streaming || !value.path) {
    video.close()
    return
  }
  const sessionAlive = status.value.state === 'connecting' || status.value.state === 'playing'
  if (value.path !== path || !sessionAlive) {
    path = value.path
    void video.open(path)
  }
}

onMounted(() => {
  video.attach(videoElement.value)
  sync()
})

watch(camera, sync)

function retry(): void {
  if (path) {
    void video.open(path)
  }
}

onBeforeUnmount(() => {
  video.close()
})
</script>

<template>
  <div class="camera">
    <video ref="videoElement" class="camera-video" muted playsinline />
    <div v-if="status.state !== 'playing'" class="camera-overlay">
      <p v-if="!camera || !camera.streaming" class="camera-note">未推流</p>
      <p v-else-if="status.state === 'connecting'" class="camera-note">连接中…</p>
      <template v-else-if="status.state === 'error'">
        <p class="camera-note is-error">{{ status.message }}</p>
        <InlineButton accent @click="retry">重试</InlineButton>
      </template>
    </div>
  </div>
</template>
