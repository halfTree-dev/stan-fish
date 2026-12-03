// bindings.ts
// 界面事件管线
// 针对在 runtime 中实例化的各项服务，统一订阅其事件，并实现用户界面，stores，和用户提示的交互
// bindServices 同时返回一个函数，退订所有事件监听

import { watch } from 'vue'
import { ALERT_REASONS, reasonText } from './lib/reasons'
import type { Settings } from './lib/settings'
import { readErrorMessage } from './protocol/messages'
import { control, input, logger, mqtt, snapshot } from './services/runtime'
import type { InputSettings } from './services/input'
import {
  useConnectionStore,
  useDevicesStore,
  useLogsStore,
  useSettingsStore,
  useSnapshotsStore,
  useWindowsStore,
} from './stores'
import { OPERATOR_DISCONNECT_REASON } from './stores/connection'
import { TOOLBAR_HEIGHT, type Viewport } from './stores/windows'

export interface BindingsNotifiers {
  readonly alert: (options: { title: string; message: string }) => void
  readonly notify: (options: { title: string; message: string }) => void
}

function currentViewport(): Viewport {
  return { width: window.innerWidth, height: window.innerHeight - TOOLBAR_HEIGHT }
}

function inputSettings(settings: Settings): InputSettings {
  return {
    keyboardThrust: settings.keyboardThrust,
    keyboardTurn: settings.keyboardTurn,
    gamepadSampleMs: settings.gamepadSampleMs,
    stickDeadzone: settings.stickDeadzone,
    gamepadChangeThreshold: settings.gamepadChangeThreshold,
  }
}

export function bindServices(notifiers: BindingsNotifiers): () => void {
  const connection = useConnectionStore()
  const devices = useDevicesStore()
  const snapshots = useSnapshotsStore()
  const logs = useLogsStore()
  const settings = useSettingsStore()
  const windows = useWindowsStore()
  const detach: (() => void)[] = []

  detach.push(
    mqtt.events.on('state', (event) => {
      connection.applyState(event)
      if (event.state === 'disconnected' && event.reason !== OPERATOR_DISCONNECT_REASON) {
        notifiers.alert({ title: 'MQTT 连接断开', message: reasonText(event.reason) })
      }
    }),
  )

  detach.push(
    mqtt.events.on('error', (message) => {
      if (mqtt.current === 'disconnected') {
        connection.setError(message)
        notifiers.alert({ title: 'MQTT 连接失败', message })
      }
    }),
  )

  detach.push(
    control.events.on('alive', (list) => {
      devices.setAlive(list)
    }),
  )

  detach.push(
    control.events.on('follow', (list) => {
      devices.setFollowed(list)
      if (settings.value.autoCleanup) {
        const kept = new Set(list)
        for (const item of [...windows.items]) {
          if (!kept.has(item.lowerId)) {
            windows.close(item.id)
          }
        }
      }
    }),
  )

  detach.push(
    control.events.on('control', (snapshot) => {
      const previous = devices.control
      devices.setControl(snapshot)
      if (snapshot.state === 'established' && previous.state === 'pending' && snapshot.target) {
        notifiers.notify({ title: '控制已建立', message: devices.nameOf(snapshot.target) })
        if (settings.value.layoutPreset) {
          windows.applyPreset(snapshot.target, currentViewport())
        }
      }
      if (snapshot.state === 'idle' && previous.state !== 'idle') {
        const message = reasonText(snapshot.reason)
        if (ALERT_REASONS.has(snapshot.reason)) {
          notifiers.alert({ title: '控制已解除', message })
        } else {
          notifiers.notify({ title: '控制已解除', message })
        }
        if (settings.value.autoCleanup && previous.target) {
          windows.closeDevice(previous.target)
        }
      }
    }),
  )

  detach.push(
    control.events.on('feedback', ({ lowerId, feedback }) => {
      devices.setFeedback(lowerId, feedback)
      if (feedback.related === 'error') {
        notifiers.notify({ title: `${devices.nameOf(lowerId)} 报告错误`, message: readErrorMessage(feedback) })
      }
    }),
  )

  detach.push(
    snapshot.events.on('recorded', () => {
      snapshots.sync(snapshot.list())
    }),
  )
  detach.push(
    snapshot.events.on('reset', () => {
      snapshots.sync(snapshot.list())
    }),
  )

  detach.push(
    logger.events.on('appended', (entry) => {
      logs.push(entry)
    }),
  )
  logs.replace(logger.since('debug'))
  snapshots.sync(snapshot.list())

  snapshot.configure({ periodMs: settings.value.snapshotPeriodMs, limit: settings.value.snapshotLimit })
  detach.push(
    watch(
      () => [settings.value.snapshotPeriodMs, settings.value.snapshotLimit] as const,
      ([periodMs, limit]) => {
        snapshot.configure({ periodMs, limit })
      },
    ),
  )

  detach.push(
    input.events.on('input', (state) => {
      devices.setInput(state)
    }),
  )
  input.configure(inputSettings(settings.value))
  detach.push(
    watch(
      () =>
        [
          settings.value.keyboardThrust,
          settings.value.keyboardTurn,
          settings.value.gamepadSampleMs,
          settings.value.stickDeadzone,
          settings.value.gamepadChangeThreshold,
        ] as const,
      ([keyboardThrust, keyboardTurn, gamepadSampleMs, stickDeadzone, gamepadChangeThreshold]) => {
        input.configure({
          keyboardThrust,
          keyboardTurn,
          gamepadSampleMs,
          stickDeadzone,
          gamepadChangeThreshold,
        })
      },
    ),
  )

  return () => {
    for (const off of detach) {
      off()
    }
    detach.length = 0
  }
}
