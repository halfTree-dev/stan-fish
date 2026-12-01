import { describe, expect, it } from 'vitest'
import { RingBuffer } from './ring'

describe('RingBuffer', () => {
  it('rejects a capacity that is not a positive integer', () => {
    expect(() => new RingBuffer<number>(0)).toThrow(RangeError)
    expect(() => new RingBuffer<number>(-1)).toThrow(RangeError)
    expect(() => new RingBuffer<number>(1.5)).toThrow(RangeError)
  })

  it('keeps the newest items once full', () => {
    const ring = new RingBuffer<number>(3)
    for (let value = 1; value <= 5; value += 1) {
      ring.push(value)
    }
    expect(ring.length).toBe(3)
    expect(ring.isFull).toBe(true)
    expect(ring.toArray()).toEqual([3, 4, 5])
  })

  it('reports isFull as false before the capacity is reached', () => {
    const ring = new RingBuffer<number>(2)
    ring.push(1)
    expect(ring.isFull).toBe(false)
    expect(ring.length).toBe(1)
  })

  it('toArray returns a copy that does not affect the buffer', () => {
    const ring = new RingBuffer<number>(2)
    ring.push(1)
    const copy = ring.toArray()
    copy.push(99)
    expect(ring.toArray()).toEqual([1])
    expect(ring.length).toBe(1)
  })

  it('clear empties the buffer without changing the capacity', () => {
    const ring = new RingBuffer<number>(2)
    ring.push(1)
    ring.push(2)
    ring.clear()
    expect(ring.length).toBe(0)
    expect(ring.capacity).toBe(2)
    expect(ring.isFull).toBe(false)
  })
})
