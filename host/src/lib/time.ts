// time.ts
// 解析本地时间输入框，将其转置为 UTC 时间（毫秒），或反向操作

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

export function toLocalInputValue(timestamp: number): string {
  const date = new Date(timestamp)
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

const LOCAL_INPUT_PATTERN = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/

export function fromLocalInputValue(value: string): number | null {
  const match = LOCAL_INPUT_PATTERN.exec(value.trim())
  if (!match) {
    return null
  }
  const [, year, month, day, hour, minute, second = '0'] = match
  const parts = [Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second)] as const
  const date = new Date(...parts)
  if (
    Number.isNaN(date.getTime()) ||
    date.getMonth() !== parts[1] ||
    date.getDate() !== parts[2] ||
    date.getHours() !== parts[3] ||
    date.getMinutes() !== parts[4] ||
    date.getSeconds() !== parts[5]
  ) {
    return null
  }
  return date.getTime()
}

export function formatTimestamp(timestamp: number): string {
  return toLocalInputValue(timestamp).replace('T', ' ')
}
