import { describe, expect, it } from 'vitest'
import { FakeMqttTransport } from '../testing/fake-mqtt-transport'
import { Logger } from './logger'
import { MqttService, validateMqttConfig, type MqttConfig, type MqttMessage, type MqttStateEvent } from './mqtt'

const CONFIG: MqttConfig = {
  host: 'broker.example',
  port: 9001,
  username: 'app',
  password: 'secret',
  clientId: 'host-1',
}

function setup() {
  const logger = new Logger()
  const calls: { url: string; options: Record<string, unknown> }[] = []
  const transports: FakeMqttTransport[] = []
  const service = new MqttService({
    log: logger.scope('mqtt'),
    connector: (url, options) => {
      calls.push({ url, options: options as Record<string, unknown> })
      const transport = new FakeMqttTransport()
      transports.push(transport)
      return transport
    },
  })
  const states: MqttStateEvent[] = []
  const errors: string[] = []
  const messages: MqttMessage[] = []
  service.events.on('state', (event) => {
    states.push(event)
  })
  service.events.on('error', (message) => {
    errors.push(message)
  })
  service.events.on('message', (message) => {
    messages.push(message)
  })
  return { service, calls, transports, states, errors, messages }
}

describe('validateMqttConfig', () => {
  it('accepts a complete config', () => {
    expect(validateMqttConfig(CONFIG)).toBeNull()
  })

  it('reports an empty host, a bad port, an empty username and an empty client id', () => {
    expect(validateMqttConfig({ ...CONFIG, host: '  ' })).toMatch(/host/)
    expect(validateMqttConfig({ ...CONFIG, port: 0 })).toMatch(/port/)
    expect(validateMqttConfig({ ...CONFIG, port: 70000 })).toMatch(/port/)
    expect(validateMqttConfig({ ...CONFIG, port: 9001.5 })).toMatch(/port/)
    expect(validateMqttConfig({ ...CONFIG, username: '' })).toMatch(/username/)
    expect(validateMqttConfig({ ...CONFIG, clientId: '' })).toMatch(/client id/)
  })
})

describe('MqttService', () => {
  it('connects over wss with the given credentials and browser-safe options', () => {
    const { service, calls } = setup()
    expect(service.connect(CONFIG)).toBe(true)
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('wss://broker.example:9001')
    expect(calls[0].options).toMatchObject({
      username: 'app',
      password: 'secret',
      clientId: 'host-1',
      keepalive: 30,
      connectTimeout: 120_000,
      reconnectPeriod: 2000,
      clean: true,
      queueQoSZero: false,
      resubscribe: false,
      protocolVersion: 4,
    })
  })

  it('refuses an invalid config without creating a transport', () => {
    const { service, calls, errors, states } = setup()
    expect(service.connect({ ...CONFIG, host: '' })).toBe(false)
    expect(calls).toHaveLength(0)
    expect(errors[0]).toMatch(/host is empty/)
    expect(states).toEqual([])
  })

  it('ignores a second connect while one is in progress', () => {
    const { service, transports } = setup()
    service.connect(CONFIG)
    expect(service.connect(CONFIG)).toBe(false)
    expect(transports).toHaveLength(1)
    expect(service.current).toBe('connecting')
  })

  it('moves to connected on connack and resubscribes the recorded topics', async () => {
    const { service, transports, states } = setup()
    await service.subscribe('lower/alive')
    service.connect(CONFIG)
    expect(transports[0].subscribed).toEqual([])
    transports[0].simulateConnect()
    expect(service.current).toBe('connected')
    expect(service.connected).toBe(true)
    expect(states.map((event) => event.state)).toEqual(['connecting', 'connected'])
    expect(transports[0].subscribed).toEqual(['lower/alive'])
  })

  it('moves to reconnecting when the connection closes and stays there on retries', () => {
    const { service, transports, states } = setup()
    service.connect(CONFIG)
    transports[0].simulateConnect()
    transports[0].simulateClose()
    expect(service.current).toBe('reconnecting')
    transports[0].simulateReconnect()
    transports[0].simulateClose()
    transports[0].simulateReconnect()
    expect(service.current).toBe('reconnecting')
    expect(states.map((event) => event.state)).toEqual(['connecting', 'connected', 'reconnecting'])
    transports[0].simulateConnect()
    expect(service.current).toBe('connected')
  })

  it('moves to reconnecting when the first attempt fails before connack', () => {
    const { service, transports, states } = setup()
    service.connect(CONFIG)
    transports[0].simulateClose()
    expect(service.current).toBe('reconnecting')
    expect(states.map((event) => event.state)).toEqual(['connecting', 'reconnecting'])
  })

  it('ends the connection when the broker refuses it with a connack return code', () => {
    const { service, transports, states, errors } = setup()
    service.connect(CONFIG)
    transports[0].simulateError('Connection refused: Bad username or password', 4)
    expect(service.current).toBe('disconnected')
    expect(states.at(-1)?.reason).toMatch(/refused by broker/)
    expect(transports[0].endCalls).toBe(1)
    expect(errors).toEqual(['Connection refused: Bad username or password'])
    transports[0].simulateClose()
    expect(service.current).toBe('disconnected')
    expect(states).toHaveLength(2)
    expect(service.connect(CONFIG)).toBe(true)
  })

  it('keeps the connection on other errors but reports them', () => {
    const { service, transports, states, errors } = setup()
    service.connect(CONFIG)
    transports[0].simulateConnect()
    transports[0].simulateError('WebSocket error')
    expect(service.current).toBe('connected')
    expect(states).toHaveLength(2)
    expect(errors).toEqual(['WebSocket error'])
  })

  it('treats a connack return code outside 1 to 5 as a non-refusal error', () => {
    const { service, transports } = setup()
    service.connect(CONFIG)
    transports[0].simulateError('protocol error', 147)
    expect(service.current).toBe('connecting')
    expect(transports[0].endCalls).toBe(0)
  })

  it('decodes message payloads as utf-8', () => {
    const { service, transports, messages } = setup()
    service.connect(CONFIG)
    transports[0].simulateConnect()
    transports[0].simulateMessage('lower/alive', '{"client_name":"翠鸟"}')
    expect(messages).toEqual([{ topic: 'lower/alive', payload: '{"client_name":"翠鸟"}' }])
  })

  it('publishes only while connected', async () => {
    const { service, transports } = setup()
    expect(await service.publish('host/alive', '{}')).toBe(false)
    service.connect(CONFIG)
    expect(await service.publish('host/alive', '{}')).toBe(false)
    transports[0].simulateConnect()
    expect(await service.publish('host/alive', '{"type":"alive"}')).toBe(true)
    expect(transports[0].published).toEqual([{ topic: 'host/alive', payload: '{"type":"alive"}' }])
  })

  it('unsubscribes from the broker and the record', async () => {
    const { service, transports } = setup()
    service.connect(CONFIG)
    transports[0].simulateConnect()
    await service.subscribe('lower/feedback/a')
    expect(await service.unsubscribe('lower/feedback/a')).toBe(true)
    expect(service.subscribedTopics).toEqual([])
    expect(transports[0].unsubscribed).toEqual(['lower/feedback/a'])
    expect(await service.unsubscribe('lower/feedback/never')).toBe(true)
    expect(transports[0].unsubscribed).toHaveLength(1)
  })

  it('disconnect ends the transport and ignores its late events', () => {
    const { service, transports, states } = setup()
    service.connect(CONFIG)
    transports[0].simulateConnect()
    service.disconnect()
    expect(service.current).toBe('disconnected')
    expect(transports[0].endCalls).toBe(1)
    const count = states.length
    transports[0].simulateClose()
    transports[0].simulateConnect()
    transports[0].simulateMessage('lower/alive', '{}')
    expect(states).toHaveLength(count)
    expect(service.connected).toBe(false)
    service.disconnect()
    expect(transports[0].endCalls).toBe(1)
  })

  it('logs a broker disconnect packet without changing state', () => {
    const logger = new Logger()
    const transport = new FakeMqttTransport()
    const service = new MqttService({ log: logger.scope('mqtt'), connector: () => transport })
    const states: MqttStateEvent[] = []
    service.events.on('state', (event) => {
      states.push(event)
    })
    service.connect(CONFIG)
    transport.simulateConnect()
    transport.simulateBrokerDisconnect(135)
    expect(service.current).toBe('connected')
    expect(states).toHaveLength(2)
    expect(logger.since('warn').map((entry) => entry.message)).toEqual([
      'broker sent a disconnect packet (reasonCode 135)',
    ])
  })
})
