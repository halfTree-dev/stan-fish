import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Ticker } from './ticker'

describe('Ticker', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(0)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  function create(intervalMs: number, callback: (now: number) => void): { ticker: Ticker; lag(ms: number): void } {
    let offset = 0
    const ticker = new Ticker(intervalMs, callback, () => Date.now() + offset)
    return {
      ticker,
      lag(ms: number) {
        offset = ms
      },
    }
  }

  it('rejects an interval that is not a positive number', () => {
    expect(() => new Ticker(0, () => undefined)).toThrow(RangeError)
    expect(() => new Ticker(-5, () => undefined)).toThrow(RangeError)
    expect(() => new Ticker(Number.NaN, () => undefined)).toThrow(RangeError)
  })

  it('fires immediately on start and then once per interval', () => {
    const fires: number[] = []
    const { ticker } = create(250, (now) => {
      fires.push(now)
    })
    expect(ticker.isRunning).toBe(false)
    ticker.start()
    expect(ticker.isRunning).toBe(true)
    vi.advanceTimersByTime(0)
    expect(fires).toEqual([0])
    vi.advanceTimersByTime(1000)
    expect(fires).toEqual([0, 250, 500, 750, 1000])
    ticker.stop()
    expect(ticker.isRunning).toBe(false)
    vi.advanceTimersByTime(5000)
    expect(fires).toHaveLength(5)
  })

  it('is idempotent on start and stop', () => {
    let count = 0
    const { ticker } = create(100, () => {
      count += 1
    })
    ticker.start()
    ticker.start()
    vi.advanceTimersByTime(100)
    expect(count).toBe(2)
    ticker.stop()
    ticker.stop()
    vi.advanceTimersByTime(1000)
    expect(count).toBe(2)
  })

  it('restarts with an immediate fire', () => {
    let count = 0
    const { ticker } = create(100, () => {
      count += 1
    })
    ticker.start()
    vi.advanceTimersByTime(100)
    ticker.stop()
    ticker.start()
    vi.advanceTimersByTime(0)
    expect(count).toBe(3)
  })

  it('realigns to the grid after a late fire instead of drifting', () => {
    const fires: number[] = []
    const { ticker, lag } = create(250, (now) => {
      fires.push(now)
    })
    ticker.start()
    vi.advanceTimersByTime(0)
    expect(fires).toEqual([0])
    lag(20)
    vi.advanceTimersByTime(250)
    expect(fires).toEqual([0, 270])
    vi.advanceTimersByTime(230)
    expect(fires).toEqual([0, 270, 500])
    vi.advanceTimersByTime(250)
    expect(fires).toEqual([0, 270, 500, 750])
    ticker.stop()
  })

  it('skips missed intervals when the clock jumps far ahead', () => {
    const fires: number[] = []
    const { ticker, lag } = create(250, (now) => {
      fires.push(now)
    })
    ticker.start()
    vi.advanceTimersByTime(0)
    lag(9750)
    vi.advanceTimersByTime(250)
    expect(fires).toEqual([0, 10_000])
    vi.advanceTimersByTime(250)
    expect(fires).toEqual([0, 10_000, 10_250])
    ticker.stop()
  })

  it('lets the callback stop the ticker without rescheduling', () => {
    let count = 0
    let ticker: Ticker
    ticker = new Ticker(100, () => {
      count += 1
      ticker.stop()
    }, () => Date.now())
    ticker.start()
    vi.advanceTimersByTime(1000)
    expect(count).toBe(1)
    expect(ticker.isRunning).toBe(false)
  })
})
