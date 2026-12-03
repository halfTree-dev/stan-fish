import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { defineDevicesStore } from './devices'
import type { AliveLower, ControlSnapshot } from '../services/control'
import type { Feedback } from '../protocol/messages'

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const thruster: Feedback = { device: 'thruster', related: 'pwm_duty', parameters: [] }

function controlDouble(state: 'idle' | 'pending' | 'established' = 'idle', target: string | null = null) {
  return {
    controlState: state,
    controlTarget: target,
    follow: vi.fn(async () => true),
    unfollow: vi.fn(async () => true),
    requestControl: vi.fn(() => true),
    releaseControl: vi.fn(async () => undefined),
    sendCommand: vi.fn(async () => true),
  }
}

describe('devices store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('mirrors the alive and follow lists with names', () => {
    const store = defineDevicesStore({ control: controlDouble() })()
    const alive: AliveLower[] = [{ id: A, name: 'KingFish' }, { id: B, name: 'Perch' }]
    store.setAlive(alive)
    store.setFollowed([A])
    expect(store.aliveCount).toBe(2)
    expect(store.followedCount).toBe(1)
    expect(store.nameOf(A)).toBe('KingFish')
    expect(store.nameOf('unknown')).toBe('unknown')
    expect(store.isFollowed(A)).toBe(true)
    expect(store.isFollowed(B)).toBe(false)
  })

  it('keeps the latest feedback per device and drops it when unfollowed', () => {
    const store = defineDevicesStore({ control: controlDouble() })()
    store.setFollowed([A])
    store.setFeedback(A, thruster)
    store.setFeedback(A, { device: 'magnet', related: 'switch', parameters: [{ enable: true }] })
    expect(store.feedbackOf(A, 'thruster')).toEqual(thruster)
    expect(store.feedbackOf(A, 'gnss')).toBeNull()
    store.setFollowed([])
    expect(store.feedbackOf(A, 'thruster')).toBeNull()
  })

  it('mirrors the control snapshot', () => {
    const store = defineDevicesStore({ control: controlDouble() })()
    const snapshot: ControlSnapshot = { state: 'established', target: A, reason: 'obey received' }
    store.setControl(snapshot)
    expect(store.isControlling).toBe(true)
    expect(store.control.target).toBe(A)
    store.setControl({ state: 'pending', target: B, reason: 'control requested' })
    expect(store.isPending).toBe(true)
    expect(store.isControlling).toBe(false)
  })

  it('toggles follow and control through the control manager', async () => {
    const control = controlDouble()
    const store = defineDevicesStore({ control })()
    store.setFollowed([A])
    await store.toggleFollow(A)
    expect(control.unfollow).toHaveBeenCalledWith(A)
    await store.toggleFollow(B)
    expect(control.follow).toHaveBeenCalledWith(B)
    await store.toggleControl(A)
    expect(control.requestControl).toHaveBeenCalledWith(A)
    store.setControl({ state: 'established', target: A, reason: 'obey received' })
    await store.toggleControl(B)
    expect(control.releaseControl).not.toHaveBeenCalled()
    await store.toggleControl(A)
    expect(control.releaseControl).toHaveBeenCalledTimes(1)
    await store.sendCommand({ device: 'magnet', operation: 'switch', parameters: [{ enable: true }] })
    expect(control.sendCommand).toHaveBeenCalledWith({ device: 'magnet', operation: 'switch', parameters: [{ enable: true }] })
  })
})
