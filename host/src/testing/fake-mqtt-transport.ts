import type { ClientSubscribeCallback, IConnackPacket, PacketCallback } from 'mqtt'
import type { MqttTransport } from '../services/mqtt'

type Handler = (...args: never[]) => void

export interface Published {
  readonly topic: string
  readonly payload: string
}

export class FakeMqttTransport implements MqttTransport {
  connected = false
  endCalls = 0
  readonly published: Published[] = []
  readonly subscribed: string[] = []
  readonly unsubscribed: string[] = []
  private readonly handlers = new Map<string, Set<Handler>>()

  on(event: string, listener: Handler): unknown {
    let set = this.handlers.get(event)
    if (!set) {
      set = new Set()
      this.handlers.set(event, set)
    }
    set.add(listener)
    return this
  }

  emit(event: string, ...args: unknown[]): void {
    for (const listener of [...(this.handlers.get(event) ?? [])]) {
      ;(listener as (...values: unknown[]) => void)(...args)
    }
  }

  simulateConnect(): void {
    this.connected = true
    this.emit('connect', { cmd: 'connack', returnCode: 0, sessionPresent: false } as IConnackPacket)
  }

  simulateReconnect(): void {
    this.emit('reconnect')
  }

  simulateClose(): void {
    this.connected = false
    this.emit('close')
  }

  simulateError(message: string, reasonCode?: number): void {
    const error = new Error(message) as Error & { reasonCode?: number }
    if (reasonCode !== undefined) {
      error.reasonCode = reasonCode
    }
    this.emit('error', error)
  }

  simulateBrokerDisconnect(reasonCode = 0): void {
    this.emit('disconnect', { cmd: 'disconnect', reasonCode })
  }

  simulateMessage(topic: string, payload: string): void {
    this.emit('message', topic, Buffer.from(payload, 'utf8'), undefined)
  }

  publish(topic: string, message: string, _opts: { qos: 0 }, callback?: PacketCallback): unknown {
    this.published.push({ topic, payload: message })
    callback?.()
    return this
  }

  subscribe(topic: string, _opts: { qos: 0 }, callback?: ClientSubscribeCallback): unknown {
    this.subscribed.push(topic)
    callback?.(null, [{ topic, qos: 0 }])
    return this
  }

  unsubscribe(topic: string, callback?: PacketCallback): unknown {
    this.unsubscribed.push(topic)
    callback?.()
    return this
  }

  end(_force?: boolean, callback?: PacketCallback): unknown {
    this.endCalls += 1
    this.connected = false
    callback?.()
    return this
  }
}
