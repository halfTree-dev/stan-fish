// emitter.ts
// 本项目定制的类 EventEmitter 事件收发器

// 定义 Listener 是一个函数，接收一个 payload 参数，返回空或者一个 Promise。
// 之所以不直接定义之，而是先写出一个只有方法 bivarianceHack 的对象类型，再用 ['bivarianceHack'] 取出这个方法的类型。
// 是因为这样得到的函数将被 TS 视为方法而非普通函数。这将使得其可以兼容派生类型参数传入，参数类型是双变的：
// 这就使得当指定的 Payload 是派生类型如 string | number 时，传入参数 Payload 的类型为 string 也是合法的
// 参考：https://stackoverflow.com/questions/52667959/what-is-the-purpose-of-bivariancehack-in-typescript-types
type Listener<Payload> = {
  bivarianceHack(payload: Payload): void | Promise<void>
}['bivarianceHack']

// Record<never, never> 是空映射，等价为没有任何属性的对象类型，结构上等价于 {}。
type EventMap = Record<never, never>

// Events extends EventMap，强调 events 是键为事件名、值为 payload 类型的映射类型
// interface TestEvents {
//   ping: number
//   name: string
// }
// emitter.emit('ping', 3)
// emitter.emit('name', 'boat')
// 调用 handler 时，按照 TestEvents 中键对应的值解析 payload 类型。
export class Emitter<Events extends EventMap> {
  private readonly handlers = new Map<keyof Events, Set<Listener<Events[keyof Events]>>>()
  private readonly onError: (error: unknown, event: keyof Events) => void

  constructor(onError?: (error: unknown, event: keyof Events) => void) {
    this.onError = onError ?? (() => undefined)
  }

  // 绑定事件名和载荷
  on<Key extends keyof Events>(event: Key, listener: Listener<Events[Key]>): () => void {
    let set = this.handlers.get(event)
    if (!set) {
      set = new Set()
      this.handlers.set(event, set)
    }
    set.add(listener)
    // 闭包性质：返回函数留存对 event 和 listener 的引用，随时可以发起退订
    // 用户调用该函数取消绑定
    return () => this.off(event, listener)
  }

  // 绑定只触发一次的事件名和载荷
  once<Key extends keyof Events>(event: Key, listener: Listener<Events[Key]>): () => void {
    const off = this.on(event, (payload) => {
      // 退订自己然后触发一次
      off()
      return listener(payload)
    })
    return off
  }

  // 退订事件的指定触发器
  off<Key extends keyof Events>(event: Key, listener: Listener<Events[Key]>): void {
    this.handlers.get(event)?.delete(listener)
  }

  listenerCount(event: keyof Events): number {
    return this.handlers.get(event)?.size ?? 0
  }

  // 触发事件
  emit<Key extends keyof Events>(event: Key, payload: Events[Key]): void {
    const set = this.handlers.get(event)
    if (!set) return
    for (const listener of [...set]) {
      let result: void | Promise<void>
      try {
        // 运行所有触发器
        result = listener(payload)
      } catch (error: unknown) {
        // 隔离错误，并将发生的错误送入 onError 处理器
        this.onError(error, event)
        continue
      }
      if (result instanceof Promise) {
        // 如果 result 是 Promise，那么为其添加被 reject 时的回调
        // 回调会在 reject 就绪后触发
        result.catch((error: unknown) => this.onError(error, event))
      }
    }
  }

  clear(): void {
    this.handlers.clear()
  }
}
