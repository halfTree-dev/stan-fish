import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import CameraWindow from './CameraWindow.vue'
import { useDevicesStore } from '../../stores'
import type { Feedback } from '../../protocol/messages'

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

interface Listener {
  (event?: unknown): void
}

class FakeRTCPeerConnection {
  iceGatheringState: 'new' | 'gathering' | 'complete' = 'complete'
  localDescription: { type: string; sdp: string } | null = null
  closed = false
  private readonly listeners: Record<string, Listener[]> = {}

  addTransceiver(): void {
    undefined
  }

  addEventListener(type: string, listener: Listener): void {
    ;(this.listeners[type] ??= []).push(listener)
  }

  removeEventListener(): void {
    undefined
  }

  async createOffer(): Promise<{ type: string; sdp: string }> {
    return { type: 'offer', sdp: 'v=0' }
  }

  async setLocalDescription(description: { type: string; sdp: string }): Promise<void> {
    this.localDescription = description
  }

  async setRemoteDescription(): Promise<void> {
    undefined
  }

  close(): void {
    this.closed = true
  }
}

class FakeMediaStream {
  addTrack(): void {
    undefined
  }
}

function streamFeedback(streaming: boolean, path: string | null = 'cam_abc'): Feedback {
  return { device: 'camera', related: 'stream', parameters: [{ streaming, path, restarts: 0 }] }
}

function okResponse(): Response {
  return { ok: true, status: 201, text: async () => 'v=0 answer', headers: { get: () => null } } as unknown as Response
}

describe('CameraWindow', () => {
  let wrapper: VueWrapper | null
  let unmounted: boolean
  let fetchMock: ReturnType<typeof vi.fn>
  let pcs: FakeRTCPeerConnection[]

  beforeEach(() => {
    const pinia = createPinia()
    setActivePinia(pinia)
    pcs = []
    unmounted = false
    vi.stubGlobal(
      'RTCPeerConnection',
      class extends FakeRTCPeerConnection {
        constructor() {
          super()
          pcs.push(this)
        }
      },
    )
    vi.stubGlobal('MediaStream', FakeMediaStream)
    fetchMock = vi.fn(async () => okResponse())
    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    wrapper = mount(CameraWindow, { props: { lowerId: A }, global: { plugins: [pinia] } })
  })

  afterEach(() => {
    if (wrapper && !unmounted) {
      wrapper.unmount()
    }
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  it('shows the idle note while the lower machine is not streaming', () => {
    expect(wrapper!.find('.camera-note').text()).toBe('未推流')
    useDevicesStore().setFeedback(A, streamFeedback(false))
    useDevicesStore().setFeedback(A, streamFeedback(true, null))
    expect(fetchMock).not.toHaveBeenCalled()
    expect(wrapper!.find('.camera-note').text()).toBe('未推流')
  })

  it('pulls the stream over whep when the camera is streaming', async () => {
    useDevicesStore().setFeedback(A, streamFeedback(true, 'cam_abc'))
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toBe('http://:0/cam_abc/whep')
    expect(init.method).toBe('POST')
    expect(wrapper!.find('.camera-overlay').exists()).toBe(false)
  })

  it('shows the failure reason and retries on request', async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 503, text: async () => '', headers: { get: () => null } } as unknown as Response)
    useDevicesStore().setFeedback(A, streamFeedback(true))
    await flushPromises()
    expect(wrapper!.find('.camera-note').text()).toBe('WHEP 请求失败：HTTP 503')
    const retry = wrapper!.find('button')
    expect(retry.text()).toBe('重试')
    await retry.trigger('click')
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(wrapper!.find('.camera-overlay').exists()).toBe(false)
  })

  it('closes the session when streaming stops and opens a new one when it returns', async () => {
    useDevicesStore().setFeedback(A, streamFeedback(true))
    await flushPromises()
    expect(pcs[0].closed).toBe(false)
    useDevicesStore().setFeedback(A, streamFeedback(false))
    await flushPromises()
    expect(pcs[0].closed).toBe(true)
    expect(wrapper!.find('.camera-note').text()).toBe('未推流')
    useDevicesStore().setFeedback(A, streamFeedback(true))
    await flushPromises()
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(wrapper!.find('.camera-overlay').exists()).toBe(false)
  })

  it('closes the session when the window unmounts', async () => {
    useDevicesStore().setFeedback(A, streamFeedback(true))
    await flushPromises()
    wrapper!.unmount()
    unmounted = true
    expect(pcs[0].closed).toBe(true)
  })
})
