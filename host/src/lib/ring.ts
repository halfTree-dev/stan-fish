// ring.ts
// 构造一个环形缓冲区
// 针对指定的缓冲区长度 capacity，维护一个列表，push 向其中加入元素
// push 直到超过列表长度时，最早加入的对象被剔除

export class RingBuffer<Item> {
  private items: Item[] = []
  readonly capacity: number

  constructor(capacity: number) {
    if (!Number.isInteger(capacity) || capacity < 1) {
      throw new RangeError(`capacity must be a positive integer: ${capacity}`)
    }
    this.capacity = capacity
  }

  push(item: Item): void {
    this.items.push(item)
    if (this.items.length > this.capacity) {
      this.items.splice(0, this.items.length - this.capacity)
    }
  }

  // 使用 getter 来封装 length 和 isFull
  // 保证容器内字段的读写安全，同时暴露接口给其它对象

  get length(): number {
    return this.items.length
  }

  get isFull(): boolean {
    return this.items.length >= this.capacity
  }

  toArray(): Item[] {
    return [...this.items]
  }

  clear(): void {
    this.items = []
  }
}
