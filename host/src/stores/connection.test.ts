import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { MqttState } from '../services/mqtt'
import { defineConnectionStore, OPERATOR_DISCONNECT_REASON } from './connection'

const DEFAULTS = { host: 'broker.example', port: '9001', username: 'app', password: 'secret' }

describe('connection store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  function setup(current: MqttState = 'disconnected') {
    const mqtt = {
      current,
      connect: vi.fn(() => true),
      disconnect: vi.fn(),
    }
    const useConnection = defineConnectionStore({ mqtt, clientId: 'host-1', defaults: DEFAULTS })
    return { mqtt, connection: useConnection() }
  }

  it('prefills the form from the defaults and reports the initial state', () => {
    const { connection } = setup()
    expect(connection.form).toEqual(DEFAULTS)
    expect(connection.state).toBe('disconnected')
    expect(connection.statusText).toBe('未连接')
    expect(connection.isBusy).toBe(false)
    expect(connection.isConnected).toBe(false)
  })

  it('connects with the form values and the client id', () => {
    const { mqtt, connection } = setup()
    expect(connection.connect()).toBe(true)
    expect(mqtt.connect).toHaveBeenCalledWith({ ...DEFAULTS, port: 9001, clientId: 'host-1' })
    connection.form.host = 'other.example'
    connection.form.port = 'abc'
    connection.connect()
    expect(mqtt.connect).toHaveBeenLastCalledWith({ host: 'other.example', port: 0, username: 'app', password: 'secret', clientId: 'host-1' })
  })

  it('tracks state transitions', () => {
    const { connection } = setup()
    connection.applyState({ state: 'connecting', reason: 'connect requested' })
    expect(connection.isBusy).toBe(true)
    expect(connection.statusText).toBe('正在连接')
    connection.applyState({ state: 'connected', reason: 'connack received' })
    expect(connection.isConnected).toBe(true)
    expect(connection.connectedAt).not.toBeNull()
    expect(connection.statusText).toBe('已连接')
    connection.applyState({ state: 'reconnecting', reason: 'connection closed' })
    expect(connection.isConnected).toBe(false)
    expect(connection.statusText).toBe('正在重试')
    connection.applyState({ state: 'disconnected', reason: OPERATOR_DISCONNECT_REASON })
    expect(connection.connectedAt).toBeNull()
    expect(connection.reason).toBe(OPERATOR_DISCONNECT_REASON)
  })

  it('disconnects through the service and resets the form on request', () => {
    const { mqtt, connection } = setup()
    connection.disconnect()
    expect(mqtt.disconnect).toHaveBeenCalledTimes(1)
    connection.form.host = 'changed'
    connection.resetForm()
    expect(connection.form.host).toBe(DEFAULTS.host)
    connection.setError('boom')
    expect(connection.lastError).toBe('boom')
    connection.connect()
    expect(connection.lastError).toBeNull()
  })

  it('starts in sync with an already connected service', () => {
    const { connection } = setup('connected')
    expect(connection.isConnected).toBe(true)
  })
})
