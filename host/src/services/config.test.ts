import { describe, expect, it } from 'vitest'
import { parsePort, readConnectionDefaults, readMediaConfig, readText, toMqttConfig, whepUrl } from './config'

describe('config helpers', () => {
  it('reads trimmed text and treats missing values as empty', () => {
    const env = { MQTT_IP: ' 192.168.56.10 ', MQTT_USER: 'app' }
    expect(readText(env, 'MQTT_IP')).toBe('192.168.56.10')
    expect(readText(env, 'MQTT_USER')).toBe('app')
    expect(readText(env, 'MQTT_PASSWORD')).toBe('')
    expect(readText({ MQTT_PASSWORD: undefined }, 'MQTT_PASSWORD')).toBe('')
  })

  it('parses ports and rejects anything outside 1 to 65535', () => {
    expect(parsePort('9001')).toBe(9001)
    expect(parsePort(' 8889 ')).toBe(8889)
    expect(parsePort('1')).toBe(1)
    expect(parsePort('65535')).toBe(65535)
    expect(parsePort('0')).toBeNull()
    expect(parsePort('65536')).toBeNull()
    expect(parsePort('123456')).toBeNull()
    expect(parsePort('abc')).toBeNull()
    expect(parsePort('')).toBeNull()
    expect(parsePort('90.1')).toBeNull()
    expect(parsePort('-1')).toBeNull()
  })

  it('reads the connection form defaults from the environment', () => {
    expect(
      readConnectionDefaults({ MQTT_IP: 'h', MQTT_WS_PORT: '9001', MQTT_USER: 'u', MQTT_PASSWORD: 'p', MTX_IP: 'x' }),
    ).toEqual({ host: 'h', port: '9001', username: 'u', password: 'p' })
    expect(readConnectionDefaults({})).toEqual({ host: '', port: '', username: '', password: '' })
  })

  it('converts form defaults into an mqtt config with an unparseable port mapped to 0', () => {
    expect(toMqttConfig({ host: 'h', port: '9001', username: 'u', password: 'p' }, 'client')).toEqual({
      host: 'h',
      port: 9001,
      username: 'u',
      password: 'p',
      clientId: 'client',
    })
    expect(toMqttConfig({ host: 'h', port: 'bad', username: 'u', password: 'p' }, 'client').port).toBe(0)
  })
})

describe('media config', () => {
  it('reads the mediamtx settings from the environment', () => {
    expect(
      readMediaConfig({ MTX_IP: ' 192.168.56.10 ', MTX_WEBRTC_HTTP_PORT: '8889', MTX_READ_USER: 'viewer', MTX_READ_PASSWORD: 'pw' }),
    ).toEqual({ ip: '192.168.56.10', webrtcHttpPort: 8889, readUser: 'viewer', readPassword: 'pw' })
    expect(readMediaConfig({})).toEqual({ ip: '', webrtcHttpPort: 0, readUser: '', readPassword: '' })
  })

  it('builds the whep endpoint from the published path', () => {
    const config = readMediaConfig({ MTX_IP: 'vm', MTX_WEBRTC_HTTP_PORT: '8889' })
    expect(whepUrl(config, 'cam_abc')).toBe('http://vm:8889/cam_abc/whep')
  })
})
