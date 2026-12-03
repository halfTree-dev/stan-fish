import { computed, onBeforeUnmount, ref, watch, type Ref } from 'vue'
import type { Command, Feedback } from '../../protocol/messages'
import { logger } from '../../services/runtime'
import { useDevicesStore } from '../../stores'

export const SWITCH_TIMEOUT_MS = 3000

export interface PendingSwitchOptions {
  readonly device: string
  readonly lowerId: () => string
  readonly matches: (feedback: Feedback) => boolean
  readonly send?: (command: Command) => Promise<boolean>
  readonly timeoutMs?: number
}

export interface PendingSwitch {
  readonly pending: Ref<boolean>
  request(parameters: Command['parameters']): Promise<boolean>
}

export function usePendingSwitch(options: PendingSwitchOptions): PendingSwitch {
  const devices = useDevicesStore()
  const log = logger.scope('ui')
  const timeoutMs = options.timeoutMs ?? SWITCH_TIMEOUT_MS
  const send = options.send ?? ((command) => devices.sendCommand(command))
  const pending = ref(false)
  let timer: ReturnType<typeof setTimeout> | null = null

  const feedback = computed(() => devices.feedbackOf(options.lowerId(), options.device))

  function finish(): void {
    pending.value = false
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  watch(feedback, (value) => {
    if (pending.value && value && (value.related === 'error' || options.matches(value))) {
      finish()
    }
  })

  async function request(parameters: Command['parameters']): Promise<boolean> {
    if (pending.value) {
      return false
    }
    pending.value = true
    const ok = await send({ device: options.device, operation: 'switch', parameters })
    if (!ok) {
      finish()
      return false
    }
    timer = setTimeout(() => {
      if (pending.value) {
        log.warn(`${options.device} switch on ${options.lowerId()} was not confirmed within ${timeoutMs}ms`)
        finish()
      }
    }, timeoutMs)
    return true
  }

  onBeforeUnmount(finish)

  return { pending, request }
}
