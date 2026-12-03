import type { Command, Feedback } from '../protocol/messages'

export interface Stick {
  readonly x: number
  readonly y: number
}

export const ZERO: Stick = { x: 0, y: 0 }

export const LEFT_THRUSTER_ID = 1
export const RIGHT_THRUSTER_ID = 2

export const FORWARD_KEY = 'KeyW'
export const BACK_KEY = 'KeyS'
export const LEFT_KEY = 'KeyA'
export const RIGHT_KEY = 'KeyD'
export const CONTROL_KEYS: readonly string[] = [FORWARD_KEY, BACK_KEY, LEFT_KEY, RIGHT_KEY]

export function magnitude(stick: Stick): number {
  return Math.hypot(stick.x, stick.y)
}

export function applyDeadzone(stick: Stick, deadzone: number): Stick {
  return magnitude(stick) < deadzone ? ZERO : stick
}

export function keyboardVector(keys: ReadonlySet<string>, thrust: number, turn: number): Stick {
  const y = (keys.has(FORWARD_KEY) ? thrust : 0) - (keys.has(BACK_KEY) ? thrust : 0)
  const x = (keys.has(RIGHT_KEY) ? turn : 0) - (keys.has(LEFT_KEY) ? turn : 0)
  return { x, y }
}

export function clampUnit(value: number): number {
  return Math.min(1, Math.max(-1, value))
}

export function mixThrusters(stick: Stick): [number, number] {
  return [clampUnit(stick.y + stick.x), clampUnit(stick.y - stick.x)]
}

export function isSignificantChange(current: Stick, sent: Stick, threshold: number): boolean {
  return Math.hypot(current.x - sent.x, current.y - sent.y) > threshold
}

export function sameStick(a: Stick, b: Stick): boolean {
  return a.x === b.x && a.y === b.y
}

export function thrusterCommand(left: number, right: number): Command {
  return {
    device: 'thruster',
    operation: 'pwm_duty',
    parameters: [
      { id: LEFT_THRUSTER_ID, value: left },
      { id: RIGHT_THRUSTER_ID, value: right },
    ],
  }
}

export interface ThrusterValues {
  left: number | null
  right: number | null
}

export function thrusterValues(feedback: Feedback | null): ThrusterValues {
  const values: ThrusterValues = { left: null, right: null }
  if (!feedback || feedback.device !== 'thruster') {
    return values
  }
  for (const entry of feedback.parameters) {
    if (typeof entry !== 'object' || entry === null) {
      continue
    }
    const { id, value } = entry as { id?: unknown; value?: unknown }
    if (typeof value !== 'number') {
      continue
    }
    if (id === LEFT_THRUSTER_ID) {
      values.left = value
    } else if (id === RIGHT_THRUSTER_ID) {
      values.right = value
    }
  }
  return values
}

export function percent(value: number | null): string {
  if (value === null) {
    return '—'
  }
  const rounded = Math.round(value * 100)
  if (rounded === 0) {
    return '0%'
  }
  return `${rounded > 0 ? '+' : ''}${rounded}%`
}

export function switchState(feedback: Feedback | null, id?: number): boolean | null {
  if (!feedback) {
    return null
  }
  for (const entry of feedback.parameters) {
    if (typeof entry !== 'object' || entry === null) {
      continue
    }
    const candidate = entry as { id?: unknown; enable?: unknown }
    if (id !== undefined && candidate.id !== id) {
      continue
    }
    return typeof candidate.enable === 'boolean' ? candidate.enable : null
  }
  return null
}
