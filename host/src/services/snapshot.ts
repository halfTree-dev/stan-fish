// snapshots.ts
// 按照一定频率记录设备快照
// 记录的快照以下位机的某个设备为最小单位

import { Emitter } from '../lib/emitter'
import { RingBuffer } from '../lib/ring'
import type { Feedback } from '../protocol/messages'
import type { ControlManager } from './control'
import type { ScopedLogger } from './logger'

// 快照表单项
export interface Snapshot {
  readonly timestamp: number
  readonly devices: Readonly<Record<string, Readonly<Record<string, Feedback>>>>
}

export interface SnapshotEvents {
  recorded: Snapshot
  dropped: Snapshot
  reset: void
}

export interface SnapshotSource {
  readonly events: ControlManager['events']
  followedList(): string[]
}

export interface SnapshotOptions {
  readonly source: SnapshotSource
  readonly log: ScopedLogger
  readonly now?: () => number
  readonly periodMs?: number
  readonly limit?: number
}

export const MIN_SNAPSHOT_PERIOD_MS = 100
export const MIN_SNAPSHOT_LIMIT = 1

export class SnapshotService {
  // snapshot 的事件收发器
  readonly events = new Emitter<SnapshotEvents>((error) => this.log.error(String(error)))

  // 输入参数
  private readonly source: SnapshotSource
  private readonly log: ScopedLogger
  private readonly now: () => number
  private readonly detach: (() => void)[] = []

  // feedback 事件会向 latest 中置入项目
  // latest 是两层映射，第一层以 lowerID 作为键，第二层以 device 作为键
  private readonly latest = new Map<string, Map<string, Feedback>>()

  // 回环快照存储列表与其参数
  private ring: RingBuffer<Snapshot>
  private periodMs: number
  private limit: number
  private nextAt: number | null = null

  private started = false

  constructor(options: SnapshotOptions) {
    this.source = options.source
    this.log = options.log
    this.now = options.now ?? (() => performance.now())
    this.periodMs = Math.max(MIN_SNAPSHOT_PERIOD_MS, options.periodMs ?? 1000)
    this.limit = Math.max(MIN_SNAPSHOT_LIMIT, options.limit ?? 3600)
    this.ring = new RingBuffer<Snapshot>(this.limit)
  }

  get capacity(): number {
    return this.limit
  }

  get period(): number {
    return this.periodMs
  }

  list(): Snapshot[] {
    return this.ring.toArray()
  }

  // 订阅事件获取返回数据包和关注列表
  start(): void {
    if (this.started) {
      return
    }
    this.started = true
    this.detach.push(
      this.source.events.on('feedback', ({ lowerId, feedback }) => {
        let devices = this.latest.get(lowerId)
        if (!devices) {
          devices = new Map()
          this.latest.set(lowerId, devices)
        }
        devices.set(feedback.device, feedback)
      }),
    )
    this.detach.push(
      this.source.events.on('follow', (list) => {
        const followed = new Set(list)
        for (const lowerId of [...this.latest.keys()]) {
          if (!followed.has(lowerId)) {
            this.latest.delete(lowerId)
          }
        }
      }),
    )
  }

  stop(): void {
    if (!this.started) {
      return
    }
    this.started = false
    for (const off of this.detach) {
      off()
    }
    this.detach.length = 0
    this.nextAt = null
  }

  // 应用设置
  configure(options: { periodMs?: number; limit?: number }): void {
    if (
      options.periodMs !== undefined &&
      Number.isInteger(options.periodMs) &&
      options.periodMs >= MIN_SNAPSHOT_PERIOD_MS &&
      options.periodMs !== this.periodMs
    ) {
      this.periodMs = options.periodMs
      this.nextAt = null
    }
    if (options.limit !== undefined && Number.isInteger(options.limit) && options.limit >= MIN_SNAPSHOT_LIMIT && options.limit !== this.limit) {
      this.limit = options.limit
      const ring = new RingBuffer<Snapshot>(this.limit)
      for (const snapshot of this.ring.toArray()) {
        ring.push(snapshot)
      }
      this.ring = ring
      this.events.emit('reset', undefined)
    }
  }

  // ticker 触发事件，储存快照
  tick(): void {
    if (!this.started) {
      return
    }
    const followed = this.source.followedList()
    const now = this.now()
    if (followed.length === 0) {
      this.nextAt = null
      return
    }
    if (this.nextAt === null) {
      this.nextAt = now
    }
    if (now < this.nextAt) {
      return
    }
    this.nextAt += this.periodMs
    if (this.nextAt < now) {
      this.nextAt = now + this.periodMs
    }
    const devices: Record<string, Record<string, Feedback>> = {}
    for (const lowerId of followed) {
      const entries = this.latest.get(lowerId)
      if (!entries || entries.size === 0) {
        continue
      }
      devices[lowerId] = Object.fromEntries(entries)
    }
    if (Object.keys(devices).length === 0) {
      return
    }
    const snapshot: Snapshot = { timestamp: Date.now(), devices }
    if (this.ring.isFull) {
      this.events.emit('dropped', this.ring.toArray()[0])
    }
    this.ring.push(snapshot)
    this.events.emit('recorded', snapshot)
  }

  clear(): void {
    this.ring.clear()
    this.events.emit('reset', undefined)
  }
}
