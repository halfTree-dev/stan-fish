import { describe, expect, it, vi } from 'vitest'
import { Emitter } from './emitter'

interface TestEvents {
  ping: number
  name: string
}

describe('Emitter', () => {
  it('delivers payloads to every listener in registration order', () => {
    const emitter = new Emitter<TestEvents>()
    const calls: (number | string)[] = []
    emitter.on('ping', (payload) => {
      calls.push(payload)
    })
    emitter.on('ping', (payload) => {
      calls.push(payload * 2)
    })
    emitter.on('name', (payload) => {
      calls.push(payload)
    })
    emitter.emit('ping', 3)
    emitter.emit('name', 'boat')
    expect(calls).toEqual([3, 6, 'boat'])
  })

  it('unsubscribes through the returned function and tolerates repeated calls', () => {
    const emitter = new Emitter<TestEvents>()
    const listener = vi.fn()
    const off = emitter.on('ping', listener)
    off()
    off()
    emitter.emit('ping', 1)
    expect(listener).not.toHaveBeenCalled()
    expect(emitter.listenerCount('ping')).toBe(0)
  })

  it('removes a single listener with off', () => {
    const emitter = new Emitter<TestEvents>()
    const first = vi.fn()
    const second = vi.fn()
    emitter.on('ping', first)
    emitter.on('ping', second)
    emitter.off('ping', first)
    emitter.emit('ping', 1)
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledWith(1)
  })

  it('once listens a single time', () => {
    const emitter = new Emitter<TestEvents>()
    const listener = vi.fn()
    emitter.once('ping', listener)
    emitter.emit('ping', 1)
    emitter.emit('ping', 2)
    expect(listener).toHaveBeenCalledTimes(1)
    expect(listener).toHaveBeenCalledWith(1)
  })

  it('does not call listeners added during the same emit', () => {
    const emitter = new Emitter<TestEvents>()
    const late = vi.fn()
    emitter.on('ping', () => {
      emitter.on('ping', late)
    })
    emitter.emit('ping', 1)
    expect(late).not.toHaveBeenCalled()
    emitter.emit('ping', 2)
    expect(late).toHaveBeenCalledTimes(1)
  })

  it('keeps delivering when a listener throws', () => {
    const onError = vi.fn()
    const emitter = new Emitter<TestEvents>(onError)
    const after = vi.fn()
    emitter.on('ping', () => {
      throw new Error('boom')
    })
    emitter.on('ping', after)
    emitter.emit('ping', 1)
    expect(after).toHaveBeenCalledWith(1)
    expect(onError).toHaveBeenCalledTimes(1)
    expect(onError.mock.calls[0][0]).toBeInstanceOf(Error)
    expect(onError.mock.calls[0][1]).toBe('ping')
  })

  it('reports rejected async listeners through onError', async () => {
    const onError = vi.fn()
    const emitter = new Emitter<TestEvents>(onError)
    emitter.on('ping', async () => {
      throw new Error('async boom')
    })
    emitter.emit('ping', 1)
    await vi.waitFor(() => expect(onError).toHaveBeenCalledTimes(1))
    expect(onError.mock.calls[0][1]).toBe('ping')
  })

  it('clear removes every listener', () => {
    const emitter = new Emitter<TestEvents>()
    emitter.on('ping', () => undefined)
    emitter.on('name', () => undefined)
    emitter.clear()
    expect(emitter.listenerCount('ping')).toBe(0)
    expect(emitter.listenerCount('name')).toBe(0)
  })
})
