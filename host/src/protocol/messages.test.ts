import { describe, expect, it } from 'vitest'
import {
  buildAlive,
  buildBetray,
  buildCommand,
  buildDominate,
  buildRequestFullUpdate,
  hasType,
  isErrorFeedback,
  isMessage,
  parseFeedback,
  parseMessage,
  readErrorOperation,
  readErrorMessage,
  readId,
  readName,
} from './messages'

describe('parseMessage', () => {
  it('parses json objects', () => {
    expect(parseMessage('{"type":"alive","id":"x"}')).toEqual({ type: 'alive', id: 'x' })
  })

  it('returns null for invalid json, arrays and primitives', () => {
    expect(parseMessage('nope')).toBeNull()
    expect(parseMessage('[1,2]')).toBeNull()
    expect(parseMessage('"text"')).toBeNull()
    expect(parseMessage('42')).toBeNull()
    expect(parseMessage('null')).toBeNull()
    expect(isMessage(null)).toBe(false)
    expect(isMessage([])).toBe(false)
    expect(isMessage({})).toBe(true)
  })
})

describe('field readers', () => {
  it('checks the message type', () => {
    expect(hasType({ type: 'alive' }, 'alive')).toBe(true)
    expect(hasType({ type: 'alive' }, 'obey')).toBe(false)
    expect(hasType({}, 'alive')).toBe(false)
  })

  it('reads non-empty string ids and rejects anything else', () => {
    expect(readId({ id: 'abc' }, 'id')).toBe('abc')
    expect(readId({ id: '' }, 'id')).toBeNull()
    expect(readId({ id: 42 }, 'id')).toBeNull()
    expect(readId({}, 'id')).toBeNull()
  })

  it('reads a name with a fallback', () => {
    expect(readName({ client_name: 'KingFish' }, 'client_name', 'fallback')).toBe('KingFish')
    expect(readName({ client_name: '' }, 'client_name', 'fallback')).toBe('fallback')
    expect(readName({ client_name: 7 }, 'client_name', 'fallback')).toBe('fallback')
    expect(readName({}, 'client_name', 'fallback')).toBe('fallback')
  })
})

describe('message builders', () => {
  it('builds every envelope defined in protocol.md', () => {
    expect(buildAlive('H')).toEqual({ type: 'alive', id: 'H' })
    expect(buildDominate('H', 'L')).toEqual({ type: 'dominate', host_id: 'H', lower_id: 'L' })
    expect(buildBetray('H', 'L')).toEqual({ type: 'betray', host_id: 'H', lower_id: 'L' })
    expect(buildRequestFullUpdate('H', 'L')).toEqual({ type: 'request_full_update', host_id: 'H', lower_id: 'L' })
    const command = { device: 'thruster', operation: 'pwm_duty', parameters: [{ id: 1, value: 0.5 }] }
    expect(buildCommand('H', 'L', command)).toEqual({ type: 'command', host_id: 'H', lower_id: 'L', command })
  })
})

describe('feedback', () => {
  it('accepts the structures from devices.md', () => {
    expect(parseFeedback({ device: 'magnet', related: 'switch', parameters: [{ enable: true }] })).toEqual({
      device: 'magnet',
      related: 'switch',
      parameters: [{ enable: true }],
    })
    expect(parseFeedback({ device: 'gnss', related: 'locate', parameters: [] })).toEqual({
      device: 'gnss',
      related: 'locate',
      parameters: [],
    })
  })

  it('rejects malformed feedback', () => {
    expect(parseFeedback(null)).toBeNull()
    expect(parseFeedback('thruster')).toBeNull()
    expect(parseFeedback({ device: 'thruster' })).toBeNull()
    expect(parseFeedback({ device: 1, related: 'switch', parameters: [] })).toBeNull()
    expect(parseFeedback({ device: 'thruster', related: 'switch', parameters: {} })).toBeNull()
  })

  it('recognises error feedback and extracts its operation and message', () => {
    const feedback = parseFeedback({
      device: 'thruster',
      related: 'error',
      parameters: [{ operation: 'pwm_duty', message: 'value out of range: 1.5' }],
    })
    expect(feedback).not.toBeNull()
    expect(isErrorFeedback(feedback!)).toBe(true)
    expect(readErrorOperation(feedback!)).toBe('pwm_duty')
    expect(readErrorMessage(feedback!)).toBe('value out of range: 1.5')
  })

  it('handles error feedback without an operation and with a missing message', () => {
    const unavailable = parseFeedback({ device: 'camera', related: 'error', parameters: [{ message: 'device unavailable' }] })!
    expect(readErrorOperation(unavailable)).toBeNull()
    expect(readErrorMessage(unavailable)).toBe('device unavailable')
    const broken = parseFeedback({ device: 'camera', related: 'error', parameters: [] })!
    expect(readErrorMessage(broken)).toBe('unknown error')
    const normal = parseFeedback({ device: 'magnet', related: 'switch', parameters: [{ enable: true }] })!
    expect(isErrorFeedback(normal)).toBe(false)
    expect(readErrorMessage(normal)).toBe('unknown error')
  })
})
