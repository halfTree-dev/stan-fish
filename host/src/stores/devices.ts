import { computed, reactive, ref } from 'vue'
import { defineStore } from 'pinia'
import type { ControlManager, AliveLower, ControlSnapshot } from '../services/control'
import type { InputSnapshot } from '../services/input'
import { IDLE_SNAPSHOT } from '../services/input'
import type { Feedback } from '../protocol/messages'

export interface DevicesDeps {
  readonly control: Pick<
    ControlManager,
    'follow' | 'unfollow' | 'requestControl' | 'releaseControl' | 'sendCommand' | 'controlState' | 'controlTarget'
  >
}

export function defineDevicesStore(deps: DevicesDeps) {
  return defineStore('devices', () => {
    const alive = ref<AliveLower[]>([])
    const followed = ref<string[]>([])
    const control = ref<ControlSnapshot>({
      state: deps.control.controlState,
      target: deps.control.controlTarget,
      reason: '',
    })
    const latest = reactive<Record<string, Record<string, Feedback>>>({})
    const input = reactive<InputSnapshot>({ ...IDLE_SNAPSHOT })

    const aliveCount = computed(() => alive.value.length)
    const followedCount = computed(() => followed.value.length)
    const names = computed(() => new Map(alive.value.map((item) => [item.id, item.name])))
    const isControlling = computed(() => control.value.state === 'established')
    const isPending = computed(() => control.value.state === 'pending')

    function isControlTarget(lowerId: string): boolean {
      return isControlling.value && control.value.target === lowerId
    }

    function setInput(snapshot: InputSnapshot): void {
      Object.assign(input, snapshot)
    }

    function setAlive(list: readonly AliveLower[]): void {
      alive.value = list.map((item) => ({ ...item }))
    }

    function setFollowed(list: readonly string[]): void {
      followed.value = [...list]
      const kept = new Set(list)
      for (const lowerId of Object.keys(latest)) {
        if (!kept.has(lowerId)) {
          delete latest[lowerId]
        }
      }
    }

    function setControl(snapshot: ControlSnapshot): void {
      control.value = snapshot
    }

    function setFeedback(lowerId: string, feedback: Feedback): void {
      if (!latest[lowerId]) {
        latest[lowerId] = {}
      }
      latest[lowerId][feedback.device] = feedback
    }

    function isFollowed(lowerId: string): boolean {
      return followed.value.includes(lowerId)
    }

    function nameOf(lowerId: string): string {
      return names.value.get(lowerId) ?? lowerId
    }

    function feedbackOf(lowerId: string, device: string): Feedback | null {
      return latest[lowerId]?.[device] ?? null
    }

    async function toggleFollow(lowerId: string): Promise<boolean> {
      return isFollowed(lowerId) ? deps.control.unfollow(lowerId) : deps.control.follow(lowerId)
    }

    async function toggleControl(lowerId: string): Promise<boolean> {
      if (control.value.state === 'idle') {
        return deps.control.requestControl(lowerId)
      }
      if (control.value.target === lowerId) {
        await deps.control.releaseControl()
        return true
      }
      return false
    }

    function sendCommand(command: Parameters<ControlManager['sendCommand']>[0]): Promise<boolean> {
      return deps.control.sendCommand(command)
    }

    return {
      alive,
      followed,
      control,
      latest,
      input,
      aliveCount,
      followedCount,
      names,
      isControlling,
      isPending,
      isControlTarget,
      setInput,
      setAlive,
      setFollowed,
      setControl,
      setFeedback,
      isFollowed,
      nameOf,
      feedbackOf,
      toggleFollow,
      toggleControl,
      sendCommand,
    }
  })
}
