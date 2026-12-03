import { describe, expect, it } from 'vitest'
import { parseCamera } from './camera'
import type { Feedback } from '../protocol/messages'

const STREAM: Feedback = {
  device: 'camera',
  related: 'stream',
  parameters: [{ streaming: true, path: 'cam_3f2504e0-4f89-41d3-9a0c-0305e82c3301', restarts: 0 }],
}

describe('parseCamera', () => {
  it('reads the stream status from devices.md', () => {
    expect(parseCamera(STREAM)).toEqual({
      streaming: true,
      path: 'cam_3f2504e0-4f89-41d3-9a0c-0305e82c3301',
      restarts: 0,
    })
  })

  it('falls back to nulls and false for missing fields', () => {
    expect(parseCamera({ ...STREAM, parameters: [{ streaming: false }] })).toEqual({ streaming: false, path: null, restarts: null })
    expect(parseCamera({ ...STREAM, parameters: [] })).toBeNull()
    expect(parseCamera(null)).toBeNull()
    expect(parseCamera({ ...STREAM, device: 'gnss' })).toBeNull()
  })
})
