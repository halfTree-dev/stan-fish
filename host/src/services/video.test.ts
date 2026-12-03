import { describe, expect, it, vi } from 'vitest'
import { Logger } from './logger'
import { VideoService } from './video'
import type { WhepOptions, WhepSession } from '../lib/whep'

const CONFIG = { ip: '192.168.56.10', webrtcHttpPort: 8889, readUser: 'viewer', readPassword: 'read-secret-123' }

function setup() {
  const sessions: { close: ReturnType<typeof vi.fn> }[] = []
  const calls: { video: HTMLVideoElement; options: WhepOptions }[] = []
  const start = vi.fn(async (video: HTMLVideoElement, whep: WhepOptions): Promise<WhepSession> => {
    calls.push({ video, options: whep })
    const session = { close: vi.fn() }
    sessions.push(session)
    return session
  })
  const service = new VideoService({ config: CONFIG, log: new Logger().scope('video'), start })
  const statuses: string[] = []
  service.events.on('status', (status) => {
    statuses.push(status.state)
  })
  const video = {} as HTMLVideoElement
  return { service, start, calls, sessions, statuses, video }
}

describe('VideoService', () => {
  it('refuses to open without a video element', async () => {
    const { service } = setup()
    await service.open('cam_abc')
    expect(service.current).toEqual({ state: 'error', message: '视频元素尚未就绪' })
  })

  it('builds the whep endpoint from the media config and reports progress', async () => {
    const { service, calls, statuses, video, sessions } = setup()
    service.attach(video)
    await service.open('cam_abc')
    expect(calls[0].video).toBe(video)
    expect(calls[0].options).toEqual({
      endpoint: 'http://192.168.56.10:8889/cam_abc/whep',
      username: 'viewer',
      password: 'read-secret-123',
    })
    expect(statuses).toEqual(['connecting', 'playing'])
    expect(service.current.state).toBe('playing')
    service.close()
    expect(sessions[0].close).toHaveBeenCalledTimes(1)
    expect(service.current).toEqual({ state: 'idle', message: '' })
    service.close()
    expect(sessions[0].close).toHaveBeenCalledTimes(1)
    expect(statuses).toEqual(['connecting', 'playing', 'idle'])
  })

  it('reports a failed session', async () => {
    const { service, start, video, statuses } = setup()
    start.mockRejectedValueOnce(new Error('WHEP 请求失败：HTTP 500'))
    service.attach(video)
    await service.open('cam_abc')
    expect(service.current).toEqual({ state: 'error', message: 'WHEP 请求失败：HTTP 500' })
    expect(statuses).toEqual(['connecting', 'error'])
  })

  it('closes a session that finishes after a newer request superseded it', async () => {
    const { service, start, video, sessions, statuses } = setup()
    const stale = { close: vi.fn() }
    let release: (session: WhepSession) => void = () => undefined
    start.mockImplementationOnce(
      () =>
        new Promise<WhepSession>((resolve) => {
          release = resolve
        }),
    )
    service.attach(video)
    const first = service.open('cam_abc')
    await service.open('cam_def')
    expect(service.current.state).toBe('playing')
    release(stale)
    await first
    expect(stale.close).toHaveBeenCalledTimes(1)
    expect(sessions[0].close).not.toHaveBeenCalled()
    expect(service.current.state).toBe('playing')
    expect(statuses).toEqual(['connecting', 'connecting', 'playing'])
    service.close()
  })

  it('cancels a pending request on close', async () => {
    const { service, start, video, statuses } = setup()
    const late = { close: vi.fn() }
    let release: (session: WhepSession) => void = () => undefined
    start.mockImplementationOnce(
      () =>
        new Promise<WhepSession>((resolve) => {
          release = resolve
        }),
    )
    service.attach(video)
    const pending = service.open('cam_abc')
    service.close()
    expect(service.current.state).toBe('idle')
    release(late)
    await pending
    expect(late.close).toHaveBeenCalledTimes(1)
    expect(service.current.state).toBe('idle')
    expect(statuses).toEqual(['connecting', 'idle'])
  })
})
