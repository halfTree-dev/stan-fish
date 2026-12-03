import { describe, expect, it } from 'vitest'
import { Emitter } from '../lib/emitter'
import type { ControlEvents } from './control'
import { Logger } from './logger'
import { SnapshotService } from './snapshot'
import type { Feedback } from '../protocol/messages'

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

const thruster: Feedback = { device: 'thruster', related: 'pwm_duty', parameters: [{ id: 1, value: 0.2 }] }
const magnet: Feedback = { device: 'magnet', related: 'switch', parameters: [{ enable: true }] }

function setup(options: { periodMs?: number; limit?: number } = {}) {
  let now = 5000
  let followed: string[] = []
  const events = new Emitter<ControlEvents>()
  const recorded: number[] = []
  const dropped: number[] = []
  let resets = 0
  const service = new SnapshotService({
    source: { events, followedList: () => followed },
    log: new Logger().scope('snapshot'),
    now: () => now,
    ...options,
  })
  service.events.on('recorded', (snapshot) => {
    recorded.push(snapshot.timestamp)
  })
  service.events.on('dropped', (snapshot) => {
    dropped.push(snapshot.timestamp)
  })
  service.events.on('reset', () => {
    resets += 1
  })
  service.start()
  return {
    service,
    recorded,
    dropped,
    get resets() {
      return resets
    },
    follow(list: string[]) {
      followed = list
      events.emit('follow', list)
    },
    feedback(lowerId: string, device: Feedback) {
      events.emit('feedback', { lowerId, feedback: device })
    },
    advance(ms: number) {
      now += ms
    },
  }
}

describe('SnapshotService', () => {
  it('does nothing while nothing is followed', () => {
    const context = setup()
    context.feedback(A, thruster)
    context.advance(10_000)
    context.service.tick()
    expect(context.recorded).toEqual([])
  })

  it('samples immediately on the first tick after following and then once per period', () => {
    const context = setup({ periodMs: 1000 })
    context.follow([A])
    context.feedback(A, thruster)
    context.service.tick()
    expect(context.recorded).toHaveLength(1)
    context.advance(250)
    context.service.tick()
    expect(context.recorded).toHaveLength(1)
    context.advance(750)
    context.service.tick()
    expect(context.recorded).toHaveLength(2)
  })

  it('merges the latest feedback of every followed device', () => {
    const context = setup()
    context.follow([A, B])
    context.feedback(A, thruster)
    context.feedback(B, magnet)
    context.feedback(A, magnet)
    context.service.tick()
    expect(context.service.list()[0].devices).toEqual({ [A]: { thruster, magnet }, [B]: { magnet } })
  })

  it('omits followed devices without data and skips empty samples', () => {
    const context = setup()
    context.follow([A, B])
    context.service.tick()
    expect(context.recorded).toEqual([])
    context.feedback(B, magnet)
    context.advance(1000)
    context.service.tick()
    expect(context.recorded).toHaveLength(1)
    expect(context.service.list()[0].devices).toEqual({ [B]: { magnet } })
  })

  it('drops stale data of devices that are no longer followed', () => {
    const context = setup()
    context.follow([A])
    context.feedback(A, thruster)
    context.follow([])
    context.follow([A])
    context.service.tick()
    expect(context.recorded).toEqual([])
  })

  it('keeps at most limit snapshots and reports the dropped one', () => {
    const context = setup({ periodMs: 100, limit: 2 })
    context.follow([A])
    context.feedback(A, thruster)
    for (let index = 0; index < 3; index += 1) {
      context.service.tick()
      context.advance(100)
    }
    const list = context.service.list()
    expect(context.recorded).toHaveLength(3)
    expect(list).toHaveLength(2)
    expect(context.dropped).toEqual([context.recorded[0]])
    expect(list.map((item) => item.timestamp)).toEqual(context.recorded.slice(1))
  })

  it('reconfigures the period and the limit', () => {
    const context = setup({ periodMs: 1000, limit: 5 })
    context.follow([A])
    context.feedback(A, thruster)
    context.service.tick()
    context.service.configure({ periodMs: 500, limit: 1 })
    expect(context.service.period).toBe(500)
    expect(context.service.capacity).toBe(1)
    expect(context.resets).toBe(1)
    expect(context.service.list()).toHaveLength(1)
    context.service.tick()
    expect(context.recorded).toHaveLength(2)
    expect(context.dropped).toEqual([context.recorded[0]])
    context.advance(499)
    context.service.tick()
    expect(context.recorded).toHaveLength(2)
    context.advance(1)
    context.service.tick()
    expect(context.recorded).toHaveLength(3)
  })

  it('ignores invalid configuration values', () => {
    const context = setup({ periodMs: 1000, limit: 5 })
    context.service.configure({ periodMs: 10, limit: 0 })
    expect(context.service.period).toBe(1000)
    expect(context.service.capacity).toBe(5)
    expect(context.resets).toBe(0)
  })

  it('stops sampling after stop and resumes on start', () => {
    const context = setup()
    context.follow([A])
    context.feedback(A, thruster)
    context.service.stop()
    context.service.tick()
    expect(context.recorded).toEqual([])
    context.service.start()
    context.service.tick()
    expect(context.recorded).toHaveLength(1)
  })

  it('clear empties the buffer', () => {
    const context = setup()
    context.follow([A])
    context.feedback(A, thruster)
    context.service.tick()
    context.service.clear()
    expect(context.service.list()).toEqual([])
    expect(context.resets).toBe(1)
  })
})
