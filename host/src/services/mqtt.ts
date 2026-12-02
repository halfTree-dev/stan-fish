// mqtt.ts
// MQTT 连接管理器

import type {
  ClientSubscribeCallback,
  IClientOptions,
  IConnackPacket,
  IDisconnectPacket,
  OnMessageCallback,
  PacketCallback,
} from 'mqtt'

import { Emitter } from '../lib/emitter'
import type { ScopedLogger } from './logger'


export interface MqttTransport {
  on(event: 'connect', listener: (packet: IConnackPacket) => void): unknown
  on(event: 'message', listener: OnMessageCallback): unknown
  on(event: 'reconnect', listener: () => void): unknown
  on(event: 'close', listener: () => void): unknown
  on(event: 'error', listener: (error: Error) => void): unknown
  on(event: 'disconnect', listener: (packet: IDisconnectPacket) => void): unknown
  publish(topic: string, message: string, opts: { qos: 0 }, callback?: PacketCallback): unknown
  subscribe(topic: string, opts: { qos: 0 }, callback?: ClientSubscribeCallback): unknown
  unsubscribe(topic: string, callback?: PacketCallback): unknown
  end(force?: boolean, callback?: PacketCallback): unknown
  readonly connected: boolean
}
export type MqttConnector = (url: string, options: IClientOptions) => MqttTransport


// MQTT 客户端状态
export type MqttState = 'disconnected' | 'connecting' | 'connected' | 'reconnecting'


// MQTT 事件管线类型定义
export interface MqttStateEvent {
  readonly state: MqttState
  readonly reason: string
}

export interface MqttMessage {
  readonly topic: string
  readonly payload: string
}

export interface MqttEvents {
  state: MqttStateEvent
  message: MqttMessage
  error: string
}


// MQTT 连接参数常量
export interface MqttTiming {
  readonly keepaliveSeconds: number
  readonly connectTimeoutMs: number
  readonly reconnectPeriodMs: number
}
export const MQTT_TIMING: MqttTiming = {
  keepaliveSeconds: 30,
  connectTimeoutMs: 120_000,
  reconnectPeriodMs: 2000,
}

// MQTT 构造传入依赖
export interface MqttServiceOptions {
  readonly log: ScopedLogger
  readonly connector: MqttConnector
  // Partial 语法允许传入的结构仅包含 MqttTiming 的部分字段
  // 对于语句 this.timing = { ...MQTT_TIMING, ...options.timing }
  // 只有有值的字段覆盖默认值
  readonly timing?: Partial<MqttTiming>
}

// MQTT 配置
export interface MqttConfig {
  readonly host: string
  readonly port: number
  readonly username: string
  readonly password: string
  readonly clientId: string
}
export function validateMqttConfig(config: MqttConfig): string | null {
  if (!config.host.trim()) {
    return 'MQTT host is empty'
  }
  if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) {
    return `MQTT port is out of range: ${config.port}`
  }
  if (!config.username) {
    return 'MQTT username is empty'
  }
  if (!config.clientId) {
    return 'MQTT client id is empty'
  }
  return null
}

const CONNACK_REFUSED_MIN = 1
const CONNACK_REFUSED_MAX = 5
function isConnackRefusal(error: Error): boolean {
  // 当 MQTT 连接成功，其返回码为 0；
  // 当对端主动拒绝（由配置导致的错误），返回码为 1 到 5，分别表示不支持的协议版本、客户端标识不合法、服务端不可用、用户名或密码错误、未授权
  // 当其它故障，返回码是其他值。
  // isConnackRefusal 判断是否是配置错误造成的失败
  if (!('reasonCode' in error)) {
    return false
  }
  const code = error.reasonCode
  return typeof code === 'number' && code >= CONNACK_REFUSED_MIN && code <= CONNACK_REFUSED_MAX
}


export class MqttService {
  // MQTTService 事件发射器
  // state 触发于 MQTT 连接状态改变时
  // message 触发于 MQTT 接收到消息时
  // error 触发于 MQTT 错误时
  readonly events = new Emitter<MqttEvents>((error) => this.log.error(String(error)))

  private readonly log: ScopedLogger
  private readonly connector: MqttConnector
  private readonly timing: MqttTiming
  private readonly subscriptions = new Map<string, 0>()
  private readonly decoder = new TextDecoder()
  private transport: MqttTransport | null = null
  private state: MqttState = 'disconnected'

  constructor(options: MqttServiceOptions) {
    this.log = options.log
    this.connector = options.connector
    this.timing = { ...MQTT_TIMING, ...options.timing }
  }

  get current(): MqttState {
    return this.state
  }

  get connected(): boolean {
    return this.state === 'connected'
  }

  get subscribedTopics(): string[] {
    return [...this.subscriptions.keys()]
  }

  buildUrl(config: MqttConfig): string {
    return `wss://${config.host}:${config.port}`
  }

  clientOptions(config: MqttConfig): IClientOptions {
    return {
      username: config.username,
      password: config.password,
      clientId: config.clientId,
      keepalive: this.timing.keepaliveSeconds,
      connectTimeout: this.timing.connectTimeoutMs,
      reconnectPeriod: this.timing.reconnectPeriodMs,
      clean: true,
      queueQoSZero: false,
      resubscribe: false,
      reconnectOnConnackError: false,
      protocolVersion: 4,
    }
  }

  connect(config: MqttConfig): boolean {
    const problem = validateMqttConfig(config)
    if (problem) {
      this.fail(`cannot connect: ${problem}`)
      return false
    }
    if (this.transport !== null) {
      this.log.warn('connect ignored because a connection is already in progress')
      return false
    }
    const url = this.buildUrl(config)
    const transport = this.connector(url, this.clientOptions(config))
    this.transport = transport
    this.log.info(`connecting to ${url} as ${config.username}`)
    this.setState('connecting', 'connect requested')
    transport.on('connect', () => this.onConnect(transport))
    transport.on('message', (topic, payload) => this.onMessage(topic, payload))
    transport.on('reconnect', () => this.setState('reconnecting', 'retrying'))
    transport.on('close', () => this.onClose(transport))
    transport.on('error', (error) => this.onError(error))
    transport.on('disconnect', (packet) => {
      this.log.warn(`broker sent a disconnect packet (reasonCode ${packet.reasonCode})`)
    })
    return true
  }

  disconnect(reason: string = 'disconnected by operator'): void {
    const transport = this.transport
    if (transport === null) {
      return
    }
    this.transport = null
    this.setState('disconnected', reason)
    transport.end(true, (error) => {
      if (error) {
        this.log.warn(`error while ending the client: ${error.message}`)
      }
    })
  }

  subscribe(topic: string): Promise<boolean> {
    this.subscriptions.set(topic, 0)
    const transport = this.transport
    if (!this.connected || transport === null) {
      return Promise.resolve(true)
    }
    return new Promise((resolve) => {
      transport.subscribe(topic, { qos: 0 }, (error) => {
        if (error) {
          this.log.warn(`subscribe ${topic} failed: ${error.message}`)
          resolve(false)
          return
        }
        this.log.debug(`subscribed ${topic}`)
        resolve(true)
      })
    })
  }

  unsubscribe(topic: string): Promise<boolean> {
    if (!this.subscriptions.delete(topic)) {
      return Promise.resolve(true)
    }
    const transport = this.transport
    if (!this.connected || transport === null) {
      return Promise.resolve(true)
    }
    return new Promise((resolve) => {
      transport.unsubscribe(topic, (error) => {
        if (error) {
          this.log.warn(`unsubscribe ${topic} failed: ${String(error?.message)}`)
          resolve(false)
          return
        }
        resolve(true)
      })
    })
  }

  publish(topic: string, payload: string): Promise<boolean> {
    const transport = this.transport
    if (!this.connected || transport === null) {
      this.log.debug(`publish dropped because we are not connected: ${topic}`)
      return Promise.resolve(false)
    }
    return new Promise((resolve) => {
      transport.publish(topic, payload, { qos: 0 }, (error) => {
        if (error) {
          this.log.warn(`publish failed on ${topic}: ${error.message}`)
          resolve(false)
          return
        }
        resolve(true)
      })
    })
  }

  private onConnect(transport: MqttTransport): void {
    if (transport !== this.transport) {
      return
    }
    this.setState('connected', 'connack received')
    for (const topic of this.subscriptions.keys()) {
      transport.subscribe(topic, { qos: 0 }, (error) => {
        if (error && transport === this.transport) {
          this.log.warn(`resubscribe ${topic} failed: ${error.message}`)
        }
      })
    }
  }

  private onClose(transport: MqttTransport): void {
    if (transport !== this.transport) {
      return
    }
    this.setState('reconnecting', 'connection closed')
  }

  private onError(error: Error): void {
    this.log.warn(`mqtt error: ${error.message}`)
    this.events.emit('error', error.message)
    if (isConnackRefusal(error)) {
      this.disconnect(`refused by broker: ${error.message}`)
    }
  }

  private onMessage(topic: string, payload: Uint8Array): void {
    this.events.emit('message', { topic, payload: this.decoder.decode(payload) })
  }

  private setState(state: MqttState, reason: string): void {
    if (this.state === state) {
      return
    }
    this.state = state
    this.log.info(`state -> ${state} (${reason})`)
    this.events.emit('state', { state, reason })
  }

  private fail(message: string): void {
    this.log.error(message)
    this.events.emit('error', message)
  }
}
