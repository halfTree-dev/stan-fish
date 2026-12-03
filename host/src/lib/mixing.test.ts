import { describe, expect, it } from 'vitest'
import {
  ZERO,
  applyDeadzone,
  isSignificantChange,
  keyboardVector,
  mixThrusters,
  percent,
  switchState,
  thrusterCommand,
  thrusterValues,
  type Stick,
} from './mixing'
import type { Feedback } from '../protocol/messages'

function feedback(entries: unknown[]): Feedback {
  return { device: 'thruster', related: 'pwm_duty', parameters: entries }
}

describe('applyDeadzone', () => {
  it('treats small offsets as zero and keeps larger ones', () => {
    expect(applyDeadzone({ x: 0.05, y: 0.05 }, 0.1)).toEqual(ZERO)
    expect(applyDeadzone({ x: 0.3, y: -0.2 }, 0.1)).toEqual({ x: 0.3, y: -0.2 })
  })
})

describe('keyboardVector', () => {
  const keys = (...codes: string[]) => new Set(codes)

  it('maps W A S D to common and differential inputs', () => {
    expect(keyboardVector(keys('KeyW'), 0.3, 0.15)).toEqual({ x: 0, y: 0.3 })
    expect(keyboardVector(keys('KeyS'), 0.3, 0.15)).toEqual({ x: 0, y: -0.3 })
    expect(keyboardVector(keys('KeyA'), 0.3, 0.15)).toEqual({ x: -0.15, y: 0 })
    expect(keyboardVector(keys('KeyD'), 0.3, 0.15)).toEqual({ x: 0.15, y: 0 })
  })

  it('combines keys and cancels opposites', () => {
    expect(keyboardVector(keys('KeyW', 'KeyD'), 0.3, 0.15)).toEqual({ x: 0.15, y: 0.3 })
    expect(keyboardVector(keys('KeyW', 'KeyS'), 0.3, 0.15)).toEqual(ZERO)
    expect(keyboardVector(keys(), 0.3, 0.15)).toEqual(ZERO)
  })
})

describe('mixThrusters', () => {
  it('sends common mode to both thrusters and differential mode in opposite directions', () => {
    expect(mixThrusters({ x: 0, y: 1 })).toEqual([1, 1])
    expect(mixThrusters({ x: 0, y: -0.5 })).toEqual([-0.5, -0.5])
    expect(mixThrusters({ x: 1, y: 0 })).toEqual([1, -1])
    expect(mixThrusters({ x: -1, y: 0 })).toEqual([-1, 1])
  })

  it('clamps the result so the lower machine never rejects the command', () => {
    expect(mixThrusters({ x: 1, y: 1 })).toEqual([1, 0])
    const diagonal: Stick = { x: Math.SQRT1_2, y: Math.SQRT1_2 }
    const [left, right] = mixThrusters(diagonal)
    expect(left).toBe(1)
    expect(Math.abs(right)).toBeLessThan(1e-12)
  })

  it('keeps raw floating point results without rounding', () => {
    expect(mixThrusters({ x: 0.1, y: 0.2 })).toEqual([0.30000000000000004, 0.1])
  })
})

describe('isSignificantChange', () => {
  const sent: Stick = { x: 0.3, y: 0 }

  it('uses the magnitude of the difference against the threshold', () => {
    expect(isSignificantChange({ x: 0.34, y: 0 }, sent, 0.05)).toBe(false)
    expect(isSignificantChange({ x: 0.36, y: 0 }, sent, 0.05)).toBe(true)
    expect(isSignificantChange({ x: 0.3, y: 0.05 }, sent, 0.05)).toBe(false)
    expect(isSignificantChange({ x: 0.3, y: 0.06 }, sent, 0.05)).toBe(true)
    expect(isSignificantChange(ZERO, ZERO, 0.05)).toBe(false)
  })
})

describe('thrusterCommand', () => {
  it('addresses thruster 1 as left and thruster 2 as right', () => {
    expect(thrusterCommand(0.5, -0.25)).toEqual({
      device: 'thruster',
      operation: 'pwm_duty',
      parameters: [
        { id: 1, value: 0.5 },
        { id: 2, value: -0.25 },
      ],
    })
  })
})

describe('thrusterValues', () => {
  it('reads the two thruster values from feedback', () => {
    expect(thrusterValues(feedback([{ id: 1, value: 0.3 }, { id: 2, value: -0.2 }]))).toEqual({ left: 0.3, right: -0.2 })
  })

  it('reports missing values as null', () => {
    expect(thrusterValues(null)).toEqual({ left: null, right: null })
    expect(thrusterValues(feedback([{ id: 1, value: 0.3 }]))).toEqual({ left: 0.3, right: null })
    expect(thrusterValues(feedback([{ id: 2, value: 'x' }, 'junk', null]))).toEqual({ left: null, right: null })
    expect(thrusterValues({ device: 'magnet', related: 'switch', parameters: [{ id: 1, value: 1 }] })).toEqual({ left: null, right: null })
  })
})

describe('percent', () => {
  it('formats signed percentages', () => {
    expect(percent(0.3)).toBe('+30%')
    expect(percent(-0.123)).toBe('-12%')
    expect(percent(0)).toBe('0%')
    expect(percent(1)).toBe('+100%')
    expect(percent(null)).toBe('—')
  })
})

describe('switchState', () => {
  it('reads the enable flag of a magnet feedback', () => {
    expect(switchState({ device: 'magnet', related: 'switch', parameters: [{ enable: true }] })).toBe(true)
    expect(switchState({ device: 'magnet', related: 'switch', parameters: [{ enable: false }] })).toBe(false)
  })

  it('reads a specific light by id', () => {
    const lights: Feedback = { device: 'light', related: 'switch', parameters: [{ id: 1, enable: true }, { id: 2, enable: false }] }
    expect(switchState(lights, 1)).toBe(true)
    expect(switchState(lights, 2)).toBe(false)
    expect(switchState(lights, 3)).toBeNull()
  })

  it('returns null when the state is unknown', () => {
    expect(switchState(null)).toBeNull()
    expect(switchState({ device: 'magnet', related: 'error', parameters: [{ operation: 'switch', message: 'boom' }] })).toBeNull()
  })
})
