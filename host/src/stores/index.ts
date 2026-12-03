import { readConnectionDefaults } from '../services/config'
import { control, identity, mqtt } from '../services/runtime'
import { defineConnectionStore } from './connection'
import { defineDevicesStore } from './devices'
import { useLogsStore } from './logs'
import { defineSettingsStore } from './settings'
import { useSnapshotsStore } from './snapshots'
import { useWindowsStore } from './windows'

export const HOST_CLIENT_ID_PREFIX = 'stan-fish-host-'

export const useConnectionStore = defineConnectionStore({
  mqtt,
  clientId: `${HOST_CLIENT_ID_PREFIX}${identity.id}`,
  defaults: readConnectionDefaults(import.meta.env),
})

export const useDevicesStore = defineDevicesStore({ control })

export const useSettingsStore = defineSettingsStore()

export { useLogsStore, useSnapshotsStore, useWindowsStore }
