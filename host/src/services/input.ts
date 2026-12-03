// input.ts
// 键盘，手柄输入捕获

import { Emitter } from '../lib/emitter'
import { Ticker } from '../lib/ticker'
import {
  applyDeadzone,
  isSignificantChange,
  keyboardVector,
  mixThrusters,
  thrusterCommand,
  CONTROL_KEYS,
  ZERO,
  type Stick,
} from '../lib/mixing'
import { DEFAULT_SETTINGS } from '../lib/settings'
import type { ControlManager } from './control'
import type { ScopedLogger } from './logger'

export type InputSource = 'none' | 'keyboard' | 'gamepad'

export interface InputSnapshot {
  readonly x: number
  readonly y: number
  readonly source: InputSource
  readonly gamepadConnected: boolean
  readonly gamepadName: string | null
}

export interface InputEvents {
  input: InputSnapshot
}

export interface GamepadReading {
  readonly x: number
  readonly y: number
  readonly name: string | null
}

export interface KeyboardHandlers {
  down(code: string): void
  up(code: string): void
}

// InputService 的输入参数
export interface InputOptions {
  readonly control: Pick<ControlManager, 'controlState' | 'sendCommand'>
  readonly log: ScopedLogger
  readonly now?: () => number
  readonly pollGamepad?: () => GamepadReading | null
  readonly bindKeyboard?: (handlers: KeyboardHandlers) => () => void
}

export interface InputSettings {
  readonly keyboardThrust: number
  readonly keyboardTurn: number
  readonly gamepadSampleMs: number
  readonly stickDeadzone: number
  readonly gamepadChangeThreshold: number
}

export const IDLE_SNAPSHOT: InputSnapshot = {
  x: 0,
  y: 0,
  source: 'none',
  gamepadConnected: false,
  gamepadName: null,
}

function readGamepad(): GamepadReading | null {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
    return null
  }
  const pads = navigator.getGamepads()
  for (const pad of pads) {
    if (!pad) {
      continue
    }
    return {
      x: Number.isFinite(pad.axes[0]) ? pad.axes[0] : 0,
      y: Number.isFinite(pad.axes[1]) ? -pad.axes[1] : 0,
      name: pad.id,
    }
  }
  return null
}

function isTextInput(target: EventTarget | null): boolean {
  if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) {
    return false
  }
  const tag = target.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable
}

function bindWindowKeyboard(handlers: KeyboardHandlers): () => void {
  const onDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || isTextInput(event.target)) {
      return
    }
    handlers.down(event.code)
  }
  const onUp = (event: KeyboardEvent) => {
    handlers.up(event.code)
  }
  window.addEventListener('keydown', onDown)
  window.addEventListener('keyup', onUp)
  return () => {
    window.removeEventListener('keydown', onDown)
    window.removeEventListener('keyup', onUp)
  }
}

// InputService 也工作在单例下
export class InputService {
  // 其事件收发器有 input 事件回调
  readonly events = new Emitter<InputEvents>((error) => this.log.error(String(error)))

  private readonly control: InputOptions['control']
  private readonly log: ScopedLogger
  private readonly now: () => number
  private readonly pollGamepad: () => GamepadReading | null
  private readonly bindKeyboard: (handlers: KeyboardHandlers) => () => void

  // 监听按键
  private readonly keys = new Set<string>()
  private settings: InputSettings = {
    keyboardThrust: DEFAULT_SETTINGS.keyboardThrust,
    keyboardTurn: DEFAULT_SETTINGS.keyboardTurn,
    gamepadSampleMs: DEFAULT_SETTINGS.gamepadSampleMs,
    stickDeadzone: DEFAULT_SETTINGS.stickDeadzone,
    gamepadChangeThreshold: DEFAULT_SETTINGS.gamepadChangeThreshold,
  }

  private snapshot: InputSnapshot = IDLE_SNAPSHOT
  private lastSent: Stick | null = null
  private ticker: Ticker | null = null
  private detachKeyboard: (() => void) | null = null
  private started = false

  constructor(options: InputOptions) {
    this.control = options.control
    this.log = options.log
    this.now = options.now ?? (() => performance.now())
    this.pollGamepad = options.pollGamepad ?? readGamepad
    this.bindKeyboard = options.bindKeyboard ?? bindWindowKeyboard
  }

  get current(): InputSnapshot {
    return this.snapshot
  }

  get isStarted(): boolean {
    return this.started
  }

  start(): void {
    if (this.started) {
      return
    }
    this.started = true
    this.detachKeyboard = this.bindKeyboard({
      down: (code) => this.onKeyDown(code),
      up: (code) => this.onKeyUp(code),
    })
    this.restartTicker()
  }

  stop(): void {
    if (!this.started) {
      return
    }
    this.started = false
    this.ticker?.stop()
    this.ticker = null
    this.detachKeyboard?.()
    this.detachKeyboard = null
    this.keys.clear()
    this.lastSent = null
    this.publish(IDLE_SNAPSHOT)
  }

  configure(settings: Partial<InputSettings>): void {
    const previousSampleMs = this.settings.gamepadSampleMs
    this.settings = { ...this.settings, ...settings }
    if (this.settings.gamepadSampleMs !== previousSampleMs) {
      this.restartTicker()
    }
  }

  sample(): void {
    if (!this.started) {
      return
    }
    const gamepad = this.pollGamepad()
    const stick = this.resolveStick(gamepad)
    this.publish({
      x: stick.x,
      y: stick.y,
      source: this.keys.size > 0 ? 'keyboard' : gamepad ? 'gamepad' : 'none',
      gamepadConnected: gamepad !== null,
      gamepadName: gamepad?.name ?? null,
    })
    if (this.control.controlState !== 'established') {
      this.lastSent = null
      return
    }
    if (this.lastSent === null || isSignificantChange(stick, this.lastSent, this.settings.gamepadChangeThreshold)) {
      this.send(stick)
    }
  }

  private resolveStick(gamepad: GamepadReading | null): Stick {
    if (this.keys.size > 0) {
      return keyboardVector(this.keys, this.settings.keyboardThrust, this.settings.keyboardTurn)
    }
    if (!gamepad) {
      return ZERO
    }
    return applyDeadzone({ x: gamepad.x, y: gamepad.y }, this.settings.stickDeadzone)
  }

  private onKeyDown(code: string): void {
    if (!CONTROL_KEYS.includes(code) || !this.started) {
      return
    }
    this.keys.add(code)
    this.sample()
  }

  private onKeyUp(code: string): void {
    if (!CONTROL_KEYS.includes(code) || !this.started) {
      return
    }
    this.keys.delete(code)
    this.sample()
  }

  private send(stick: Stick): void {
    const [left, right] = mixThrusters(stick)
    this.lastSent = stick
    void this.control.sendCommand(thrusterCommand(left, right)).then((ok) => {
      if (!ok) {
        this.log.warn(`thruster command dropped (${left.toFixed(2)}, ${right.toFixed(2)})`)
      }
    })
  }

  private publish(snapshot: InputSnapshot): void {
    const previous = this.snapshot
    if (
      previous.x === snapshot.x &&
      previous.y === snapshot.y &&
      previous.source === snapshot.source &&
      previous.gamepadConnected === snapshot.gamepadConnected &&
      previous.gamepadName === snapshot.gamepadName
    ) {
      return
    }
    this.snapshot = snapshot
    this.events.emit('input', snapshot)
  }

  private restartTicker(): void {
    this.ticker?.stop()
    this.ticker = null
    if (!this.started) {
      return
    }
    this.ticker = new Ticker(this.settings.gamepadSampleMs, () => this.sample(), this.now)
    this.ticker.start()
  }
}
