import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { formatTimestamp, fromLocalInputValue, toLocalInputValue } from './time'

describe('time helpers', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 10, 30, 12, 34, 56))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('formats a local input value down to seconds', () => {
    expect(toLocalInputValue(Date.now())).toBe('2026-11-30T12:34:56')
    expect(toLocalInputValue(new Date(2026, 0, 2, 3, 4, 5).getTime())).toBe('2026-01-02T03:04:05')
  })

  it('parses local input values back into timestamps', () => {
    expect(fromLocalInputValue('2026-11-30T12:34:56')).toBe(Date.now())
    expect(fromLocalInputValue(' 2026-11-30T12:34 ')).toBe(new Date(2026, 10, 30, 12, 34, 0).getTime())
  })

  it('rejects malformed values', () => {
    expect(fromLocalInputValue('')).toBeNull()
    expect(fromLocalInputValue('2026-11-30')).toBeNull()
    expect(fromLocalInputValue('2026-13-30T12:00')).toBeNull()
    expect(fromLocalInputValue('yesterday')).toBeNull()
    expect(fromLocalInputValue('2026-11-30T25:00')).toBeNull()
  })

  it('formats a timestamp for display', () => {
    expect(formatTimestamp(Date.now())).toBe('2026-11-30 12:34:56')
  })
})
