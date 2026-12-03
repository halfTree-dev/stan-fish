import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  parseSettings,
  serializeSettings,
  type Settings,
  type ThemeMode,
} from '../lib/settings'

export interface SettingsDeps {
  readonly storage?: Storage | null
}

function resolveStorage(storage: Storage | null | undefined): Storage | null {
  if (storage !== undefined) {
    return storage
  }
  return typeof localStorage === 'undefined' ? null : localStorage
}

export function defineSettingsStore(deps: SettingsDeps = {}) {
  return defineStore('settings', () => {
    const storage = resolveStorage(deps.storage)
    const value = ref<Settings>(parseSettings(storage?.getItem(SETTINGS_STORAGE_KEY) ?? null))
    const theme = computed<ThemeMode>(() => value.value.theme)
    const logLevel = computed(() => value.value.logLevel)

    function applyTheme(): void {
      if (typeof document === 'undefined') {
        return
      }
      document.documentElement.dataset.theme = value.value.theme
    }

    function save(next: Settings): void {
      value.value = next
      storage?.setItem(SETTINGS_STORAGE_KEY, serializeSettings(next))
      applyTheme()
    }

    function reset(): void {
      save(DEFAULT_SETTINGS)
    }

    applyTheme()

    return { value, theme, logLevel, save, reset, applyTheme }
  })
}
