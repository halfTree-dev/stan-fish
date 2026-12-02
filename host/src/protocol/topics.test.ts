import { describe, expect, it } from 'vitest'
import {
  HOST_ALIVE_TOPIC,
  LOWER_ALIVE_TOPIC,
  PROTOCOL_TIMING,
  betrayTopic,
  commandTopic,
  dominateTopic,
  feedbackLowerId,
  feedbackTopic,
  lowerBetrayTopic,
  obeyTopic,
  rejectTopic,
  requestFullUpdateTopic,
} from './topics'

describe('protocol topics', () => {
  it('matches the topics defined in protocol.md', () => {
    expect(HOST_ALIVE_TOPIC).toBe('host/alive')
    expect(LOWER_ALIVE_TOPIC).toBe('lower/alive')
    expect(dominateTopic('L')).toBe('host/dominate/L')
    expect(betrayTopic('L')).toBe('host/betray/L')
    expect(commandTopic('L')).toBe('host/command/L')
    expect(requestFullUpdateTopic('L')).toBe('host/request_full_update/L')
    expect(obeyTopic('H')).toBe('lower/obey/H')
    expect(rejectTopic('H')).toBe('lower/reject/H')
    expect(lowerBetrayTopic('H')).toBe('lower/betray/H')
    expect(feedbackTopic('L')).toBe('lower/feedback/L')
  })

  it('extracts the lower id from a feedback topic and rejects other topics', () => {
    expect(feedbackLowerId('lower/feedback/abc')).toBe('abc')
    expect(feedbackLowerId('lower/feedback/')).toBeNull()
    expect(feedbackLowerId('lower/alive')).toBeNull()
    expect(feedbackLowerId('host/command/abc')).toBeNull()
    expect(feedbackLowerId(feedbackTopic('x'))).toBe('x')
  })

  it('uses the periods and timeouts from protocol.md', () => {
    expect(PROTOCOL_TIMING).toEqual({
      aliveIntervalMs: 1000,
      aliveTimeoutMs: 6000,
      dominateIntervalMs: 1000,
      obeyTimeoutMs: 6000,
    })
  })
})
