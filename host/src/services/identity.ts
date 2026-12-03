// identity.ts
// 使用 localStorage 在本地储存自己的 UUID

import { createUuid, isValidUuid } from '../lib/uuid'

export const IDENTITY_STORAGE_KEY = 'stan-fish.host.uuid'

export class Identity {
  readonly id: string

  constructor(storage: Storage) {
    const stored = storage.getItem(IDENTITY_STORAGE_KEY)
    if (isValidUuid(stored)) {
      this.id = stored
      return
    }
    this.id = createUuid()
    try {
      storage.setItem(IDENTITY_STORAGE_KEY, this.id)
    } catch {}
  }
}
