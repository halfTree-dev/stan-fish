import mqtt from 'mqtt'
import type { MqttConnector } from './mqtt'

export const connectMqtt: MqttConnector = (url, options) => mqtt.connect(url, options)
