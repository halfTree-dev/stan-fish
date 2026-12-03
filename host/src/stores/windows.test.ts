import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useWindowsStore, presetLayout, WINDOW_MIN_SIZES } from './windows'

describe('windows store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('opens a window once and focuses it on repeated open', () => {
    const windows = useWindowsStore()
    const first = windows.open('a', 'thruster')
    expect(windows.isOpen('a', 'thruster')).toBe(true)
    windows.open('a', 'magnet')
    windows.focus(first.id)
    const reopened = windows.open('a', 'thruster')
    expect(reopened.id).toBe(first.id)
    expect(windows.count).toBe(2)
    expect(reopened.z).toBeGreaterThan(windows.find('a', 'magnet')?.z ?? 0)
  })

  it('cascades new windows and toggles them', () => {
    const windows = useWindowsStore()
    const first = windows.open('a', 'light')
    const second = windows.open('b', 'light')
    expect(second.x).toBeGreaterThan(first.x)
    windows.toggle('a', 'light')
    expect(windows.isOpen('a', 'light')).toBe(false)
    windows.toggle('a', 'light')
    expect(windows.isOpen('a', 'light')).toBe(true)
  })

  it('closes windows by id and by device', () => {
    const windows = useWindowsStore()
    windows.open('a', 'thruster')
    windows.open('a', 'gnss')
    windows.open('b', 'camera')
    windows.closeDevice('a')
    expect(windows.forDevice('a')).toEqual([])
    expect(windows.count).toBe(1)
    windows.close(windows.forDevice('b')[0].id)
    expect(windows.isEmpty).toBe(true)
  })

  it('raises a window above the others on focus without touching the top one', () => {
    const windows = useWindowsStore()
    const first = windows.open('a', 'thruster')
    const second = windows.open('a', 'magnet')
    expect(second.z).toBeGreaterThan(first.z)
    const top = second.z
    windows.focus(second.id)
    expect(second.z).toBe(top)
    windows.focus(first.id)
    expect(first.z).toBeGreaterThan(second.z)
  })

  it('resizes windows but never below the minimum size of their kind', () => {
    const windows = useWindowsStore()
    const item = windows.open('a', 'gnss')
    windows.resize(item.id, { x: -3.6, y: 10.2, width: 10, height: 5 })
    expect(item.x).toBe(-4)
    expect(item.y).toBe(10)
    expect(item.width).toBe(WINDOW_MIN_SIZES.gnss.width)
    expect(item.height).toBe(WINDOW_MIN_SIZES.gnss.height)
    windows.move(item.id, 100.4, 200.6)
    expect(item.x).toBe(100)
    expect(item.y).toBe(201)
  })

  it('applies the preset layout for one device and clears the others', () => {
    const windows = useWindowsStore()
    windows.open('a', 'thruster')
    const created = windows.applyPreset('b', { width: 1920, height: 1040 })
    expect(created.map((item) => item.kind)).toEqual(['gnss', 'camera', 'thruster', 'magnet', 'light'])
    expect(windows.count).toBe(5)
    expect(windows.forDevice('a')).toEqual([])
    const zValues = windows.items.map((item) => item.z)
    expect(new Set(zValues).size).toBe(5)
  })
})

describe('presetLayout', () => {
  it('stacks the three control windows on the right and map over camera on the left', () => {
    const layout = presetLayout({ width: 1920, height: 1040 })
    const byKind = Object.fromEntries(layout.map((item) => [item.kind, item.rect]))
    expect(byKind.thruster.x).toBe(byKind.magnet.x)
    expect(byKind.magnet.x).toBe(byKind.light.x)
    expect(byKind.magnet.y).toBeGreaterThan(byKind.thruster.y)
    expect(byKind.light.y).toBeGreaterThan(byKind.magnet.y)
    expect(byKind.thruster.x + byKind.thruster.width).toBe(1920 - 16)
    expect(byKind.gnss.x).toBe(16)
    expect(byKind.gnss.width).toBeGreaterThan(byKind.thruster.width)
    expect(byKind.camera.y).toBeGreaterThan(byKind.gnss.y)
    expect(byKind.camera.width).toBe(byKind.gnss.width)
    expect(byKind.gnss.y + byKind.gnss.height).toBeLessThan(byKind.camera.y)
  })

  it('never places windows outside the viewport and keeps minimum sizes', () => {
    const layout = presetLayout({ width: 1024, height: 600 })
    for (const item of layout) {
      expect(item.rect.x).toBeGreaterThanOrEqual(16)
      expect(item.rect.y).toBeGreaterThanOrEqual(16)
      expect(item.rect.width).toBeGreaterThanOrEqual(WINDOW_MIN_SIZES[item.kind].width)
      expect(item.rect.height).toBeGreaterThanOrEqual(WINDOW_MIN_SIZES[item.kind].height)
      expect(item.rect.x + item.rect.width).toBeLessThanOrEqual(1024 - 16)
    }
    const light = layout.find((item) => item.kind === 'light')
    expect(light).toBeDefined()
    expect((light?.rect.y ?? 0) + (light?.rect.height ?? 0)).toBeLessThanOrEqual(600)
  })
})
