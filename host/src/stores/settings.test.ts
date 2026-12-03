import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { DEFAULT_SETTINGS, SETTINGS_STORAGE_KEY, parseSettings } from '../lib/settings'
import { defineSettingsStore } from './settings'

class MemoryStorage implements Storage {
  private readonly map = new Map<string, string>()

  get length(): number {
    return this.map.size
  }

  key(index: number): string | null {
    return [...this.map.keys()][index] ?? null
  }

  getItem(key: string): string | null {
    return this.map.get(key) ?? null
  }

  setItem(key: string, value: string): void {
    this.map.set(key, String(value))
  }

  removeItem(key: string): void {
    this.map.delete(key)
  }

  clear(): void {
    this.map.clear()
  }
}

describe('settings store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  function setup(storage: Storage | null = new MemoryStorage()) {
    const useSettings = defineSettingsStore({ storage })
    return { storage, settings: useSettings() }
  }

  it('starts from the defaults when nothing is stored', () => {
    const storage = new MemoryStorage()
    const { settings } = setup(storage)
    expect(settings.value).toEqual(DEFAULT_SETTINGS)
    expect(storage.getItem(SETTINGS_STORAGE_KEY)).toBeNull()
  })

  it('loads stored settings', () => {
    const storage = new MemoryStorage()
    storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ theme: 'dark', logLevel: 'debug' }))
    const { settings } = setup(storage)
    expect(settings.theme).toBe('dark')
    expect(settings.logLevel).toBe('debug')
  })

  it('persists saved settings', () => {
    const storage = new MemoryStorage()
    const { settings } = setup(storage)
    settings.save({ ...DEFAULT_SETTINGS, snapshotLimit: 5, theme: 'dark' })
    expect(parseSettings(storage.getItem(SETTINGS_STORAGE_KEY))).toEqual({ ...DEFAULT_SETTINGS, snapshotLimit: 5, theme: 'dark' })
    expect(settings.value.snapshotLimit).toBe(5)
  })

  it('works without a storage', () => {
    const { settings } = setup(null)
    expect(() => settings.reset()).not.toThrow()
    expect(settings.value).toEqual(DEFAULT_SETTINGS)
  })
})
