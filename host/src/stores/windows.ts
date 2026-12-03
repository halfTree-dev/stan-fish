import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { PeripheralDevice } from '../lib/peripherals'

export type WindowKind = PeripheralDevice

export interface WindowRect {
  x: number
  y: number
  width: number
  height: number
}

export interface WindowItem extends WindowRect {
  readonly id: number
  readonly lowerId: string
  readonly kind: WindowKind
  z: number
}

export interface Viewport {
  readonly width: number
  readonly height: number
}

export const WINDOW_SIZES: Record<WindowKind, { readonly width: number; readonly height: number }> = {
  thruster: { width: 360, height: 300 },
  magnet: { width: 300, height: 180 },
  light: { width: 360, height: 180 },
  gnss: { width: 760, height: 520 },
  camera: { width: 640, height: 420 },
}

export const WINDOW_MIN_SIZES: Record<WindowKind, { readonly width: number; readonly height: number }> = {
  thruster: { width: 300, height: 240 },
  magnet: { width: 240, height: 140 },
  light: { width: 300, height: 140 },
  gnss: { width: 400, height: 300 },
  camera: { width: 320, height: 240 },
}

export const TOOLBAR_HEIGHT = 56
export const WORKSPACE_MARGIN = 16
export const COLUMN_GAP = 8
export const CASCADE_STEP = 24
export const SNAP_THRESHOLD = 10

export interface PresetPlacement {
  readonly kind: WindowKind
  readonly rect: WindowRect
}

function fitHeights(heights: readonly number[], minimums: readonly number[], available: number): number[] {
  const total = heights.reduce((sum, height) => sum + height, 0)
  if (total <= available) {
    return [...heights]
  }
  const shrinkable = heights.map((height, index) => height - minimums[index])
  const totalShrinkable = shrinkable.reduce((sum, value) => sum + value, 0)
  if (totalShrinkable <= 0) {
    return [...heights]
  }
  const ratio = Math.min(1, (total - available) / totalShrinkable)
  return heights.map((height, index) => Math.max(minimums[index], height - Math.round(shrinkable[index] * ratio)))
}

export function presetLayout(viewport: Viewport): PresetPlacement[] {
  const availableHeight = Math.max(480, viewport.height - WORKSPACE_MARGIN * 2)
  const rightWidth = WINDOW_SIZES.thruster.width
  const rightX = Math.max(WORKSPACE_MARGIN, viewport.width - WORKSPACE_MARGIN - rightWidth)
  const leftWidth = Math.max(WINDOW_MIN_SIZES.gnss.width, rightX - COLUMN_GAP - WORKSPACE_MARGIN)
  const rightHeights = fitHeights(
    [WINDOW_SIZES.thruster.height, WINDOW_SIZES.magnet.height, WINDOW_SIZES.light.height],
    [WINDOW_MIN_SIZES.thruster.height, WINDOW_MIN_SIZES.magnet.height, WINDOW_MIN_SIZES.light.height],
    availableHeight - COLUMN_GAP * 2,
  )
  const leftHeight = Math.max(
    WINDOW_MIN_SIZES.gnss.height + WINDOW_MIN_SIZES.camera.height + COLUMN_GAP,
    availableHeight,
  )
  const mapHeight = Math.round(leftHeight * 0.55)
  const cameraHeight = leftHeight - mapHeight - COLUMN_GAP
  return [
    { kind: 'gnss', rect: { x: WORKSPACE_MARGIN, y: WORKSPACE_MARGIN, width: leftWidth, height: mapHeight } },
    {
      kind: 'camera',
      rect: { x: WORKSPACE_MARGIN, y: WORKSPACE_MARGIN + mapHeight + COLUMN_GAP, width: leftWidth, height: cameraHeight },
    },
    { kind: 'thruster', rect: { x: rightX, y: WORKSPACE_MARGIN, width: rightWidth, height: rightHeights[0] } },
    {
      kind: 'magnet',
      rect: { x: rightX, y: WORKSPACE_MARGIN + rightHeights[0] + COLUMN_GAP, width: rightWidth, height: rightHeights[1] },
    },
    {
      kind: 'light',
      rect: {
        x: rightX,
        y: WORKSPACE_MARGIN + rightHeights[0] + rightHeights[1] + COLUMN_GAP * 2,
        width: rightWidth,
        height: rightHeights[2],
      },
    },
  ]
}

export const useWindowsStore = defineStore('windows', () => {
  const items = ref<WindowItem[]>([])
  const topZ = ref(10)
  const cascadeCount = ref(0)
  const count = computed(() => items.value.length)
  const isEmpty = computed(() => items.value.length === 0)

  function find(lowerId: string, kind: WindowKind): WindowItem | null {
    return items.value.find((item) => item.lowerId === lowerId && item.kind === kind) ?? null
  }

  function isOpen(lowerId: string, kind: WindowKind): boolean {
    return find(lowerId, kind) !== null
  }

  function forDevice(lowerId: string): WindowItem[] {
    return items.value.filter((item) => item.lowerId === lowerId)
  }

  function open(lowerId: string, kind: WindowKind): WindowItem {
    const existing = find(lowerId, kind)
    if (existing) {
      focus(existing.id)
      return existing
    }
    const size = WINDOW_SIZES[kind]
    const offset = (cascadeCount.value % 8) * CASCADE_STEP
    cascadeCount.value += 1
    topZ.value += 1
    const item: WindowItem = {
      id: topZ.value,
      lowerId,
      kind,
      x: WORKSPACE_MARGIN + offset,
      y: WORKSPACE_MARGIN + offset,
      width: size.width,
      height: size.height,
      z: topZ.value,
    }
    items.value = [...items.value, item]
    return item
  }

  function close(id: number): void {
    items.value = items.value.filter((item) => item.id !== id)
  }

  function toggle(lowerId: string, kind: WindowKind): void {
    const existing = find(lowerId, kind)
    if (existing) {
      close(existing.id)
      return
    }
    open(lowerId, kind)
  }

  function closeDevice(lowerId: string): void {
    items.value = items.value.filter((item) => item.lowerId !== lowerId)
  }

  function clear(): void {
    items.value = []
  }

  function focus(id: number): void {
    const item = items.value.find((entry) => entry.id === id)
    if (!item || item.z === topZ.value) {
      return
    }
    topZ.value += 1
    item.z = topZ.value
  }

  function move(id: number, x: number, y: number): void {
    const item = items.value.find((entry) => entry.id === id)
    if (item) {
      item.x = Math.round(x)
      item.y = Math.round(y)
    }
  }

  function resize(id: number, rect: WindowRect): void {
    const item = items.value.find((entry) => entry.id === id)
    const min = item ? WINDOW_MIN_SIZES[item.kind] : null
    if (!item || !min) {
      return
    }
    item.x = Math.round(rect.x)
    item.y = Math.round(rect.y)
    item.width = Math.max(min.width, Math.round(rect.width))
    item.height = Math.max(min.height, Math.round(rect.height))
  }

  function applyPreset(lowerId: string, viewport: Viewport): WindowItem[] {
    items.value = []
    const created = presetLayout(viewport).map((placement) => {
      topZ.value += 1
      return {
        id: topZ.value,
        lowerId,
        kind: placement.kind,
        x: placement.rect.x,
        y: placement.rect.y,
        width: placement.rect.width,
        height: placement.rect.height,
        z: topZ.value,
      }
    })
    items.value = created
    return created
  }

  return {
    items,
    topZ,
    count,
    isEmpty,
    find,
    isOpen,
    forDevice,
    open,
    close,
    toggle,
    closeDevice,
    clear,
    focus,
    move,
    resize,
    applyPreset,
  }
})
