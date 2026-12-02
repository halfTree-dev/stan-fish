import { Ticker } from '../lib/ticker'
import { ControlManager } from './control'
import { Identity } from './identity'
import { Logger } from './logger'
import { MqttService } from './mqtt'
import { connectMqtt } from './mqtt-client'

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

const ticker = new Ticker(TICK_INTERVAL_MS, () => control.tick())

export function startServices(): void {
  control.start()
  ticker.start()
}

export function stopServices(): void {
  ticker.stop()
  void control.stop()
}
