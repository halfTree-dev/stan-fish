import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LOG_LEVELS, Logger, formatLogEntry, isLogLevel, levelRank, type LogEntry } from './logger'

describe('Logger', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-11-30T12:00:00.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('records entries with time, level and root scope', () => {
    const logger = new Logger()
    logger.debug('a')
    logger.info('b')
    logger.warn('c')
    logger.error('d')
    const entries = logger.since('debug')
    expect(entries.map((entry) => entry.level)).toEqual(['debug', 'info', 'warn', 'error'])
    expect(entries.every((entry) => entry.scope === 'app')).toBe(true)
    expect(entries.every((entry) => entry.time === Date.parse('2026-11-30T12:00:00.000Z'))).toBe(true)
  })

  it('tags entries with the scope name and reuses scoped loggers', () => {
    const logger = new Logger()
    expect(logger.scope('mqtt')).toBe(logger.scope('mqtt'))
    expect(logger.scope('mqtt')).not.toBe(logger.scope('control'))
    logger.scope('mqtt').info('connected')
    expect(logger.since('debug')).toEqual([
      { time: Date.now(), level: 'info', scope: 'mqtt', message: 'connected' },
    ])
  })

  it('drops the oldest entries beyond the capacity', () => {
    const logger = new Logger(3)
    expect(logger.capacity).toBe(3)
    for (let index = 1; index <= 5; index += 1) {
      logger.info(`m${index}`)
    }
    expect(logger.count).toBe(3)
    expect(logger.since('debug').map((entry) => entry.message)).toEqual(['m3', 'm4', 'm5'])
  })

  it('does not record entries below the minimum level', () => {
    const logger = new Logger()
    logger.setLevel('warn')
    expect(logger.level).toBe('warn')
    logger.debug('hidden')
    logger.info('hidden')
    logger.warn('kept')
    logger.error('kept')
    expect(logger.since('debug').map((entry) => entry.level)).toEqual(['warn', 'error'])
  })

  it('filters by level in since', () => {
    const logger = new Logger()
    logger.debug('d')
    logger.info('i')
    logger.warn('w')
    logger.error('e')
    expect(logger.since('info').map((entry) => entry.level)).toEqual(['info', 'warn', 'error'])
    expect(logger.since('error').map((entry) => entry.level)).toEqual(['error'])
  })

  it('exports one formatted line per entry at or above the level', () => {
    const logger = new Logger()
    logger.debug('noise')
    logger.scope('mqtt').warn('publish failed')
    expect(logger.exportText('warn')).toBe('2026-11-30T12:00:00.000Z WARN  [mqtt] publish failed')
    expect(logger.exportText('debug').split('\n')).toHaveLength(2)
  })

  it('emits appended for every recorded entry', () => {
    const logger = new Logger()
    const received: LogEntry[] = []
    logger.events.on('appended', (entry) => {
      received.push(entry)
    })
    logger.info('one')
    logger.error('two')
    expect(received.map((entry) => entry.message)).toEqual(['one', 'two'])
  })

  it('clear empties the buffer', () => {
    const logger = new Logger()
    logger.info('gone')
    logger.clear()
    expect(logger.count).toBe(0)
    expect(logger.exportText()).toBe('')
  })
})

describe('log level helpers', () => {
  it('ranks levels from debug to error', () => {
    expect(LOG_LEVELS.map((level) => levelRank(level))).toEqual([0, 1, 2, 3])
  })

  it('recognises level names', () => {
    for (const level of LOG_LEVELS) {
      expect(isLogLevel(level)).toBe(true)
    }
    expect(isLogLevel('verbose')).toBe(false)
    expect(isLogLevel(undefined)).toBe(false)
  })

  it('formats an entry', () => {
    const entry: LogEntry = { time: 0, level: 'info', scope: 'app', message: 'hello' }
    expect(formatLogEntry(entry)).toBe('1970-01-01T00:00:00.000Z INFO  [app] hello')
  })
})
