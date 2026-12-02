// control.ts
// 管理存活，关注和控制状态
// 当存活、关注、控制状态改变，与数据传入时，触发事件
// 管理超时，更新活、关注、控制状态
// 进行存活 ping 事件，依照 runtime 调用 tick 设置超时

import { Emitter } from '../lib/emitter'

import {
  buildAlive,
  buildBetray,
  buildCommand,
  buildDominate,
  buildRequestFullUpdate,
  hasType,
  isErrorFeedback,
  parseFeedback,
  parseMessage,
  readId,
  readName,
  type Command,
  type Feedback,
  type Message,
} from '../protocol/messages'

import {
  HOST_ALIVE_TOPIC,
  LOWER_ALIVE_TOPIC,
  PROTOCOL_TIMING,
  betrayTopic,
  commandTopic,
  dominateTopic,
  feedbackLowerId,
  feedbackTopic,
  lowerBetrayTopic,
  obeyTopic,
  rejectTopic,
  requestFullUpdateTopic,
  type ProtocolTiming,
} from '../protocol/topics'

import type { MqttService, MqttState } from './mqtt'
import type { ScopedLogger } from './logger'

// ControlState 指明当前设备控制状态
export type ControlState = 'idle' | 'pending' | 'established'


// 事件返回结构体
export interface AliveLower {
  readonly id: string
  readonly name: string
}

export interface ControlSnapshot {
  readonly state: ControlState
  readonly target: string | null
  readonly reason: string
}

export interface FeedbackEvent {
  readonly lowerId: string
  readonly feedback: Feedback
}

// ControlManager 事件收发器接受事件与返回值类型
export interface ControlEvents {
  alive: readonly AliveLower[]
  follow: readonly string[]
  control: ControlSnapshot
  feedback: FeedbackEvent
}


// 控制器传入句柄
export interface ControlOptions {
  readonly mqtt: MqttService
  readonly id: string
  readonly log: ScopedLogger
  readonly now?: () => number
  readonly timing?: Partial<ProtocolTiming>
  readonly isBackground?: () => boolean
}

interface AliveEntry {
  name: string
  seenAt: number
}

export class ControlManager {
  // Emitter 是 ControlManager 的事件收发器
  // alive 触发于存活列表变化时，返回存活列表
  // follow 触发于关注列表变化时，返回关注列表
  // control 触发于控制发出、首次 obey 发回和控制清除时
  // feedback 触发于合法的返回数据接受时
  readonly events = new Emitter<ControlEvents>((error) => this.log.error(String(error)))
  // 事件退订句柄
  private readonly detach: (() => void)[] = []

  // 操作句柄
  private readonly mqtt: MqttService
  private readonly id: string
  private readonly log: ScopedLogger
  private readonly now: () => number
  private readonly timing: ProtocolTiming
  private readonly isBackground: () => boolean

  // 关注与存活列表
  private readonly alive = new Map<string, AliveEntry>()
  private readonly followed = new Set<string>()

  // 下位机控制状态
  private state: ControlState = 'idle'
  private target: string | null = null

  // 事件执行时间戳
  private obeySeenAt: number | null = null
  private dominateSentAt: number | null = null
  private nextAliveSend: number | null = null
  private nextDominateSend: number | null = null
  private started = false

  constructor(options: ControlOptions) {
    this.mqtt = options.mqtt
    this.id = options.id
    this.log = options.log
    this.now = options.now ?? (() => performance.now())
    this.timing = { ...PROTOCOL_TIMING, ...options.timing }
    this.isBackground = options.isBackground ?? (() => false)
  }

  get controlState(): ControlState {
    return this.state
  }

  get controlTarget(): string | null {
    return this.target
  }

  get isStarted(): boolean {
    return this.started
  }

  // 获取存活列表
  aliveList(): AliveLower[] {
    return [...this.alive].map(([id, entry]) => ({ id, name: entry.name }))
  }

  // 获取关注列表
  followedList(): string[] {
    return [...this.followed]
  }

  isFollowed(id: string): boolean {
    return this.followed.has(id)
  }

  start(): void {
    if (this.started) {
      return
    }
    this.started = true
    // 从 MQTT 注册事件，然后储存退订句柄到 detach
    this.detach.push(this.mqtt.events.on('state', ({ state, reason }) => this.onMqttState(state, reason)))
    this.detach.push(this.mqtt.events.on('message', ({ topic, payload }) => this.onMessage(topic, payload)))
    // 从 MQTT 广播频段订阅话题
    // 注意，void 关键字作用在于丢弃右侧表达式的结果
    void this.mqtt.subscribe(LOWER_ALIVE_TOPIC)
    void this.mqtt.subscribe(obeyTopic(this.id))
    void this.mqtt.subscribe(rejectTopic(this.id))
    void this.mqtt.subscribe(lowerBetrayTopic(this.id))
  }

  async stop(): Promise<void> {
    if (!this.started) {
      return
    }
    this.started = false

    // 退订所有事件句柄
    for (const off of this.detach) {
      off()
    }
    this.detach.length = 0
  
    // 解除控制
    await this.releaseControl('service stopped')

    // 解除 MQTT 监听，停止关注，卸载存活单位
    for (const id of [...this.followed]) {
      await this.mqtt.unsubscribe(feedbackTopic(id))
    }
    this.followed.clear()
    this.alive.clear()
    this.nextAliveSend = null
    for (const topic of [LOWER_ALIVE_TOPIC, obeyTopic(this.id), rejectTopic(this.id), lowerBetrayTopic(this.id)]) {
      await this.mqtt.unsubscribe(topic)
    }
  }

  // 将下位机加入关注列表
  async follow(id: string): Promise<boolean> {
    if (!this.alive.has(id) || this.followed.has(id)) {
      return false
    }
    this.followed.add(id)
    // 订阅该下位机的 feedback 话题
    const subscribed = await this.mqtt.subscribe(feedbackTopic(id))
    this.log.info(`following ${this.nameOf(id)} (${id})`)
    this.events.emit('follow', this.followedList())
    // 请求全量更新
    // send 要求传入 topic 和 command
    await this.send(requestFullUpdateTopic(id), buildRequestFullUpdate(this.id, id))
    return subscribed
  }

  // 取消关注
  async unfollow(id: string): Promise<boolean> {
    if (!this.followed.delete(id)) {
      return false
    }
    if (this.target === id) {
      await this.releaseControl('unfollowed')
    }
    const unsubscribed = await this.mqtt.unsubscribe(feedbackTopic(id))
    this.log.info(`unfollowed ${this.nameOf(id)} (${id})`)
    this.events.emit('follow', this.followedList())
    return unsubscribed
  }

  // 请求控制
  requestControl(id: string): boolean {
    if (this.state !== 'idle' || !this.alive.has(id) || !this.mqtt.connected) {
      return false
    }
    // 将控制状态变更为判定中
    this.state = 'pending'
    this.target = id
    this.obeySeenAt = null
    this.dominateSentAt = this.now()
    this.nextDominateSend = this.dominateSentAt
    if (!this.followed.has(id)) {
      void this.follow(id)
    }
    this.log.info(`requesting control of ${this.nameOf(id)} (${id})`)
    this.emitControl('control requested')
    // 发送控制 dominate
    this.sendDominateIfDue(this.dominateSentAt)
    return true
  }

  // 取消控制
  async releaseControl(reason: string = 'released by operator'): Promise<void> {
    if (this.state === 'idle' || this.target === null) {
      return
    }
    if (this.state === 'established') {
      await this.send(betrayTopic(this.target), buildBetray(this.id, this.target))
    }
    this.clearControl(reason)
  }

  sendCommand(command: Command): Promise<boolean> {
    if (this.state !== 'established' || this.target === null) {
      return Promise.resolve(false)
    }
    // 仅当控制状态成立发送控制指令
    return this.send(commandTopic(this.target), buildCommand(this.id, this.target, command))
  }

  requestFullUpdate(): Promise<boolean> {
    if (this.state !== 'established' || this.target === null) {
      return Promise.resolve(false)
    }
    // 请求全量更新
    return this.send(requestFullUpdateTopic(this.target), buildRequestFullUpdate(this.id, this.target))
  }

  tick(): void {
    const now = this.now()
    // 更新存活列表
    this.scanTimeouts(now)
    // 定期发送存活信息
    this.sendAliveIfDue(now)
    // 定期发送控制信息
    this.sendDominateIfDue(now)
  }

  private onMqttState(state: MqttState, _reason: string): void {
    // 当 MQTT 连接或者断开更新本地状态
    if (state === 'connected') {
      const now = this.now()
      this.nextAliveSend = now
      if (this.state !== 'idle') {
        this.nextDominateSend = now
      }
      return
    }
    if (state === 'disconnected') {
      this.nextAliveSend = null
      this.clearControl('mqtt disconnected')
    }
  }

  // 接收消息时处理消息
  private onMessage(topic: string, payload: string): void {
    const data = parseMessage(payload)
    if (!data) {
      this.log.warn(`malformed message on ${topic} ignored`)
      return
    }
    if (topic === LOWER_ALIVE_TOPIC) {
      this.handleAlive(data)
      return
    }
    if (topic === obeyTopic(this.id)) {
      this.handleObey(data)
      return
    }
    if (topic === rejectTopic(this.id)) {
      this.handleReject(data)
      return
    }
    if (topic === lowerBetrayTopic(this.id)) {
      this.handleBetray(data)
      return
    }
    const lowerId = feedbackLowerId(topic)
    if (lowerId !== null) {
      this.handleFeedback(lowerId, data)
    }
  }

  private handleAlive(data: Message): void {
    if (!hasType(data, 'alive')) {
      return
    }
    const id = readId(data, 'id')
    if (!id) {
      this.log.warn('invalid alive message ignored')
      return
    }
    const now = this.now()
    const name = readName(data, 'client_name', id)
    const entry = this.alive.get(id)
    if (entry) {
      entry.name = name
      entry.seenAt = now
      return
    }
    this.alive.set(id, { name, seenAt: now })
    this.log.info(`${name} (${id}) joined the alive list`)
    this.events.emit('alive', this.aliveList())
  }

  private handleObey(data: Message): void {
    if (!hasType(data, 'obey') || this.target === null) {
      return
    }
    if (readId(data, 'host_id') !== this.id || readId(data, 'lower_id') !== this.target) {
      return
    }
    const now = this.now()
    if (this.state === 'pending') {
      this.state = 'established'
      this.obeySeenAt = now
      this.log.info(`${this.nameOf(this.target)} (${this.target}) is under control`)
      this.emitControl('obey received')
      void this.send(requestFullUpdateTopic(this.target), buildRequestFullUpdate(this.id, this.target))
      return
    }
    if (this.state === 'established') {
      this.obeySeenAt = now
    }
  }

  private handleReject(data: Message): void {
    if (!hasType(data, 'reject') || this.state !== 'pending' || this.target === null) {
      return
    }
    if (readId(data, 'host_id') !== this.id || readId(data, 'lower_id') !== this.target) {
      return
    }
    this.clearControl('rejected by lower')
  }

  private handleBetray(data: Message): void {
    if (!hasType(data, 'betray') || this.state === 'idle' || this.target === null) {
      return
    }
    if (readId(data, 'host_id') !== this.id || readId(data, 'lower_id') !== this.target) {
      return
    }
    this.clearControl('lower betrayed')
  }

  private handleFeedback(lowerId: string, data: Message): void {
    if (!this.followed.has(lowerId) || !hasType(data, 'feedback') || readId(data, 'lower_id') !== lowerId) {
      return
    }
    const feedback = parseFeedback(data.feedback)
    if (!feedback) {
      this.log.warn(`invalid feedback from ${lowerId} ignored`)
      return
    }
    if (isErrorFeedback(feedback)) {
      this.log.warn(`feedback error from ${lowerId}: ${JSON.stringify(feedback.parameters)}`)
    }
    this.events.emit('feedback', { lowerId, feedback })
  }

  // 当关注列表和存活列表存在超时
  // 发出事件，并处理逻辑
  private scanTimeouts(now: number): void {
    let aliveChanged = false
    let followChanged = false
    for (const [id, entry] of [...this.alive]) {
      if (now - entry.seenAt <= this.timing.aliveTimeoutMs) {
        continue
      }
      this.alive.delete(id)
      aliveChanged = true
      this.log.info(`${entry.name} (${id}) removed from the alive list (timeout)`)
      if (this.followed.delete(id)) {
        followChanged = true
        void this.mqtt.unsubscribe(feedbackTopic(id))
      }
      if (this.target === id) {
        this.clearControl('target timed out')
      }
    }
    if (aliveChanged) {
      this.events.emit('alive', this.aliveList())
    }
    if (followChanged) {
      this.events.emit('follow', this.followedList())
    }
    if (
      this.state === 'established' &&
      this.obeySeenAt !== null &&
      now - this.obeySeenAt > this.timing.obeyTimeoutMs
    ) {
      this.clearControl(this.isBackground() ? 'obey timeout (page in background)' : 'obey timeout')
      return
    }
    if (
      this.state === 'pending' &&
      this.dominateSentAt !== null &&
      now - this.dominateSentAt > this.timing.obeyTimeoutMs
    ) {
      this.clearControl('no obey within timeout')
    }
  }

  // 发送存活 ping
  private sendAliveIfDue(now: number): void {
    const next = this.nextAliveSend
    if (next === null || now < next || !this.mqtt.connected) {
      return
    }
    this.nextAliveSend = next + this.timing.aliveIntervalMs
    if (this.nextAliveSend < now) {
      this.nextAliveSend = now + this.timing.aliveIntervalMs
    }
    void this.mqtt.publish(HOST_ALIVE_TOPIC, JSON.stringify(buildAlive(this.id)))
  }

  // 发送控制 ping
  private sendDominateIfDue(now: number): void {
    const next = this.nextDominateSend
    if (this.state === 'idle' || this.target === null || next === null || now < next) {
      return
    }
    this.nextDominateSend = next + this.timing.dominateIntervalMs
    if (this.nextDominateSend < now) {
      this.nextDominateSend = now + this.timing.dominateIntervalMs
    }
    if (this.mqtt.connected) {
      void this.mqtt.publish(dominateTopic(this.target), JSON.stringify(buildDominate(this.id, this.target)))
    }
  }

  private clearControl(reason: string): void {
    if (this.state === 'idle') {
      return
    }
    const target = this.target
    this.state = 'idle'
    this.target = null
    this.obeySeenAt = null
    this.dominateSentAt = null
    this.nextDominateSend = null
    this.log.info(`control of ${target} cleared (${reason})`)
    this.emitControl(reason)
  }

  private emitControl(reason: string): void {
    this.events.emit('control', { state: this.state, target: this.target, reason })
  }

  private send(topic: string, message: Message): Promise<boolean> {
    return this.mqtt.publish(topic, JSON.stringify(message))
  }

  private nameOf(id: string): string {
    return this.alive.get(id)?.name ?? id
  }
}
