import { computed, reactive, ref } from 'vue'
import { defineStore } from 'pinia'
import { toMqttConfig, type ConnectionDefaults } from '../services/config'
import type { MqttService, MqttState, MqttStateEvent } from '../services/mqtt'

export interface ConnectionForm {
  host: string
  port: string
  username: string
  password: string
}

export interface ConnectionDeps {
  readonly mqtt: Pick<MqttService, 'connect' | 'disconnect' | 'current'>
  readonly clientId: string
  readonly defaults: ConnectionDefaults
}

export const OPERATOR_DISCONNECT_REASON = 'disconnected by operator'

export const CONNECTION_STATUS: Record<MqttState, string> = {
  disconnected: '未连接',
  connecting: '正在连接',
  connected: '已连接',
  reconnecting: '正在重试',
}

export function defineConnectionStore(deps: ConnectionDeps) {
  return defineStore('connection', () => {
    const form = reactive<ConnectionForm>({ ...deps.defaults })
    const state = ref<MqttState>(deps.mqtt.current)
    const reason = ref('')
    const lastError = ref<string | null>(null)
    const connectedAt = ref<number | null>(null)
    const isConnected = computed(() => state.value === 'connected')
    const isBusy = computed(() => state.value !== 'disconnected')
    const statusText = computed(() => CONNECTION_STATUS[state.value])

    function connect(): boolean {
      lastError.value = null
      return deps.mqtt.connect(toMqttConfig(form, deps.clientId))
    }

    function disconnect(): void {
      deps.mqtt.disconnect()
    }

    function applyState(event: MqttStateEvent): void {
      state.value = event.state
      reason.value = event.reason
      if (event.state === 'connected') {
        connectedAt.value = Date.now()
      } else if (event.state === 'disconnected') {
        connectedAt.value = null
      }
    }

    function setError(message: string): void {
      lastError.value = message
    }

    function resetForm(): void {
      Object.assign(form, deps.defaults)
    }

    return {
      form,
      state,
      reason,
      lastError,
      connectedAt,
      isConnected,
      isBusy,
      statusText,
      connect,
      disconnect,
      applyState,
      setError,
      resetForm,
    }
  })
}
