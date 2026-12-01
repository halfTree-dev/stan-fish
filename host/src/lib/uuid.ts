// uuid.ts
// 具备回退机制的 UUID 生成器

const UUID_PATTERN = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

export function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value)
}

export function uuidFromBytes(input: Uint8Array): string {
  const bytes = Uint8Array.from(input)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export function createUuid(): string {
  const cryptoApi = globalThis.crypto
  if (typeof cryptoApi?.randomUUID === 'function') {
    // 如果 cryptoApi 上下文可用，直接用 API
    // 在 HTTP 不安全上下文中，可能不被允许
    return cryptoApi.randomUUID()
  }
  const bytes = new Uint8Array(16)
  cryptoApi.getRandomValues(bytes)
  // 使用自定义 API 生成 UUID
  return uuidFromBytes(bytes)
}
