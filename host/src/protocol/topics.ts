// topic.ts
// 以 lowerID 构造对应的 topic 地址
// 同时储存协议的基本常量

export interface ProtocolTiming {
  readonly aliveIntervalMs: number
  readonly aliveTimeoutMs: number
  readonly dominateIntervalMs: number
  readonly obeyTimeoutMs: number
}

export const PROTOCOL_TIMING: ProtocolTiming = {
  aliveIntervalMs: 1000,
  aliveTimeoutMs: 6000,
  dominateIntervalMs: 1000,
  obeyTimeoutMs: 6000,
}

export const HOST_ALIVE_TOPIC = 'host/alive'
export const LOWER_ALIVE_TOPIC = 'lower/alive'

const FEEDBACK_PREFIX = 'lower/feedback/'

export function dominateTopic(lowerId: string): string {
  return `host/dominate/${lowerId}`
}

export function betrayTopic(lowerId: string): string {
  return `host/betray/${lowerId}`
}

export function commandTopic(lowerId: string): string {
  return `host/command/${lowerId}`
}

export function requestFullUpdateTopic(lowerId: string): string {
  return `host/request_full_update/${lowerId}`
}

export function obeyTopic(hostId: string): string {
  return `lower/obey/${hostId}`
}

export function rejectTopic(hostId: string): string {
  return `lower/reject/${hostId}`
}

export function lowerBetrayTopic(hostId: string): string {
  return `lower/betray/${hostId}`
}

export function feedbackTopic(lowerId: string): string {
  return `${FEEDBACK_PREFIX}${lowerId}`
}

// 从 topic 地址中提取下位机 ID
export function feedbackLowerId(topic: string): string | null {
  if (!topic.startsWith(FEEDBACK_PREFIX)) {
    return null
  }
  const lowerId = topic.slice(FEEDBACK_PREFIX.length)
  return lowerId ? lowerId : null
}
