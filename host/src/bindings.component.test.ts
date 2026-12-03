import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { bindServices } from './bindings'
import { control, logger, mqtt, snapshot } from './services/runtime'
import {
  useConnectionStore,
  useDevicesStore,
  useLogsStore,
  useSettingsStore,
  useSnapshotsStore,
  useWindowsStore,
} from './stores'

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

describe('bindServices', () => {
  let unbind: () => void
  const alert = vi.fn()
  const notify = vi.fn()

  beforeEach(() => {
    setActivePinia(createPinia())
    alert.mockReset()
    notify.mockReset()
    localStorage.clear()
    unbind = bindServices({ alert, notify })
  })

  afterEach(() => {
    unbind()
  })

  it('mirrors mqtt state into the connection store and alerts on unexpected disconnects', () => {
    mqtt.events.emit('state', { state: 'connected', reason: 'connack received' })
    expect(useConnectionStore().isConnected).toBe(true)
    mqtt.events.emit('state', {
      state: 'disconnected',
      reason: 'refused by broker: Connection refused: Bad username or password',
    })
    expect(useConnectionStore().isConnected).toBe(false)
    expect(alert).toHaveBeenCalledTimes(1)
    expect(alert.mock.calls[0][0]).toEqual({
      title: 'MQTT 连接断开',
      message: 'broker 拒绝了连接：Connection refused: Bad username or password',
    })
  })

  it('stays quiet when the operator disconnects', () => {
    mqtt.events.emit('state', { state: 'disconnected', reason: 'disconnected by operator' })
    expect(alert).not.toHaveBeenCalled()
  })

  it('mirrors control events, applies the layout preset on establishment and cleans up on release', () => {
    const devices = useDevicesStore()
    const windows = useWindowsStore()
    control.events.emit('alive', [{ id: A, name: 'KingFish' }])
    control.events.emit('follow', [A])
    expect(devices.isFollowed(A)).toBe(true)
    control.events.emit('control', { state: 'pending', target: A, reason: 'control requested' })
    expect(windows.isEmpty).toBe(true)
    control.events.emit('control', { state: 'established', target: A, reason: 'obey received' })
    expect(windows.count).toBe(5)
    expect(notify).toHaveBeenCalledWith({ title: '控制已建立', message: 'KingFish' })
    control.events.emit('control', { state: 'idle', target: null, reason: 'obey timeout' })
    expect(windows.isEmpty).toBe(true)
    expect(notify).toHaveBeenLastCalledWith({ title: '控制已解除', message: expect.stringContaining('obey') })
    expect(alert).not.toHaveBeenCalled()
  })

  it('interrupts the operator when the lower rejects the request', () => {
    useDevicesStore().setControl({ state: 'pending', target: A, reason: 'control requested' })
    control.events.emit('control', { state: 'idle', target: null, reason: 'rejected by lower' })
    expect(alert).toHaveBeenCalledWith({ title: '控制已解除', message: '下位机拒绝了控制申请' })
  })

  it('honours the autoCleanup and layoutPreset settings', () => {
    const settings = useSettingsStore()
    settings.save({ ...settings.value, autoCleanup: false, layoutPreset: false })
    const windows = useWindowsStore()
    windows.open(B, 'thruster')
    control.events.emit('follow', [])
    expect(windows.count).toBe(1)
    useDevicesStore().setControl({ state: 'pending', target: A, reason: 'control requested' })
    control.events.emit('control', { state: 'established', target: A, reason: 'obey received' })
    expect(windows.count).toBe(1)
    control.events.emit('control', { state: 'idle', target: null, reason: 'released by operator' })
    expect(windows.count).toBe(1)
  })

  it('closes the windows of devices that leave the follow list', () => {
    const windows = useWindowsStore()
    windows.open(A, 'gnss')
    windows.open(B, 'camera')
    control.events.emit('follow', [B])
    expect(windows.forDevice(A)).toEqual([])
    expect(windows.count).toBe(1)
  })

  it('stores feedback and notifies on error feedback', () => {
    control.events.emit('follow', [A])
    control.events.emit('feedback', {
      lowerId: A,
      feedback: { device: 'thruster', related: 'error', parameters: [{ operation: 'pwm_duty', message: 'value out of range' }] },
    })
    expect(useDevicesStore().feedbackOf(A, 'thruster')).not.toBeNull()
    expect(notify).toHaveBeenCalledWith({ title: `${A} 报告错误`, message: 'value out of range' })
  })

  it('pushes log entries into the logs store', () => {
    logger.info('hello from the test')
    expect(useLogsStore().entries.some((entry) => entry.message === 'hello from the test')).toBe(true)
  })

  it('mirrors recorded snapshots', () => {
    const item = { timestamp: 1, devices: {} }
    snapshot.events.emit('recorded', item)
    expect(useSnapshotsStore().count).toBe(snapshot.list().length)
  })

  it('configures the snapshot service from the settings and follows changes', async () => {
    const settings = useSettingsStore()
    expect(snapshot.period).toBe(settings.value.snapshotPeriodMs)
    expect(snapshot.capacity).toBe(settings.value.snapshotLimit)
    settings.save({ ...settings.value, snapshotPeriodMs: 500, snapshotLimit: 10 })
    await nextTick()
    expect(snapshot.period).toBe(500)
    expect(snapshot.capacity).toBe(10)
  })

  it('stops forwarding after unbind', () => {
    unbind()
    mqtt.events.emit('state', { state: 'connected', reason: 'connack received' })
    logger.info('late')
    expect(useConnectionStore().isConnected).toBe(false)
    expect(useLogsStore().entries.some((entry) => entry.message === 'late')).toBe(false)
  })
})
