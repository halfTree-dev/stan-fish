export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface Size {
  readonly width: number
  readonly height: number
}

export type ResizeEdge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'

export const RESIZE_EDGES: readonly ResizeEdge[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']

export const MIN_VISIBLE = 64

export interface SnapTargets {
  readonly xs: readonly number[]
  readonly ys: readonly number[]
}

function roundRect(rect: Rect): Rect {
  return {
    x: Math.round(rect.x),
    y: Math.round(rect.y),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
  }
}

export function clampMove(rect: Rect, viewport: Size): Rect {
  const minX = Math.min(MIN_VISIBLE - rect.width, viewport.width - MIN_VISIBLE)
  const maxX = Math.max(viewport.width - MIN_VISIBLE, minX)
  const maxY = Math.max(viewport.height - MIN_VISIBLE, 0)
  return roundRect({
    ...rect,
    x: Math.min(Math.max(rect.x, minX), maxX),
    y: Math.min(Math.max(rect.y, 0), maxY),
  })
}

export function collectTargets(others: readonly Rect[], viewport: Size): SnapTargets {
  const xs = new Set<number>([0, viewport.width])
  const ys = new Set<number>([0, viewport.height])
  for (const other of others) {
    xs.add(Math.round(other.x))
    xs.add(Math.round(other.x + other.width))
    ys.add(Math.round(other.y))
    ys.add(Math.round(other.y + other.height))
  }
  return { xs: [...xs], ys: [...ys] }
}

function nearestOffset(edges: readonly number[], targets: readonly number[], threshold: number): number {
  let best = 0
  let bestDistance = threshold
  for (const edge of edges) {
    for (const target of targets) {
      const distance = Math.abs(target - edge)
      if (distance <= bestDistance) {
        bestDistance = distance
        best = target - edge
      }
    }
  }
  return best
}

export function snapMove(rect: Rect, targets: SnapTargets, threshold: number): Rect {
  const dx = nearestOffset([rect.x, rect.x + rect.width], targets.xs, threshold)
  const dy = nearestOffset([rect.y, rect.y + rect.height], targets.ys, threshold)
  return roundRect({ ...rect, x: rect.x + dx, y: rect.y + dy })
}

export function applyResize(start: Rect, edge: ResizeEdge, dx: number, dy: number, min: Size): Rect {
  let { x, y, width, height } = start
  if (edge.includes('e')) {
    width = Math.max(min.width, start.width + dx)
  }
  if (edge.includes('s')) {
    height = Math.max(min.height, start.height + dy)
  }
  if (edge.includes('w')) {
    width = Math.max(min.width, start.width - dx)
    x = start.x + start.width - width
  }
  if (edge.includes('n')) {
    height = Math.max(min.height, start.height - dy)
    y = start.y + start.height - height
  }
  return roundRect({ x, y, width, height })
}

export function snapResize(rect: Rect, edge: ResizeEdge, targets: SnapTargets, threshold: number): Rect {
  let { x, y, width, height } = rect
  if (edge.includes('w')) {
    x += nearestOffset([x], targets.xs, threshold)
    width = rect.x + rect.width - x
  } else if (edge.includes('e')) {
    width += nearestOffset([x + width], targets.xs, threshold)
  }
  if (edge.includes('n')) {
    y += nearestOffset([y], targets.ys, threshold)
    height = rect.y + rect.height - y
  } else if (edge.includes('s')) {
    height += nearestOffset([y + height], targets.ys, threshold)
  }
  return roundRect({ x, y, width, height })
}

export function clampResize(rect: Rect, edge: ResizeEdge, viewport: Size, min: Size): Rect {
  let { x, y, width, height } = rect
  const right = x + width
  const bottom = y + height
  if (edge.includes('n')) {
    y = Math.max(0, y)
    height = Math.max(min.height, bottom - y)
  }
  if (edge.includes('w')) {
    x = Math.max(0, x)
    width = Math.max(min.width, right - x)
  }
  if (edge.includes('e')) {
    width = Math.min(width, viewport.width - x)
  }
  if (edge.includes('s')) {
    height = Math.min(height, viewport.height - y)
  }
  width = Math.max(min.width, width)
  height = Math.max(min.height, height)
  return roundRect({ x, y, width, height })
}
