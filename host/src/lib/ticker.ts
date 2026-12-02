// ticker.ts
// 周期调度器
// 设置调度器，其将周期性调用回调函数

export class Ticker {
  private readonly intervalMs: number
  private readonly callback: (now: number) => void
  private readonly now: () => number
  private handle: ReturnType<typeof setTimeout> | null = null
  private nextAt = 0
  private running = false

  constructor(intervalMs: number, callback: (now: number) => void, now?: () => number) {
    if (!Number.isFinite(intervalMs) || intervalMs <= 0) {
      throw new RangeError(`interval must be a positive number: ${intervalMs}`)
    }
    this.intervalMs = intervalMs
    this.callback = callback
    this.now = now ?? (() => performance.now())
  }

  get isRunning(): boolean {
    return this.running
  }

  start(): void {
    if (this.running) {
      return
    }
    this.running = true
    this.nextAt = this.now()
    this.schedule()
  }

  stop(): void {
    this.running = false
    // 执行回调的句柄位于 handle，stop 会清除该回调
    if (this.handle !== null) {
      clearTimeout(this.handle)
      this.handle = null
    }
  }

  private schedule(): void {
    // schedule 向事件队列中注册 fire 回调，按照 nextAt 指定的时间戳设置超时
    const delay = Math.max(0, this.nextAt - this.now())
    this.handle = setTimeout(() => this.fire(), delay)
  }

  private fire(): void {
    this.handle = null
    const now = this.now()
    // 设定下次回调时间
    this.nextAt += this.intervalMs
    if (this.nextAt < now) {
      this.nextAt = now + this.intervalMs
    }
    // 执行回调，然后计划下一次执行
    this.callback(now)
    if (this.running) {
      this.schedule()
    }
  }
}
