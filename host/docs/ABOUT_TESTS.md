# *.test.ts 作为测试单元

## 基本知识

在本次的 Typescript 项目开发中，使用了测试单元进行样例测试，在此记录：

位于 package.json 中，有定义 test 命令
```json
  "scripts": {
    "dev": "vite",
    "build": "vue-tsc -b && vite build",
    "preview": "vite preview",
    "test": "vitest run"
  },
```

`vitest run` 会逐个执行每个 .test.ts 模块，测试与它们同名的 ts 模块，按照规则测试它们是否能够正常工作。

常见的测试如下
```ts
import { describe, expect, it } from 'vitest'
import { RingBuffer } from './ring'

describe('RingBuffer', () => {
  it('keeps the newest items once full', () => {
    const ring = new RingBuffer<number>(3)
    for (let value = 1; value <= 5; value += 1) {
      ring.push(value)
    }
    expect(ring.length).toBe(3)
    expect(ring.isFull).toBe(true)
    expect(ring.toArray()).toEqual([3, 4, 5])
  })
})
```

第一行导入的三个函数来自 Vitest，也就是运行测试的工具。`describe` 把一组相关的测试圈在一起并起个名字，这里是被测的类名，它只影响输出时的分组显示。

`it` 是一个具体的场景，第一个参数是一句自然语言描述，第二个参数是要执行的函数。函数里先准备条件（容量为 3 的缓冲，依次推入 1 到 5），然后用 `expect` 做检查：`expect(ring.length).toBe(3)`。

`toEqual` 用于数组、对象这类结构的逐项比较。任何一个 `expect` 不成立，这条 `it` 就被记为失败，并打印出期望与实际情况。

常见的检查方式还有
| 写法 | 含义 | 本项目中的用例 |
|---|---|---|
| `toBe(x)` | 严格相等 | `expect(ring.length).toBe(3)` |
| `toEqual(x)` | 结构逐项相等 | `expect(calls).toEqual([3, 6, 'boat'])` |
| `toThrow(RangeError)` | 调用时抛出指定类型的异常 | `expect(() => new RingBuffer(0)).toThrow(RangeError)` |
| `toBe(true)` / `toBe(false)` | 布尔判定 | `expect(isValidUuid('abc')).toBe(false)` |
| `toHaveBeenCalled()` / `toHaveBeenCalledWith(1)` | 某个函数被调用过、带某参数被调用过 | 事件发射器的监听器 |

## 测试的运行

写好的测试需要一个程序去逐个执行并汇总结果，这个程序为测试运行器，本项目用的是 Vitest。运行时其完成三个步骤

1. 按 `vite.config.ts` 中 `test.include` 给出的模式（`src/**/*.test.ts`）找出所有测试文件；

2. 把每个文件加载进一个独立的 Node.js 进程环境执行，收集每条 `it` 的通过或失败；

3. 打印汇总。

```sh
 Test Files  5 passed (5)
      Tests  37 passed (37)
```

## 依赖外部条件的行为

- 假时钟

`vi.useFakeTimers()` 会让 `Date.now()`、`setTimeout` 等时间相关函数改由 Vitest 控制，`vi.setSystemTime(new Date('2026-11-30T12:00:00.000Z'))` 把“现在”固定在这个时刻。

- 假全局对象

`vi.stubGlobal('crypto', { getRandomValues: ... })` 把全局的 `crypto` 换成一个只有 `getRandomValues` 的对象，用来模拟 HTTP 页面下没有 `randomUUID` 的环境，验证 UUID 的回退路径。

- 间谍函数

`vi.fn()` 创建一个空函数，它会记录自己被调用了几次、每次的参数是什么。把间谍作为监听器注册到事件发射器上，之后用 `toHaveBeenCalledTimes(1)` 检查只触发了一次。

- 替身

identity 的测试需要一个 localStorage，于是在测试文件里写了一个 `MemoryStorage` 类，用 `Map` 实现同样的 `getItem`/`setItem` 接口，然后把它传给 `new Identity(storage)`。

## 测试文件与构建的关系

`vue-tsc -b` 会把 `src/**/*.test.ts` 一并做类型检查，所以测试代码也要满足 `erasableSyntaxOnly`、`noUnusedLocals` 这些规则，前面构建报出的几处类型错误正是测试文件先发现的。Vite 打包时则不会把测试文件打进产物，因为没有任何业务代码 import 它们，打包只从入口 `index.html → main.ts` 出发收集能到达的模块。

## 总结

测试能保证的是：写测试时想到的场景，在之后每次修改中都保持正确。它不能保证没想到的场景，也不能代替与真实 broker 的联调。所以 3b 的策略是把协议逻辑写在不接触浏览器、不接触 mqtt.js 的类里，用假的 MQTT 连接和假时钟覆盖状态机的各条转换路径；真实网络与浏览器证书行为留给部署后的联调。