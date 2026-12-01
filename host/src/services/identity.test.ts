import { describe, expect, it } from 'vitest'
import { IDENTITY_STORAGE_KEY, Identity } from './identity'
import { isValidUuid } from '../lib/uuid'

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

class ReadOnlyStorage extends MemoryStorage {
  override setItem(): void {
    throw new DOMException('storage is full', 'QuotaExceededError')
  }
}

describe('Identity', () => {
  it('generates a uuid and persists it on first start', () => {
    const storage = new MemoryStorage()
    const identity = new Identity(storage)
    expect(isValidUuid(identity.id)).toBe(true)
    expect(storage.getItem(IDENTITY_STORAGE_KEY)).toBe(identity.id)
  })

  it('reuses the stored uuid across restarts', () => {
    const storage = new MemoryStorage()
    const first = new Identity(storage)
    const second = new Identity(storage)
    expect(second.id).toBe(first.id)
  })

  it('regenerates the uuid when the stored value is malformed', () => {
    const storage = new MemoryStorage()
    storage.setItem(IDENTITY_STORAGE_KEY, 'not-a-uuid')
    const identity = new Identity(storage)
    expect(isValidUuid(identity.id)).toBe(true)
    expect(storage.getItem(IDENTITY_STORAGE_KEY)).toBe(identity.id)
  })

  it('still provides a uuid when the storage rejects writes', () => {
    const storage = new ReadOnlyStorage()
    const identity = new Identity(storage)
    expect(isValidUuid(identity.id)).toBe(true)
    expect(storage.getItem(IDENTITY_STORAGE_KEY)).toBeNull()
  })

  it('gives different workstations different ids', () => {
    expect(new Identity(new MemoryStorage()).id).not.toBe(new Identity(new MemoryStorage()).id)
  })
})
