import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SETTINGS,
  SETTINGS_FIELDS,
  parseSettings,
  serializeSettings,
  toDraft,
  validateDraft,
  type SettingsDraft,
} from './settings'

describe('settings schema', () => {
  it('has a form spec for every field and nothing else', () => {
    expect(SETTINGS_FIELDS.map((field) => field.key).sort()).toEqual(Object.keys(DEFAULT_SETTINGS).sort())
  })

  it('round-trips the defaults through a draft', () => {
    const { value, errors } = validateDraft(toDraft(DEFAULT_SETTINGS))
    expect(errors).toEqual({})
    expect(value).toEqual(DEFAULT_SETTINGS)
  })

  it('accepts numbers and booleans as they arrive from form inputs', () => {
    const draft: SettingsDraft = { ...toDraft(DEFAULT_SETTINGS), keyboardThrust: 0.5, layoutPreset: false }
    const { value, errors } = validateDraft(draft)
    expect(errors).toEqual({})
    expect(value.keyboardThrust).toBe(0.5)
    expect(value.layoutPreset).toBe(false)
  })

  it('reports out-of-range floats, bad integers and missing choices', () => {
    const draft: SettingsDraft = {
      ...toDraft(DEFAULT_SETTINGS),
      keyboardThrust: '1.5',
      stickDeadzone: '',
      gamepadSampleMs: '50',
      snapshotLimit: '2.5',
      theme: 'blue',
      logLevel: 'verbose',
    }
    const { errors } = validateDraft(draft)
    expect(Object.keys(errors).sort()).toEqual(['gamepadSampleMs', 'keyboardThrust', 'logLevel', 'snapshotLimit', 'stickDeadzone', 'theme'])
    expect(errors.keyboardThrust).toMatch(/0 到 1/)
    expect(errors.gamepadSampleMs).toMatch(/不小于 100/)
  })

  it('keeps valid fields even when others are invalid', () => {
    const draft: SettingsDraft = { ...toDraft(DEFAULT_SETTINGS), keyboardTurn: '0.4', theme: 'blue' }
    const { value, errors } = validateDraft(draft)
    expect(value.keyboardTurn).toBe(0.4)
    expect(errors).toEqual({ theme: '请选择亮色或暗色' })
  })

  it('falls back per field when stored settings are invalid', () => {
    const stored = { ...DEFAULT_SETTINGS, theme: 'blue', gamepadSampleMs: 'fast', snapshotLimit: 10 }
    expect(parseSettings(JSON.stringify(stored))).toEqual({ ...DEFAULT_SETTINGS, snapshotLimit: 10 })
  })

  it('returns the defaults when the stored text is not a settings object', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings('nope')).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings('[1,2]')).toEqual(DEFAULT_SETTINGS)
  })

  it('fills missing fields with defaults', () => {
    expect(parseSettings(JSON.stringify({ theme: 'dark' }))).toEqual({ ...DEFAULT_SETTINGS, theme: 'dark' })
  })

  it('serializes and parses back to the same value', () => {
    const custom = { ...DEFAULT_SETTINGS, theme: 'dark' as const, logLevel: 'debug' as const, snapshotLimit: 5 }
    expect(parseSettings(serializeSettings(custom))).toEqual(custom)
  })
})
