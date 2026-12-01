// logger.ts
// 日志管理对象

import { Emitter } from '../lib/emitter'
import { RingBuffer } from '../lib/ring'

// 日志等级类型
export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const
export type LogLevel = (typeof LOG_LEVELS)[number]

// 日志表单项结构
export interface LogEntry {
  readonly time: number
  readonly level: LogLevel
  readonly scope: string
  readonly message: string
}

// 日志管理器接口
// 该接口用于子模块的日志项
export interface ScopedLogger {
  debug(message: string): void
  info(message: string): void
  warn(message: string): void
  error(message: string): void
}

export interface LoggerEvents {
  appended: LogEntry
}

const ROOT_SCOPE = 'app'

export function isLogLevel(value: unknown): value is LogLevel {
  return typeof value === 'string' && (LOG_LEVELS as readonly string[]).includes(value)
}

// Rank 越高越严重
export function levelRank(level: LogLevel): number {
  return LOG_LEVELS.indexOf(level)
}

// 返回日志项的格式化字符串
export function formatLogEntry(entry: LogEntry): string {
  const time = new Date(entry.time).toISOString()
  return `${time} ${entry.level.toUpperCase().padEnd(5)} [${entry.scope}] ${entry.message}`
}

export class Logger implements ScopedLogger {
  static readonly DEFAULT_CAPACITY = 2000
  readonly events = new Emitter<LoggerEvents>((error) => console.error(error))
  private readonly buffer: RingBuffer<LogEntry>
  private readonly scopes = new Map<string, ScopedLogger>()
  private minLevel: LogLevel = 'debug'

  constructor(capacity: number = Logger.DEFAULT_CAPACITY) {
    this.buffer = new RingBuffer(capacity)
  }

  get level(): LogLevel {
    return this.minLevel
  }

  get count(): number {
    return this.buffer.length
  }

  get capacity(): number {
    return this.buffer.capacity
  }

  setLevel(level: LogLevel): void {
    this.minLevel = level
  }

  // 返回一个 ScopedLogger 对象，该对象位于 Logger 的 scopes 中
  // 获取的子 scope 对象使用其自己的名字执行 write
  scope(name: string): ScopedLogger {
    let scoped = this.scopes.get(name)
    if (!scoped) {
      scoped = {
        // 之所以 name 变量可以由子模块调用传入，是因为 TS 的闭包性质
        // 当函数内部定义函数，那么直到外层函数释放前，name 字段都将活着，内层函数的引用总是有效
        debug: (message) => this.write('debug', name, message),
        info: (message) => this.write('info', name, message),
        warn: (message) => this.write('warn', name, message),
        error: (message) => this.write('error', name, message),
      }
      this.scopes.set(name, scoped)
    }
    return scoped
  }

  debug(message: string): void {
    this.write('debug', ROOT_SCOPE, message)
  }

  info(message: string): void {
    this.write('info', ROOT_SCOPE, message)
  }

  warn(message: string): void {
    this.write('warn', ROOT_SCOPE, message)
  }

  error(message: string): void {
    this.write('error', ROOT_SCOPE, message)
  }

  // 提取历史日志列表
  since(minLevel: LogLevel): LogEntry[] {
    const rank = levelRank(minLevel)
    return this.buffer.toArray().filter((entry) => levelRank(entry.level) >= rank)
  }

  // 提取历史日志文本
  exportText(minLevel: LogLevel = this.minLevel): string {
    // map 函数对 since 的每一个返回值进行函数调用，然后将结果整理为列表
    // join 将列表的每项字符串连接起来
    return this.since(minLevel).map(formatLogEntry).join('\n')
  }

  clear(): void {
    this.buffer.clear()
  }

  // 置入日志项
  private write(level: LogLevel, scope: string, message: string): void {
    if (levelRank(level) < levelRank(this.minLevel)) {
      return
    }
    const entry: LogEntry = { time: Date.now(), level, scope, message }
    this.buffer.push(entry)
    this.events.emit('appended', entry)
  }
}
