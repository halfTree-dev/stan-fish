import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import { mount, type VueWrapper } from '@vue/test-utils'
import GnssWindow from './GnssWindow.vue'
import { createGnssMap, type GnssMapCallbacks, type GnssMapHandle } from './gnssMap'
import { useDevicesStore } from '../../stores'
import type { Feedback } from '../../protocol/messages'

vi.mock('./gnssMap', () => ({ createGnssMap: vi.fn() }))

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

async function settle(): Promise<void> {
  await nextTick()
  await nextTick()
}

const FIX: Feedback = {
  device: 'gnss',
  related: 'locate',
  parameters: [
    {
      type: 'GNGGA',
      utc_time: '09:27:50.000',
      latitude: { degrees: 53.3613367, direction: 'N' },
      longitude: { degrees: -6.50562, direction: 'W' },
      fix_quality: 1,
      satellites: 8,
      hdop: 0.9,
      altitude: { value: 545.4, unit: 'M' },
      geoid_height: { value: 46.9, unit: 'M' },
      dgps_age: null,
      dgps_station_id: null,
      checksum: '47',
    },
  ],
}

describe('GnssWindow', () => {
  let handle: GnssMapHandle
  let callbacks: GnssMapCallbacks | null
  let wrapper: VueWrapper | null = null

  beforeEach(() => {
    vi.useFakeTimers()
    const pinia = createPinia()
    setActivePinia(pinia)
    callbacks = null
    handle = { setFix: vi.fn(), setFollowing: vi.fn(), resume: vi.fn(), resize: vi.fn(), destroy: vi.fn() }
    vi.mocked(createGnssMap).mockReset()
    vi.mocked(createGnssMap).mockImplementation((_container, next) => {
      callbacks = next
      return handle
    })
    wrapper = mount(GnssWindow, { props: { lowerId: A }, global: { plugins: [pinia] } })
  })

  afterEach(() => {
    wrapper?.unmount()
    vi.useRealTimers()
  })

  it('shows no fix before data arrives and draws the marker as stale', () => {
    expect(wrapper!.text()).toContain('无定位')
    expect(createGnssMap).toHaveBeenCalledTimes(1)
    expect(handle.setFix).toHaveBeenLastCalledWith(null, true)
    expect(wrapper!.find('button').exists()).toBe(false)
  })

  it('lists the fix fields and centres while following', async () => {
    useDevicesStore().setFeedback(A, FIX)
    await settle()
    const text = wrapper!.text()
    expect(text).toContain('53.361337° N')
    expect(text).toContain('-6.505620° W')
    expect(text).toContain('545.4 M')
    expect(text).not.toContain('无定位')
    expect(handle.setFix).toHaveBeenLastCalledWith(expect.objectContaining({ latitude: 53.3613367 }), false)
  })

  it('marks the fix stale 10 seconds after the last update', async () => {
    useDevicesStore().setFeedback(A, FIX)
    await settle()
    await vi.advanceTimersByTimeAsync(10_000)
    await settle()
    expect(wrapper!.classes()).not.toContain('is-stale')
    await vi.advanceTimersByTimeAsync(1000)
    await settle()
    expect(wrapper!.text()).toContain('无定位')
    expect(wrapper!.classes()).toContain('is-stale')
    expect(handle.setFix).toHaveBeenLastCalledWith(expect.objectContaining({ latitude: 53.3613367 }), true)
  })

  it('keeps the fix fresh while updates keep arriving', async () => {
    const devices = useDevicesStore()
    devices.setFeedback(A, FIX)
    for (let round = 0; round < 15; round += 1) {
      await vi.advanceTimersByTimeAsync(1000)
      devices.setFeedback(A, { ...FIX, parameters: [{ ...(FIX.parameters[0] as object), satellites: round }] })
      await settle()
    }
    expect(wrapper!.classes()).not.toContain('is-stale')
  })

  it('pauses following when the map is dragged and resumes on request', async () => {
    callbacks!.onDragStart()
    await settle()
    expect(handle.setFollowing).toHaveBeenLastCalledWith(false)
    const resume = wrapper!.find('button')
    expect(resume.text()).toBe('恢复跟随')
    await resume.trigger('click')
    expect(handle.resume).toHaveBeenCalledTimes(1)
    expect(handle.setFollowing).toHaveBeenLastCalledWith(true)
    expect(wrapper!.find('button').exists()).toBe(false)
  })

  it('destroys the map on unmount', () => {
    wrapper!.unmount()
    wrapper = null
    expect(handle.destroy).toHaveBeenCalledTimes(1)
  })
})
