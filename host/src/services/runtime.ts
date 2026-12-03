// runtime.ts
// 群贤毕至
// 实例化并启动各项单例模式服务
// 主要包括 logger, mqtt, control 和 snapshot
// ticker 作为定时器，还定期激活服务事件

import { Ticker } from '../lib/ticker'
import { ControlManager } from './control'
import { Identity } from './identity'
import { InputService } from './input'
import { Logger } from './logger'
import { MqttService } from './mqtt'
import { connectMqtt } from './mqtt-client'
import { SnapshotService } from './snapshot'

const TICK_INTERVAL_MS = 250

export const logger = new Logger()

export const identity = new Identity(localStorage)

export const mqtt = new MqttService({ log: logger.scope('mqtt'), connector: connectMqtt })

export const control = new ControlManager({
  mqtt,
  id: identity.id,
  log: logger.scope('control'),
  isBackground: () => document.visibilityState === 'hidden',
})
export const snapshot = new SnapshotService({ source: control, log: logger.scope('snapshot') })
export const input = new InputService({ control, log: logger.scope('input') })

const ticker = new Ticker(TICK_INTERVAL_MS, () => {
  control.tick()
  snapshot.tick()
})

export function startServices(): void {
  control.start()
  snapshot.start()
  ticker.start()
}

export function stopServices(): void {
  ticker.stop()
  snapshot.stop()
  void control.stop()
}
