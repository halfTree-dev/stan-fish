import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { useDevicesStore } from '../../stores'
import { SWITCH_TIMEOUT_MS, usePendingSwitch, type PendingSwitch } from './usePendingSwitch'
import type { Feedback } from '../../protocol/messages'

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

function matchesMagnet(feedback: Feedback): boolean {
  const entry = feedback.parameters[0] as { enable?: boolean } | undefined
  return entry?.enable === true
}

function mountSwitch(send: (command: never) => Promise<boolean>) {
  setActivePinia(createPinia())
  let api: PendingSwitch | null = null
  const Host = defineComponent({
    setup() {
      api = usePendingSwitch({ device: 'magnet', lowerId: () => A, matches: matchesMagnet, send: send as never })
      return () => h('div', api?.pending.value ? 'pending' : 'idle')
    },
  })
  const wrapper = mount(Host)
  return { wrapper, api: api!, devices: useDevicesStore() }
}

describe('usePendingSwitch', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  it('is pending until a matching feedback arrives', async () => {
    const send = vi.fn(async () => true)
    const { wrapper, api, devices } = mountSwitch(send)
    expect(wrapper.text()).toBe('idle')
    expect(await api.request([{ enable: true }])).toBe(true)
    expect(send).toHaveBeenCalledWith({ device: 'magnet', operation: 'switch', parameters: [{ enable: true }] })
    expect(wrapper.text()).toBe('pending')
    devices.setFeedback(A, { device: 'magnet', related: 'switch', parameters: [{ enable: false }] })
    await vi.advanceTimersByTimeAsync(0)
    expect(api.pending.value).toBe(true)
    devices.setFeedback(A, { device: 'magnet', related: 'switch', parameters: [{ enable: true }] })
    await vi.advanceTimersByTimeAsync(0)
    expect(api.pending.value).toBe(false)
    expect(wrapper.text()).toBe('idle')
  })

  it('gives up after the timeout and logs a warning', async () => {
    const send = vi.fn(async () => true)
    const { api } = mountSwitch(send)
    await api.request([{ enable: true }])
    await vi.advanceTimersByTimeAsync(SWITCH_TIMEOUT_MS + 1)
    expect(api.pending.value).toBe(false)
    const { logger } = await import('../../services/runtime')
    expect(logger.since('warn').some((entry) => entry.message.includes('magnet switch'))).toBe(true)
  })

  it('does not time out once the feedback arrived in time', async () => {
    const send = vi.fn(async () => true)
    const { api, devices } = mountSwitch(send)
    await api.request([{ enable: true }])
    devices.setFeedback(A, { device: 'magnet', related: 'switch', parameters: [{ enable: true }] })
    await vi.advanceTimersByTimeAsync(SWITCH_TIMEOUT_MS + 1)
    expect(api.pending.value).toBe(false)
  })

  it('clears pending on error feedback', async () => {
    const send = vi.fn(async () => true)
    const { api, devices } = mountSwitch(send)
    await api.request([{ enable: true }])
    devices.setFeedback(A, { device: 'magnet', related: 'error', parameters: [{ operation: 'switch', message: 'nope' }] })
    await vi.advanceTimersByTimeAsync(0)
    expect(api.pending.value).toBe(false)
  })

  it('refuses a second request while pending and clears when the send fails', async () => {
    let resolve: (ok: boolean) => void = () => undefined
    const send = vi.fn(() => new Promise<boolean>((done) => {
      resolve = done
    }))
    const { api } = mountSwitch(send)
    const first = api.request([{ enable: true }])
    expect(await api.request([{ enable: false }])).toBe(false)
    expect(send).toHaveBeenCalledTimes(1)
    resolve(false)
    expect(await first).toBe(false)
    expect(api.pending.value).toBe(false)
  })

  it('forgets the timer when the host unmounts', async () => {
    const send = vi.fn(async () => true)
    const { wrapper, api } = mountSwitch(send)
    await api.request([{ enable: true }])
    wrapper.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
