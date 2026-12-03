// config.ts
// 配置处理管理器

import type { MqttConfig } from './mqtt'

// 网络连接配置结构体
export interface ConnectionDefaults {
  readonly host: string
  readonly port: string
  readonly username: string
  readonly password: string
}

// 环境变量键值对映射类型
export type Environment = Readonly<Record<string, string | undefined>>

export function readText(env: Environment, key: string): string {
  const value = env[key]
  return typeof value === 'string' ? value.trim() : ''
}

export function parsePort(value: string): number | null {
  const text = value.trim()
  if (!/^\d{1,5}$/.test(text)) {
    return null
  }
  const port = Number(text)
  return port >= 1 && port <= 65535 ? port : null
}

// 从环境中读取 MQTT 连接配置
export function readConnectionDefaults(env: Environment): ConnectionDefaults {
  return {
    host: readText(env, 'MQTT_IP'),
    port: readText(env, 'MQTT_WS_PORT'),
    username: readText(env, 'MQTT_USER'),
    password: readText(env, 'MQTT_PASSWORD'),
  }
}

// 将连接配置转化为 MQTT 连接配置
export function toMqttConfig(defaults: ConnectionDefaults, clientId: string): MqttConfig {
  return {
    host: defaults.host,
    port: parsePort(defaults.port) ?? 0,
    username: defaults.username,
    password: defaults.password,
    clientId,
  }
}

export interface MediaConfig {
  readonly ip: string
  readonly webrtcHttpPort: number
  readonly readUser: string
  readonly readPassword: string
}

export function readMediaConfig(env: Environment): MediaConfig {
  return {
    ip: readText(env, 'MTX_IP'),
    webrtcHttpPort: parsePort(readText(env, 'MTX_WEBRTC_HTTP_PORT')) ?? 0,
    readUser: readText(env, 'MTX_READ_USER'),
    readPassword: readText(env, 'MTX_READ_PASSWORD'),
  }
}

export function whepUrl(config: MediaConfig, path: string): string {
  return `http://${config.ip}:${config.webrtcHttpPort}/${path}/whep`
}
