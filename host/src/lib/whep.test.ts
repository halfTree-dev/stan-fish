import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { basicAuth, startWhep, waitForIceGathering } from './whep'

interface Listener {
  (event?: unknown): void
}

class FakeRTCPeerConnection {
  static instances: FakeRTCPeerConnection[] = []
  readonly config: unknown
  readonly listeners: Record<string, Listener[]> = {}
  readonly transceivers: { kind: string; direction: string }[] = []
  iceGatheringState: 'new' | 'gathering' | 'complete' = 'new'
  localDescription: { type: string; sdp: string } | null = null
  remoteDescription: { type: string; sdp: string } | null = null
  closed = false

  constructor(config: unknown) {
    this.config = config
    FakeRTCPeerConnection.instances.push(this)
  }

  addTransceiver(kind: string, init: { direction: string }): void {
    this.transceivers.push({ kind, ...init })
  }

  addEventListener(type: string, listener: Listener): void {
    ;(this.listeners[type] ??= []).push(listener)
  }

  removeEventListener(type: string, listener: Listener): void {
    this.listeners[type] = (this.listeners[type] ?? []).filter((item) => item !== listener)
  }

  emit(type: string, event?: unknown): void {
    for (const listener of [...(this.listeners[type] ?? [])]) {
      listener(event)
    }
  }

  async createOffer(): Promise<{ type: string; sdp: string }> {
    return { type: 'offer', sdp: 'v=0' }
  }

  async setLocalDescription(description: { type: string; sdp: string }): Promise<void> {
    this.localDescription = { ...description, sdp: `${description.sdp}\na=candidate:1` }
  }

  async setRemoteDescription(description: { type: string; sdp: string }): Promise<void> {
    this.remoteDescription = description
  }

  close(): void {
    this.closed = true
  }

  completeGathering(): void {
    this.iceGatheringState = 'complete'
    this.emit('icegatheringstatechange')
  }
}

class FakeMediaStream {
  readonly tracks: unknown[] = []

  addTrack(track: unknown): void {
    this.tracks.push(track)
  }
}

function fakeVideo(): HTMLVideoElement & { play: ReturnType<typeof vi.fn> } {
  return { srcObject: null, play: vi.fn(async () => undefined) } as unknown as HTMLVideoElement & { play: ReturnType<typeof vi.fn> }
}

function fakeResponse(init: { ok: boolean; status: number; body?: string; location?: string | null }): Response {
  return {
    ok: init.ok,
    status: init.status,
    text: async () => init.body ?? '',
    headers: { get: (name: string) => (name === 'Location' ? (init.location ?? null) : null) },
  } as unknown as Response
}

const OPTIONS = { endpoint: 'http://mediamtx:8889/cam_abc/whep', username: 'viewer', password: 'read-secret-123' }

describe('whep', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    FakeRTCPeerConnection.instances = []
    vi.stubGlobal('RTCPeerConnection', FakeRTCPeerConnection)
    vi.stubGlobal('MediaStream', FakeMediaStream)
    fetchMock = vi.fn(async () => fakeResponse({ ok: true, status: 201, body: 'v=0 answer', location: '/cam_abc/whep/session-1' }))
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('encodes credentials as basic auth, including non-latin characters', () => {
    expect(basicAuth('viewer', 'read-secret-123')).toBe(`Basic ${Buffer.from('viewer:read-secret-123').toString('base64')}`)
    expect(() => basicAuth('用户', '密码')).not.toThrow()
  })

  it('posts the gathered offer and applies the answer', async () => {
    const video = fakeVideo()
    const session = await startWhep(video, OPTIONS)
    const pc = FakeRTCPeerConnection.instances[0]
    expect(pc.transceivers).toEqual([{ kind: 'video', direction: 'recvonly' }])
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe(OPTIONS.endpoint)
    expect(init.method).toBe('POST')
    expect(init.headers).toEqual({
      'Content-Type': 'application/sdp',
      Authorization: `Basic ${Buffer.from('viewer:read-secret-123').toString('base64')}`,
    })
    expect(init.body).toBe('v=0\na=candidate:1')
    expect(pc.remoteDescription).toEqual({ type: 'answer', sdp: 'v=0 answer' })
    session.close()
  })

  it('feeds incoming tracks into the video element and plays it', async () => {
    const video = fakeVideo()
    const session = await startWhep(video, OPTIONS)
    const pc = FakeRTCPeerConnection.instances[0]
    pc.emit('track', { track: { id: 'video-0' } })
    const stream = video.srcObject as unknown as FakeMediaStream
    expect(stream).toBeInstanceOf(FakeMediaStream)
    expect(stream.tracks).toEqual([{ id: 'video-0' }])
    expect(video.play).toHaveBeenCalledTimes(1)
    session.close()
    expect(video.srcObject).toBeNull()
  })

  it('waits for ice gathering to finish and gives up after the timeout', async () => {
    vi.useFakeTimers()
    const pc = new FakeRTCPeerConnection({})
    pc.iceGatheringState = 'gathering'
    const gathered = waitForIceGathering(pc as unknown as RTCPeerConnection, 2000)
    let done = false
    void gathered.then(() => {
      done = true
    })
    await Promise.resolve()
    expect(done).toBe(false)
    pc.completeGathering()
    await gathered
    expect(done).toBe(true)
    const slow = new FakeRTCPeerConnection({})
    slow.iceGatheringState = 'gathering'
    const timedOut = waitForIceGathering(slow as unknown as RTCPeerConnection, 2000)
    await vi.advanceTimersByTimeAsync(2000)
    await timedOut
    expect(slow.listeners.icegatheringstatechange).toEqual([])
  })

  it('fails on a non-ok response and closes the peer connection', async () => {
    fetchMock.mockResolvedValue(fakeResponse({ ok: false, status: 401 }))
    const video = fakeVideo()
    await expect(startWhep(video, OPTIONS)).rejects.toThrow('WHEP 请求失败：HTTP 401')
    expect(FakeRTCPeerConnection.instances[0].closed).toBe(true)
    expect(video.srcObject).toBeNull()
  })

  it('deletes the session on close when the server returned a location', async () => {
    const video = fakeVideo()
    const session = await startWhep(video, OPTIONS)
    session.close()
    expect(FakeRTCPeerConnection.instances[0].closed).toBe(true)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const [url, init] = fetchMock.mock.calls[1]
    expect(url).toBe('http://mediamtx:8889/cam_abc/whep/session-1')
    expect(init.method).toBe('DELETE')
  })

  it('skips the delete when no location was returned', async () => {
    fetchMock.mockResolvedValue(fakeResponse({ ok: true, status: 201, body: 'v=0 answer' }))
    const session = await startWhep(fakeVideo(), OPTIONS)
    session.close()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
