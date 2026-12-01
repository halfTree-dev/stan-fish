import { describe, expect, it, vi } from 'vitest'
import { createUuid, isValidUuid, uuidFromBytes } from './uuid'

describe('uuidFromBytes', () => {
  it('sets the version 4 and variant bits', () => {
    expect(uuidFromBytes(new Uint8Array(16).fill(0xff))).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff')
  })

  it('keeps every other bit', () => {
    const bytes = new Uint8Array(16)
    bytes[0] = 0x12
    bytes[15] = 0x34
    expect(uuidFromBytes(bytes)).toBe('12000000-0000-4000-8000-000000000034')
  })

  it('does not mutate the input', () => {
    const bytes = new Uint8Array(16).fill(0xff)
    uuidFromBytes(bytes)
    expect([...bytes]).toEqual(new Array(16).fill(0xff))
  })
})

describe('createUuid', () => {
  it('returns a valid uuid', () => {
    const id = createUuid()
    expect(isValidUuid(id)).toBe(true)
  })

  it('returns distinct values', () => {
    const ids = new Set(Array.from({ length: 50 }, () => createUuid()))
    expect(ids.size).toBe(50)
  })

  it('falls back to getRandomValues when randomUUID is unavailable', () => {
    let calls = 0
    vi.stubGlobal('crypto', {
      getRandomValues: (bytes: Uint8Array) => {
        calls += 1
        bytes.fill(0xab)
        return bytes
      },
    })
    try {
      const id = createUuid()
      expect(isValidUuid(id)).toBe(true)
      expect(id).toBe('abababab-abab-4bab-abab-abababababab')
      expect(calls).toBe(1)
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('isValidUuid', () => {
  it('accepts lowercase and uppercase uuids', () => {
    expect(isValidUuid('3f2504e0-4f89-41d3-9a0c-0305e82c3301')).toBe(true)
    expect(isValidUuid('3F2504E0-4F89-41D3-9A0C-0305E82C3301')).toBe(true)
  })

  it('rejects malformed values', () => {
    expect(isValidUuid('')).toBe(false)
    expect(isValidUuid('3f2504e0-4f89-41d3-9a0c-0305e82c330')).toBe(false)
    expect(isValidUuid('3f2504e0-4f89-41d3-9a0c-0305e82c330g')).toBe(false)
    expect(isValidUuid('3f2504e04f8941d39a0c0305e82c3301')).toBe(false)
    expect(isValidUuid(null)).toBe(false)
    expect(isValidUuid(42)).toBe(false)
  })
})
