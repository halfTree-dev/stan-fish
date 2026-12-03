<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  SNAP_THRESHOLD,
  TOOLBAR_HEIGHT,
  WINDOW_MIN_SIZES,
  useWindowsStore,
  type WindowItem,
} from '../../stores/windows'
import {
  RESIZE_EDGES,
  applyResize,
  clampMove,
  clampResize,
  collectTargets,
  snapMove,
  snapResize,
  type Rect,
  type ResizeEdge,
  type Size,
} from '../../lib/windowGeometry'
import InlineButton from '../ui/InlineButton.vue'

const props = withDefaults(
  defineProps<{
    item: WindowItem
    title: string
    help: readonly string[]
    readonly?: boolean
    flush?: boolean
  }>(),
  { readonly: false, flush: false },
)

interface GestureStart {
  readonly pointerId: number
  readonly px: number
  readonly py: number
  readonly rect: Rect
  readonly edge: ResizeEdge | null
}

const windows = useWindowsStore()
const helpOpen = ref(false)

const isTop = computed(() => windows.topZ === props.item.z)

const boxStyle = computed(() => ({
  left: `${props.item.x}px`,
  top: `${props.item.y}px`,
  width: `${props.item.width}px`,
  height: `${props.item.height}px`,
  zIndex: String(props.item.z),
}))

function viewport(): Size {
  return { width: window.innerWidth, height: window.innerHeight - TOOLBAR_HEIGHT }
}

function others(): Rect[] {
  return windows.items.filter((other) => other.id !== props.item.id)
}

function currentRect(): Rect {
  return { x: props.item.x, y: props.item.y, width: props.item.width, height: props.item.height }
}

function trackPointer(element: HTMLElement, start: GestureStart): void {
  const onMove = (event: PointerEvent) => {
    const dx = event.clientX - start.px
    const dy = event.clientY - start.py
    const targets = collectTargets(others(), viewport())
    const min = WINDOW_MIN_SIZES[props.item.kind]
    if (start.edge === null) {
      const moved = clampMove({ ...start.rect, x: start.rect.x + dx, y: start.rect.y + dy }, viewport())
      const snapped = snapMove(moved, targets, SNAP_THRESHOLD)
      windows.move(props.item.id, snapped.x, snapped.y)
      return
    }
    const resized = applyResize(start.rect, start.edge, dx, dy, min)
    const snapped = snapResize(resized, start.edge, targets, SNAP_THRESHOLD)
    windows.resize(props.item.id, clampResize(snapped, start.edge, viewport(), min))
  }
  const onEnd = () => {
    element.removeEventListener('pointermove', onMove)
    element.removeEventListener('pointerup', onEnd)
    element.removeEventListener('pointercancel', onEnd)
    document.body.classList.remove('is-dragging')
  }
  element.addEventListener('pointermove', onMove)
  element.addEventListener('pointerup', onEnd)
  element.addEventListener('pointercancel', onEnd)
  if (typeof element.setPointerCapture === 'function') {
    element.setPointerCapture(start.pointerId)
  }
  document.body.classList.add('is-dragging')
}

function onDragStart(event: PointerEvent): void {
  if (event.button !== 0) {
    return
  }
  if ((event.target as HTMLElement).closest('button')) {
    return
  }
  windows.focus(props.item.id)
  helpOpen.value = false
  trackPointer(event.currentTarget as HTMLElement, {
    pointerId: event.pointerId,
    px: event.clientX,
    py: event.clientY,
    rect: currentRect(),
    edge: null,
  })
}

function onResizeStart(event: PointerEvent, edge: ResizeEdge): void {
  if (event.button !== 0) {
    return
  }
  windows.focus(props.item.id)
  trackPointer(event.currentTarget as HTMLElement, {
    pointerId: event.pointerId,
    px: event.clientX,
    py: event.clientY,
    rect: currentRect(),
    edge,
  })
}

function close(): void {
  windows.close(props.item.id)
}

function toggleHelp(): void {
  helpOpen.value = !helpOpen.value
}
</script>

<template>
  <div
    class="window"
    :class="{ 'is-top': isTop, 'is-readonly': readonly }"
    :style="boxStyle"
    @pointerdown="windows.focus(item.id)"
  >
    <header class="window-head" @pointerdown="onDragStart">
      <span class="window-title">{{ title }}</span>
      <span class="window-actions">
        <button type="button" class="window-button" aria-label="帮助" title="帮助" @click="toggleHelp">?</button>
        <button type="button" class="window-button" aria-label="关闭" title="关闭" @click="close">×</button>
      </span>
    </header>
    <div class="window-body" :class="{ 'is-flush': flush }">
      <slot />
      <Transition name="fade">
        <div v-if="helpOpen" class="help-overlay">
          <h3 class="help-title">{{ title }} 帮助</h3>
          <p v-for="(line, index) in help" :key="index" class="help-line">{{ line }}</p>
          <InlineButton @click="helpOpen = false">关闭</InlineButton>
        </div>
      </Transition>
    </div>
    <div
      v-for="edge in RESIZE_EDGES"
      :key="edge"
      class="handle"
      :class="`handle-${edge}`"
      @pointerdown="onResizeStart($event, edge)"
    />
  </div>
</template>
