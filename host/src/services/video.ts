import { Emitter } from '../lib/emitter'
import { startWhep, type WhepSession } from '../lib/whep'
import { whepUrl, type MediaConfig } from './config'
import type { ScopedLogger } from './logger'

export type VideoState = 'idle' | 'connecting' | 'playing' | 'error'

export interface VideoStatus {
  readonly state: VideoState
  readonly message: string
}

export interface VideoEvents {
  status: VideoStatus
}

export type WhepStarter = typeof startWhep

export interface VideoOptions {
  readonly config: MediaConfig
  readonly log: ScopedLogger
  readonly start?: WhepStarter
}

export class VideoService {
  readonly events = new Emitter<VideoEvents>((error) => this.log.error(String(error)))
  private readonly config: MediaConfig
  private readonly log: ScopedLogger
  private readonly start: WhepStarter
  private session: WhepSession | null = null
  private video: HTMLVideoElement | null = null
  private attempt = 0
  private status: VideoStatus = { state: 'idle', message: '' }

  constructor(options: VideoOptions) {
    this.config = options.config
    this.log = options.log
    this.start = options.start ?? startWhep
  }

  get current(): VideoStatus {
    return this.status
  }

  attach(video: HTMLVideoElement | null): void {
    this.video = video
  }

  async open(path: string): Promise<void> {
    const video = this.video
    if (!video) {
      this.set('error', '视频元素尚未就绪')
      return
    }
    this.teardown()
    const attempt = this.attempt
    this.set('connecting', `正在连接 ${path}`)
    try {
      const session = await this.start(video, {
        endpoint: whepUrl(this.config, path),
        username: this.config.readUser,
        password: this.config.readPassword,
      })
      if (attempt !== this.attempt) {
        session.close()
        return
      }
      this.session = session
      this.set('playing', '')
    } catch (error) {
      if (attempt !== this.attempt) {
        return
      }
      const message = error instanceof Error ? error.message : String(error)
      this.log.warn(`whep session for ${path} failed: ${message}`)
      this.set('error', message)
    }
  }

  close(): void {
    this.teardown()
    if (this.status.state !== 'idle') {
      this.set('idle', '')
    }
  }

  private teardown(): void {
    this.attempt += 1
    const session = this.session
    this.session = null
    session?.close()
  }

  private set(state: VideoState, message: string): void {
    this.status = { state, message }
    this.events.emit('status', this.status)
  }
}
