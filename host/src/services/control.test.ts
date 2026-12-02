import { describe, expect, it, vi } from 'vitest'
import { FakeMqttTransport, type Published } from '../testing/fake-mqtt-transport'
import { Logger } from './logger'
import { MqttService, type MqttConfig } from './mqtt'
import { ControlManager, type AliveLower, type ControlSnapshot, type FeedbackEvent } from './control'

const HOST = '11111111-1111-4111-8111-111111111111'
const LOWER_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const LOWER_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const OTHER_HOST = '22222222-2222-4222-8222-222222222222'

const CONFIG: MqttConfig = { host: 'broker.example', port: 9001, username: 'app', password: 'x', clientId: 'host-1' }

const TIMING = { aliveIntervalMs: 1000, aliveTimeoutMs: 6000, dominateIntervalMs: 1000, obeyTimeoutMs: 6000 }

function json(value: unknown): string {
  return JSON.stringify(value)
}

function alive(id: string, name = id): string {
  return json({ type: 'alive', id, client_name: name })
}

function obey(lowerId: string, hostId = HOST): string {
  return json({ type: 'obey', host_id: hostId, lower_id: lowerId })
}

function dominateCount(transport: FakeMqttTransport, lowerId = LOWER_A): number {
  return transport.published.filter((item) => item.topic === `host/dominate/${lowerId}`).length
}

function setup() {
  let now = 1000
  const logger = new Logger()
  const transport = new FakeMqttTransport()
  const mqtt = new MqttService({ log: logger.scope('mqtt'), connector: () => transport })
  const isBackground = vi.fn(() => false)
  const control = new ControlManager({
    mqtt,
    id: HOST,
    log: logger.scope('control'),
    now: () => now,
    timing: TIMING,
    isBackground,
  })
  const aliveEvents: (readonly AliveLower[])[] = []
  const followEvents: (readonly string[])[] = []
  const controlEvents: ControlSnapshot[] = []
  const feedbackEvents: FeedbackEvent[] = []
  control.events.on('alive', (list) => {
    aliveEvents.push(list)
  })
  control.events.on('follow', (list) => {
    followEvents.push(list)
  })
  control.events.on('control', (snapshot) => {
    controlEvents.push(snapshot)
  })
  control.events.on('feedback', (event) => {
    feedbackEvents.push(event)
  })
  return {
    control,
    mqtt,
    transport,
    isBackground,
    aliveEvents,
    followEvents,
    controlEvents,
    feedbackEvents,
    advance(ms: number) {
      now += ms
    },
    published(): Published[] {
      return transport.published
    },
    lastControl(): ControlSnapshot | undefined {
      return controlEvents.at(-1)
    },
  }
}

async function flush(): Promise<void> {
  for (let index = 0; index < 6; index += 1) {
    await Promise.resolve()
  }
}

function connected() {
  const context = setup()
  context.control.start()
  context.mqtt.connect(CONFIG)
  context.transport.simulateConnect()
  return context
}

async function established() {
  const context = connected()
  context.transport.simulateMessage('lower/alive', alive(LOWER_A, 'KingFish'))
  context.control.requestControl(LOWER_A)
  context.transport.simulateMessage(`lower/obey/${HOST}`, obey(LOWER_A))
  await flush()
  context.transport.published.length = 0
  return context
}

function keepAlive(context: ReturnType<typeof setup>, ms: number): void {
  for (let elapsed = 0; elapsed < ms; elapsed += 1000) {
    const step = Math.min(1000, ms - elapsed)
    context.advance(step)
    context.transport.simulateMessage('lower/alive', alive(LOWER_A, 'KingFish'))
  }
}

describe('ControlManager subscriptions and alive broadcast', () => {
  it('subscribes the protocol topics on start', () => {
    const context = connected()
    expect(context.transport.subscribed).toEqual([
      'lower/alive',
      `lower/obey/${HOST}`,
      `lower/reject/${HOST}`,
      `lower/betray/${HOST}`,
    ])
    context.control.start()
    expect(context.transport.subscribed).toHaveLength(4)
  })

  it('broadcasts host/alive once per interval from the moment it connects', () => {
    const context = connected()
    context.control.tick()
    expect(context.published()).toEqual([{ topic: 'host/alive', payload: json({ type: 'alive', id: HOST }) }])
    context.advance(250)
    context.control.tick()
    expect(context.published()).toHaveLength(1)
    context.advance(750)
    context.control.tick()
    expect(context.published()).toHaveLength(2)
    context.advance(5000)
    context.control.tick()
    expect(context.published()).toHaveLength(3)
    expect(context.published().at(-1)).toEqual({ topic: 'host/alive', payload: json({ type: 'alive', id: HOST }) })
  })

  it('does not broadcast while mqtt is disconnected', () => {
    const context = setup()
    context.control.start()
    context.control.tick()
    context.advance(1000)
    context.control.tick()
    expect(context.published()).toEqual([])
  })
})

describe('ControlManager alive list', () => {
  it('adds lower machines on alive messages and emits once per device', () => {
    const context = connected()
    context.transport.simulateMessage('lower/alive', alive(LOWER_A, 'KingFish'))
    context.transport.simulateMessage('lower/alive', alive(LOWER_B, 'Perch'))
    context.transport.simulateMessage('lower/alive', alive(LOWER_A, 'KingFish renamed'))
    expect(context.control.aliveList()).toEqual([
      { id: LOWER_A, name: 'KingFish renamed' },
      { id: LOWER_B, name: 'Perch' },
    ])
    expect(context.aliveEvents).toHaveLength(2)
  })

  it('falls back to the id when client_name is missing and ignores malformed messages', () => {
    const context = connected()
    context.transport.simulateMessage('lower/alive', 'not json')
    context.transport.simulateMessage('lower/alive', json({ type: 'alive' }))
    context.transport.simulateMessage('lower/alive', json({ type: 'dominate', id: LOWER_A }))
    context.transport.simulateMessage('lower/alive', '[1,2]')
    expect(context.control.aliveList()).toEqual([])
    context.transport.simulateMessage('lower/alive', json({ type: 'alive', id: LOWER_A, client_name: 42 }))
    expect(context.control.aliveList()).toEqual([{ id: LOWER_A, name: LOWER_A }])
  })

  it('removes entries 6000 ms after their last alive message', () => {
    const context = connected()
    context.transport.simulateMessage('lower/alive', alive(LOWER_A))
    context.advance(6000)
    context.control.tick()
    expect(context.control.aliveList()).toHaveLength(1)
    context.advance(1)
    context.control.tick()
    expect(context.control.aliveList()).toEqual([])
    expect(context.aliveEvents).toHaveLength(2)
  })

  it('keeps entries alive while their alive messages keep arriving', () => {
    const context = connected()
    for (let round = 0; round < 10; round += 1) {
      context.transport.simulateMessage('lower/alive', alive(LOWER_A))
      context.advance(1000)
      context.control.tick()
    }
    expect(context.control.aliveList()).toEqual([{ id: LOWER_A, name: LOWER_A }])
  })
})

describe('ControlManager follow list', () => {
  it('follows an alive device, subscribes its feedback topic and asks for a full update', async () => {
    const context = connected()
    context.transport.simulateMessage('lower/alive', alive(LOWER_A))
    context.transport.published.length = 0
    expect(await context.control.follow(LOWER_A)).toBe(true)
    expect(context.control.followedList()).toEqual([LOWER_A])
    expect(context.followEvents).toEqual([[LOWER_A]])
    expect(context.transport.subscribed.at(-1)).toBe(`lower/feedback/${LOWER_A}`)
    expect(context.published()).toEqual([
      { topic: `host/request_full_update/${LOWER_A}`, payload: json({ type: 'request_full_update', host_id: HOST, lower_id: LOWER_A }) },
    ])
    expect(await context.control.follow(LOWER_A)).toBe(false)
    expect(await context.control.follow(LOWER_B)).toBe(false)
    expect(context.followEvents).toHaveLength(1)
  })

  it('unfollows a device, unsubscribes its feedback topic and emits the follow list', async () => {
    const context = connected()
    context.transport.simulateMessage('lower/alive', alive(LOWER_A))
    await context.control.follow(LOWER_A)
    context.transport.published.length = 0
    expect(await context.control.unfollow(LOWER_A)).toBe(true)
    expect(context.control.followedList()).toEqual([])
    expect(context.followEvents).toHaveLength(2)
    expect(context.transport.unsubscribed).toEqual([`lower/feedback/${LOWER_A}`])
    expect(context.published()).toEqual([])
    expect(await context.control.unfollow(LOWER_A)).toBe(false)
  })

  it('emits feedback only from followed devices and only for valid payloads', async () => {
    const context = connected()
    context.transport.simulateMessage('lower/alive', alive(LOWER_A))
    context.transport.simulateMessage('lower/alive', alive(LOWER_B))
    await context.control.follow(LOWER_A)
    const good = { type: 'feedback', lower_id: LOWER_A, feedback: { device: 'thruster', related: 'pwm_duty', parameters: [{ id: 1, value: 0.3 }] } }
    context.transport.simulateMessage(`lower/feedback/${LOWER_A}`, json(good))
    expect(context.feedbackEvents).toEqual([{ lowerId: LOWER_A, feedback: good.feedback }])
    context.transport.simulateMessage(`lower/feedback/${LOWER_A}`, json({ ...good, lower_id: LOWER_B }))
    context.transport.simulateMessage(`lower/feedback/${LOWER_A}`, json({ type: 'feedback', lower_id: LOWER_A, feedback: { device: 'thruster' } }))
    context.transport.simulateMessage(`lower/feedback/${LOWER_B}`, json({ ...good, lower_id: LOWER_B }))
    expect(context.feedbackEvents).toHaveLength(1)
    expect(context.transport.subscribed).not.toContain(`lower/feedback/${LOWER_B}`)
  })

  it('emits error feedback like any other feedback', async () => {
    const context = connected()
    context.transport.simulateMessage('lower/alive', alive(LOWER_A))
    await context.control.follow(LOWER_A)
    const error = { device: 'thruster', related: 'error', parameters: [{ operation: 'pwm_duty', message: 'value out of range: 1.5' }] }
    context.transport.simulateMessage(`lower/feedback/${LOWER_A}`, json({ type: 'feedback', lower_id: LOWER_A, feedback: error }))
    expect(context.feedbackEvents).toEqual([{ lowerId: LOWER_A, feedback: error }])
  })

  it('unfollows devices that time out of the alive list', async () => {
    const context = connected()
    context.transport.simulateMessage('lower/alive', alive(LOWER_A))
    await context.control.follow(LOWER_A)
    context.advance(6001)
    context.control.tick()
    expect(context.control.followedList()).toEqual([])
    expect(context.transport.unsubscribed).toEqual([`lower/feedback/${LOWER_A}`])
    expect(context.followEvents).toHaveLength(2)
  })
})

describe('ControlManager control link', () => {
  it('refuses to request control of an unknown device or while disconnected', () => {
    const context = connected()
    expect(context.control.requestControl(LOWER_A)).toBe(false)
    context.transport.simulateMessage('lower/alive', alive(LOWER_A))
    context.mqtt.disconnect()
    expect(context.control.requestControl(LOWER_A)).toBe(false)
    expect(context.controlEvents).toEqual([])
  })

  it('sends dominate immediately and then every interval while pending, and auto-follows', async () => {
    const context = connected()
    context.transport.simulateMessage('lower/alive', alive(LOWER_A))
    context.transport.published.length = 0
    expect(context.control.requestControl(LOWER_A)).toBe(true)
    expect(context.lastControl()).toEqual({ state: 'pending', target: LOWER_A, reason: 'control requested' })
    expect(context.published()).toEqual([{ topic: `host/dominate/${LOWER_A}`, payload: json({ type: 'dominate', host_id: HOST, lower_id: LOWER_A }) }])
    context.advance(250)
    context.control.tick()
    expect(dominateCount(context.transport)).toBe(1)
    context.advance(750)
    context.control.tick()
    expect(dominateCount(context.transport)).toBe(2)
    await flush()
    expect(context.control.followedList()).toEqual([LOWER_A])
    expect(context.control.controlState).toBe('pending')
    expect(context.control.requestControl(LOWER_B)).toBe(false)
  })

  it('becomes established on obey, refreshes on further obey and requests a full update', async () => {
    const context = connected()
    context.transport.simulateMessage('lower/alive', alive(LOWER_A))
    context.control.requestControl(LOWER_A)
    await flush()
    context.controlEvents.length = 0
    context.transport.published.length = 0
    context.transport.simulateMessage(`lower/obey/${HOST}`, obey(LOWER_A, OTHER_HOST))
    expect(context.control.controlState).toBe('pending')
    context.transport.simulateMessage(`lower/obey/${HOST}`, obey(LOWER_B))
    expect(context.control.controlState).toBe('pending')
    context.transport.simulateMessage(`lower/obey/${HOST}`, obey(LOWER_A))
    await flush()
    expect(context.control.controlState).toBe('established')
    expect(context.lastControl()).toEqual({ state: 'established', target: LOWER_A, reason: 'obey received' })
    expect(context.published()).toEqual([
      { topic: `host/request_full_update/${LOWER_A}`, payload: json({ type: 'request_full_update', host_id: HOST, lower_id: LOWER_A }) },
    ])
    keepAlive(context, 5000)
    context.transport.simulateMessage(`lower/obey/${HOST}`, obey(LOWER_A))
    keepAlive(context, 5000)
    context.control.tick()
    expect(context.control.controlState).toBe('established')
    expect(context.controlEvents).toHaveLength(1)
  })

  it('keeps sending dominate while established', async () => {
    const context = await established()
    context.advance(1000)
    context.control.tick()
    expect(dominateCount(context.transport)).toBe(1)
    context.advance(1000)
    context.control.tick()
    expect(dominateCount(context.transport)).toBe(2)
  })

  it('clears control when obey stops arriving for 6000 ms', async () => {
    const context = await established()
    keepAlive(context, 6000)
    context.control.tick()
    expect(context.control.controlState).toBe('established')
    context.advance(1)
    context.control.tick()
    expect(context.control.controlState).toBe('idle')
    expect(context.lastControl()).toEqual({ state: 'idle', target: null, reason: 'obey timeout' })
    expect(context.isBackground).toHaveBeenCalled()
    expect(context.control.aliveList()).toEqual([{ id: LOWER_A, name: 'KingFish' }])
    const dominates = dominateCount(context.transport)
    expect(dominates).toBeGreaterThan(0)
    context.advance(5000)
    context.control.tick()
    expect(dominateCount(context.transport)).toBe(dominates)
    expect(context.control.followedList()).toEqual([LOWER_A])
  })

  it('mentions the background page in the reason when applicable', async () => {
    const context = await established()
    context.isBackground.mockReturnValue(true)
    keepAlive(context, 6001)
    context.control.tick()
    expect(context.lastControl()?.reason).toBe('obey timeout (page in background)')
  })

  it('gives up a pending request after 6000 ms without obey', async () => {
    const context = connected()
    context.transport.simulateMessage('lower/alive', alive(LOWER_A))
    context.control.requestControl(LOWER_A)
    await flush()
    keepAlive(context, 6001)
    context.control.tick()
    expect(context.lastControl()).toEqual({ state: 'idle', target: null, reason: 'no obey within timeout' })
    context.advance(2000)
    context.control.tick()
    expect(dominateCount(context.transport)).toBe(1)
    expect(context.control.followedList()).toEqual([LOWER_A])
  })

  it('stops requesting on reject', () => {
    const context = connected()
    context.transport.simulateMessage('lower/alive', alive(LOWER_A))
    context.control.requestControl(LOWER_A)
    context.transport.simulateMessage(`lower/reject/${HOST}`, json({ type: 'reject', host_id: HOST, lower_id: LOWER_B }))
    expect(context.control.controlState).toBe('pending')
    context.transport.simulateMessage(`lower/reject/${HOST}`, json({ type: 'reject', host_id: HOST, lower_id: LOWER_A }))
    expect(context.lastControl()).toEqual({ state: 'idle', target: null, reason: 'rejected by lower' })
    context.advance(2000)
    context.control.tick()
    expect(dominateCount(context.transport)).toBe(1)
  })

  it('clears control on betray from the lower machine', async () => {
    const context = await established()
    context.transport.simulateMessage(`lower/betray/${HOST}`, json({ type: 'betray', host_id: HOST, lower_id: LOWER_A }))
    expect(context.lastControl()).toEqual({ state: 'idle', target: null, reason: 'lower betrayed' })
    expect(context.control.controlTarget).toBeNull()
  })

  it('sends betray only when releasing an established control', async () => {
    const context = connected()
    context.transport.simulateMessage('lower/alive', alive(LOWER_A))
    context.control.requestControl(LOWER_A)
    await flush()
    context.transport.published.length = 0
    await context.control.releaseControl()
    expect(context.published()).toEqual([])
    expect(context.lastControl()).toEqual({ state: 'idle', target: null, reason: 'released by operator' })
    context.control.requestControl(LOWER_A)
    context.transport.simulateMessage(`lower/obey/${HOST}`, obey(LOWER_A))
    await flush()
    context.transport.published.length = 0
    await context.control.releaseControl()
    expect(context.published()).toEqual([{ topic: `host/betray/${LOWER_A}`, payload: json({ type: 'betray', host_id: HOST, lower_id: LOWER_A }) }])
    expect(context.control.controlState).toBe('idle')
    await context.control.releaseControl()
    expect(context.published()).toHaveLength(1)
  })

  it('releases control and keeps following when unfollowing the controlled device', async () => {
    const context = await established()
    await context.control.unfollow(LOWER_A)
    expect(context.lastControl()).toEqual({ state: 'idle', target: null, reason: 'unfollowed' })
    expect(context.control.followedList()).toEqual([])
    expect(context.published().map((item) => item.topic)).toEqual([`host/betray/${LOWER_A}`])
  })

  it('clears control immediately when mqtt disconnects', async () => {
    const context = await established()
    context.mqtt.disconnect()
    expect(context.lastControl()).toEqual({ state: 'idle', target: null, reason: 'mqtt disconnected' })
    expect(context.control.controlState).toBe('idle')
  })

  it('keeps control through a reconnect and resumes dominate immediately', async () => {
    const context = await established()
    context.transport.published.length = 0
    context.transport.simulateClose()
    expect(context.control.controlState).toBe('established')
    context.advance(2000)
    context.transport.simulateConnect()
    context.control.tick()
    expect(context.control.controlState).toBe('established')
    expect(dominateCount(context.transport)).toBe(1)
  })

  it('sends commands only while established', async () => {
    const context = connected()
    context.transport.simulateMessage('lower/alive', alive(LOWER_A))
    expect(await context.control.sendCommand({ device: 'magnet', operation: 'switch', parameters: [{ enable: true }] })).toBe(false)
    context.control.requestControl(LOWER_A)
    expect(await context.control.sendCommand({ device: 'magnet', operation: 'switch', parameters: [{ enable: true }] })).toBe(false)
    context.transport.simulateMessage(`lower/obey/${HOST}`, obey(LOWER_A))
    await flush()
    context.transport.published.length = 0
    const command = { device: 'light', operation: 'switch', parameters: [{ id: 2, enable: false }] }
    expect(await context.control.sendCommand(command)).toBe(true)
    expect(context.published()).toEqual([
      {
        topic: `host/command/${LOWER_A}`,
        payload: json({ type: 'command', host_id: HOST, lower_id: LOWER_A, command }),
      },
    ])
    expect(await context.control.requestFullUpdate()).toBe(true)
    expect(context.published().at(-1)?.topic).toBe(`host/request_full_update/${LOWER_A}`)
  })

  it('stop releases control, unfollows everything and unsubscribes the protocol topics', async () => {
    const context = await established()
    context.transport.simulateMessage('lower/alive', alive(LOWER_B))
    await context.control.follow(LOWER_B)
    context.transport.published.length = 0
    context.control.tick()
    expect(context.published()).toHaveLength(1)
    context.transport.published.length = 0
    await context.control.stop()
    expect(context.control.controlState).toBe('idle')
    expect(context.control.followedList()).toEqual([])
    expect(context.control.aliveList()).toEqual([])
    expect(context.transport.published.map((item) => item.topic)).toEqual([`host/betray/${LOWER_A}`])
    expect(context.transport.unsubscribed).toEqual([
      `lower/feedback/${LOWER_A}`,
      `lower/feedback/${LOWER_B}`,
      'lower/alive',
      `lower/obey/${HOST}`,
      `lower/reject/${HOST}`,
      `lower/betray/${HOST}`,
    ])
    context.advance(1000)
    context.control.tick()
    expect(context.published()).toHaveLength(1)
    await context.control.stop()
    expect(context.transport.unsubscribed).toHaveLength(6)
  })
})
