// message.ts
// 构造不同类型的报文
// 也有进行 feedback 的解析

// 报文是字符串为键的映射
// 报文可能是包含 command 或 feedback 的数据结构
export type Message = Record<string, unknown>

// command 结构体
export interface Command {
  readonly device: string
  readonly operation: string
  readonly parameters: unknown[]
}

// feedback 结构体
export interface Feedback {
  readonly device: string
  readonly related: string
  readonly parameters: unknown[]
}

export function isMessage(value: unknown): value is Message {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// 将 payload 转化为 Message 对象，仅当结构合法
export function parseMessage(payload: string): Message | null {
  try {
    const data: unknown = JSON.parse(payload)
    return isMessage(data) ? data : null
  } catch {
    return null
  }
}

// 判断消息类型
export function hasType(data: Message, type: string): boolean {
  return data.type === type
}

// 读取指定字段的值
export function readId(data: Message, key: string): string | null {
  const value = data[key]
  return typeof value === 'string' && value ? value : null
}

// 读取指定字段的值，失败时具有默认值
export function readName(data: Message, key: string, fallback: string): string {
  const value = data[key]
  return typeof value === 'string' && value ? value : fallback
}


// 构造消息结构体
export function buildAlive(id: string): Message {
  return { type: 'alive', id }
}

export function buildDominate(hostId: string, lowerId: string): Message {
  return { type: 'dominate', host_id: hostId, lower_id: lowerId }
}

export function buildBetray(hostId: string, lowerId: string): Message {
  return { type: 'betray', host_id: hostId, lower_id: lowerId }
}

export function buildRequestFullUpdate(hostId: string, lowerId: string): Message {
  return { type: 'request_full_update', host_id: hostId, lower_id: lowerId }
}

export function buildCommand(hostId: string, lowerId: string, command: Command): Message {
  return { type: 'command', host_id: hostId, lower_id: lowerId, command }
}


// 获取 feedback 结构
export function parseFeedback(value: unknown): Feedback | null {
  if (!isMessage(value) || typeof value.device !== 'string' || typeof value.related !== 'string') {
    return null
  }
  if (!Array.isArray(value.parameters)) {
    return null
  }
  return { device: value.device, related: value.related, parameters: value.parameters }
}

// 判断 feedback 是否为错误结构
export const FEEDBACK_ERROR = 'error'
export function isErrorFeedback(feedback: Feedback): boolean {
  return feedback.related === FEEDBACK_ERROR
}

export function readErrorMessage(feedback: Feedback): string {
  const first = feedback.parameters[0]
  if (!isMessage(first) || typeof first.message !== 'string') {
    return 'unknown error'
  }
  return first.message
}

export function readErrorOperation(feedback: Feedback): string | null {
  const first = feedback.parameters[0]
  if (!isMessage(first) || typeof first.operation !== 'string') {
    return null
  }
  return first.operation
}
