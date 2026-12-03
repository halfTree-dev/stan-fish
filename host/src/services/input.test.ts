import { describe, expect, it, vi } from 'vitest'
import { Logger } from './logger'
import { IDLE_SNAPSHOT, InputService, type GamepadReading, type InputSnapshot, type KeyboardHandlers } from './input'
import type { ControlState } from './control'
import type { Command } from '../protocol/messages'

function setup(options: { state?: ControlState } = {}) {
  let reading: GamepadReading | null = null
  const handlers: KeyboardHandlers[] = []
  let detached = 0
  const control = {
    controlState: (options.state ?? 'established') as ControlState,
    sendCommand: vi.fn(async (_command: Command) => true),
  }
  const logger = new Logger()
  const service = new InputService({
    control,
    log: logger.scope('input'),
    now: () => 1000,
    pollGamepad: () => reading,
    bindKeyboard: (next) => {
      handlers.push(next)
      return () => {
        detached += 1
      }
    },
  })
  const inputs: InputSnapshot[] = []
  service.events.on('input', (snapshot) => {
    inputs.push(snapshot)
  })
  return {
    service,
    control,
    logger,
    inputs,
    key(code: string, down: boolean) {
      const current = handlers.at(-1)
      if (!current) {
        throw new Error('keyboard not bound')
      }
      if (down) {
        current.down(code)
      } else {
        current.up(code)
      }
    },
    setGamepad(reading2: GamepadReading | null) {
      reading = reading2
    },
    sent(): Command[] {
      return control.sendCommand.mock.calls.map(([command]) => command)
    },
    get detached() {
      return detached
    },
  }
}

const pad = (x: number, y: number): GamepadReading => ({ x, y, name: 'Test Pad' })

describe('InputService', () => {
  it('does nothing before it is started', () => {
    const context = setup()
    context.service.sample()
    expect(context.sent()).toEqual([])
    expect(context.inputs).toEqual([])
    expect(() => context.key('KeyW', true)).toThrow(/not bound/)
  })

  it('sends a thruster command the moment a control key is pressed', () => {
    const context = setup()
    context.service.start()
    context.key('KeyW', true)
    expect(context.sent()).toEqual([
      {
        device: 'thruster',
        operation: 'pwm_duty',
        parameters: [
          { id: 1, value: 0.3 },
          { id: 2, value: 0.3 },
        ],
      },
    ])
    expect(context.inputs.at(-1)).toMatchObject({ x: 0, y: 0.3, source: 'keyboard' })
  })

  it('ignores keys that are not W A S D', () => {
    const context = setup()
    context.service.start()
    context.key('KeyQ', true)
    context.key('ShiftLeft', true)
    expect(context.sent()).toEqual([])
    expect(context.service.current.source).toBe('none')
  })

  it('mixes combined keys and clamps the result', () => {
    const context = setup()
    context.service.configure({ keyboardThrust: 1, keyboardTurn: 1 })
    context.service.start()
    context.key('KeyW', true)
    context.key('KeyD', true)
    expect(context.sent().at(-1)?.parameters).toEqual([
      { id: 1, value: 1 },
      { id: 2, value: 0 },
    ])
    context.key('KeyA', true)
    expect(context.sent().at(-1)?.parameters).toEqual([
      { id: 1, value: 1 },
      { id: 2, value: 1 },
    ])
  })

  it('overrides the gamepad while keys are held and returns to it on release', () => {
    const context = setup()
    context.setGamepad(pad(0.5, 0))
    context.service.start()
    context.key('KeyW', true)
    expect(context.sent().at(-1)?.parameters).toEqual([
      { id: 1, value: 0.3 },
      { id: 2, value: 0.3 },
    ])
    context.key('KeyW', false)
    expect(context.sent().at(-1)?.parameters).toEqual([
      { id: 1, value: 0.5 },
      { id: 2, value: -0.5 },
    ])
    expect(context.service.current).toMatchObject({ x: 0.5, y: 0, source: 'gamepad', gamepadConnected: true })
  })

  it('polls the gamepad and only sends on significant changes', () => {
    const context = setup()
    context.service.start()
    context.setGamepad(pad(0, 0.2))
    context.service.sample()
    expect(context.sent()).toHaveLength(1)
    context.setGamepad(pad(0, 0.24))
    context.service.sample()
    expect(context.sent()).toHaveLength(1)
    context.setGamepad(pad(0, 0.26))
    context.service.sample()
    expect(context.sent()).toHaveLength(2)
    expect(context.sent().at(-1)?.parameters).toEqual([
      { id: 1, value: 0.26 },
      { id: 2, value: 0.26 },
    ])
  })

  it('applies the neutral deadzone to the stick', () => {
    const context = setup()
    context.service.start()
    context.setGamepad(pad(0.05, 0.05))
    context.service.sample()
    expect(context.service.current).toMatchObject({ x: 0, y: 0, source: 'gamepad' })
    context.setGamepad(pad(0.1, 0))
    context.service.sample()
    expect(context.service.current.x).toBe(0.1)
  })

  it('does not send while control is not established and resends once it is', () => {
    const context = setup({ state: 'idle' })
    context.setGamepad(pad(0, 0.8))
    context.service.start()
    context.service.sample()
    expect(context.sent()).toEqual([])
    context.control.controlState = 'established'
    context.service.sample()
    expect(context.sent()).toHaveLength(1)
    expect(context.sent()[0].parameters).toEqual([
      { id: 1, value: 0.8 },
      { id: 2, value: 0.8 },
    ])
  })

  it('reconfigures strengths, deadzone and threshold live', () => {
    const context = setup()
    context.service.start()
    context.service.configure({ keyboardThrust: 0.6, stickDeadzone: 0.3, gamepadChangeThreshold: 0.5 })
    context.key('KeyS', true)
    expect(context.sent().at(-1)?.parameters).toEqual([
      { id: 1, value: -0.6 },
      { id: 2, value: -0.6 },
    ])
    context.key('KeyS', false)
    context.setGamepad(pad(0, 0.2))
    context.service.sample()
    expect(context.service.current).toMatchObject({ x: 0, y: 0 })
  })

  it('emits an input event only when the snapshot changes', () => {
    const context = setup()
    context.service.start()
    context.service.sample()
    context.service.sample()
    expect(context.inputs).toEqual([])
    context.setGamepad(pad(0, 0.5))
    context.service.sample()
    context.service.sample()
    expect(context.inputs).toHaveLength(1)
    context.key('KeyW', true)
    expect(context.inputs).toHaveLength(2)
  })

  it('stops cleanly and can be restarted', () => {
    const context = setup()
    context.service.start()
    context.key('KeyW', true)
    context.service.stop()
    expect(context.detached).toBe(1)
    expect(context.service.isStarted).toBe(false)
    expect(context.service.current).toEqual(IDLE_SNAPSHOT)
    const sentBefore = context.sent().length
    context.key('KeyW', false)
    context.service.sample()
    expect(context.sent()).toHaveLength(sentBefore)
    context.service.start()
    context.key('KeyW', true)
    expect(context.sent()).toHaveLength(sentBefore + 1)
  })

  it('logs a dropped command', async () => {
    const context = setup()
    context.control.sendCommand.mockResolvedValue(false)
    context.service.start()
    context.key('KeyW', true)
    await vi.waitFor(() => {
      expect(context.logger.since('warn').some((entry) => entry.message.includes('thruster command dropped'))).toBe(true)
    })
  })
})
