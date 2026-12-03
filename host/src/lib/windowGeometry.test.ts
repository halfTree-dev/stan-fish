import { describe, expect, it } from 'vitest'
import {
  RESIZE_EDGES,
  applyResize,
  clampMove,
  clampResize,
  collectTargets,
  snapMove,
  snapResize,
  type Rect,
  type Size,
} from './windowGeometry'

const VIEWPORT: Size = { width: 1000, height: 800 }
const MIN: Size = { width: 120, height: 100 }

function rect(x: number, y: number, width: number, height: number): Rect {
  return { x, y, width, height }
}

describe('clampMove', () => {
  it('keeps at least 64px of the window inside every edge', () => {
    expect(clampMove(rect(-500, 10, 300, 200), VIEWPORT)).toEqual(rect(-236, 10, 300, 200))
    expect(clampMove(rect(950, 10, 300, 200), VIEWPORT)).toEqual(rect(936, 10, 300, 200))
    expect(clampMove(rect(10, -50, 300, 200), VIEWPORT)).toEqual(rect(10, 0, 300, 200))
    expect(clampMove(rect(10, 5000, 300, 200), VIEWPORT)).toEqual(rect(10, 736, 300, 200))
  })

  it('leaves a window inside the viewport alone and rounds its position', () => {
    expect(clampMove(rect(10.4, 20.6, 300, 200), VIEWPORT)).toEqual(rect(10, 21, 300, 200))
  })

  it('handles a window wider than the viewport', () => {
    expect(clampMove(rect(0, 0, 1200, 200), VIEWPORT)).toEqual(rect(0, 0, 1200, 200))
    expect(clampMove(rect(5000, 0, 1200, 200), VIEWPORT)).toEqual(rect(936, 0, 1200, 200))
  })
})

describe('collectTargets', () => {
  it('offers the viewport edges together with the edges of the other windows', () => {
    expect(collectTargets([rect(100, 50, 200, 100)], VIEWPORT)).toEqual({
      xs: [0, 1000, 100, 300],
      ys: [0, 800, 50, 150],
    })
  })
})

describe('snapMove', () => {
  const targets = collectTargets([rect(400, 300, 200, 100)], VIEWPORT)

  it('pulls a near edge onto the target and leaves far edges alone', () => {
    expect(snapMove(rect(394, 300, 100, 100), targets, 10)).toEqual(rect(400, 300, 100, 100))
    expect(snapMove(rect(380, 300, 100, 100), targets, 10)).toEqual(rect(380, 300, 100, 100))
    expect(snapMove(rect(0, 306, 100, 100), targets, 10)).toEqual(rect(0, 300, 100, 100))
  })

  it('snaps the right and bottom edges too', () => {
    expect(snapMove(rect(520, 0, 76, 50), targets, 10)).toEqual(rect(524, 0, 76, 50))
    expect(snapMove(rect(0, 360, 50, 36), targets, 10)).toEqual(rect(0, 364, 50, 36))
  })

  it('prefers the closest target', () => {
    expect(snapMove(rect(395, 300, 50, 50), targets, 10).x).toBe(400)
    expect(snapMove(rect(7, 300, 50, 50), targets, 10).x).toBe(0)
  })
})

describe('applyResize', () => {
  const start = rect(100, 100, 200, 150)

  it('grows and shrinks from the south-east corner', () => {
    expect(applyResize(start, 'se', 50, -30, MIN)).toEqual(rect(100, 100, 250, 120))
  })

  it('moves the top-left corner when resizing from the north-west', () => {
    expect(applyResize(start, 'nw', 20, 10, MIN)).toEqual(rect(120, 110, 180, 140))
  })

  it('never goes below the minimum size', () => {
    expect(applyResize(start, 'nw', 500, 500, MIN)).toEqual(rect(180, 150, 120, 100))
    expect(applyResize(start, 'e', -500, 0, MIN)).toEqual(rect(100, 100, 120, 150))
    expect(applyResize(start, 's', 0, -500, MIN)).toEqual(rect(100, 100, 200, 100))
  })

  it('touches only the dragged sides for single edges', () => {
    expect(applyResize(start, 'n', 0, 20, MIN)).toEqual(rect(100, 120, 200, 130))
    expect(applyResize(start, 'w', 20, 0, MIN)).toEqual(rect(120, 100, 180, 150))
    expect(applyResize(start, 'e', 20, 0, MIN)).toEqual(rect(100, 100, 220, 150))
    expect(applyResize(start, 's', 0, 20, MIN)).toEqual(rect(100, 100, 200, 170))
  })

  it('keeps the opposite corner fixed for every corner handle', () => {
    expect(applyResize(start, 'ne', 20, 20, MIN)).toEqual(rect(100, 120, 220, 130))
    expect(applyResize(start, 'sw', 20, 20, MIN)).toEqual(rect(120, 100, 180, 170))
    expect(RESIZE_EDGES).toHaveLength(8)
  })
})

describe('snapResize', () => {
  const targets = collectTargets([rect(400, 300, 200, 100)], VIEWPORT)

  it('snaps only the edges being dragged', () => {
    expect(snapResize(rect(100, 100, 296, 150), 'e', targets, 10)).toEqual(rect(100, 100, 300, 150))
    expect(snapResize(rect(394, 100, 200, 150), 'w', targets, 10)).toEqual(rect(400, 100, 194, 150))
    expect(snapResize(rect(100, 100, 200, 204), 's', targets, 10)).toEqual(rect(100, 100, 200, 200))
    expect(snapResize(rect(100, 306, 200, 100), 'n', targets, 10)).toEqual(rect(100, 300, 200, 106))
  })

  it('does not move the stationary side', () => {
    expect(snapResize(rect(306, 100, 290, 150), 'e', targets, 10)).toEqual(rect(306, 100, 294, 150))
    expect(snapResize(rect(96, 100, 200, 150), 'e', targets, 10)).toEqual(rect(96, 100, 200, 150))
  })
})

describe('clampResize', () => {
  it('keeps the dragged edges inside the workspace', () => {
    expect(clampResize(rect(100, -50, 200, 250), 'n', VIEWPORT, MIN)).toEqual(rect(100, 0, 200, 200))
    expect(clampResize(rect(-30, 100, 230, 150), 'w', VIEWPORT, MIN)).toEqual(rect(0, 100, 200, 150))
    expect(clampResize(rect(900, 100, 500, 150), 'e', VIEWPORT, MIN)).toEqual(rect(900, 100, 120, 150))
    expect(clampResize(rect(100, 700, 200, 500), 's', VIEWPORT, MIN)).toEqual(rect(100, 700, 200, 100))
  })
})
