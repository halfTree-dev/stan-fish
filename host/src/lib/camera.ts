import type { Feedback } from '../protocol/messages'

export interface CameraStatus {
  readonly streaming: boolean
  readonly path: string | null
  readonly restarts: number | null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function parseCamera(feedback: Feedback | null): CameraStatus | null {
  if (!feedback || feedback.device !== 'camera') {
    return null
  }
  const entry = feedback.parameters[0]
  if (!isRecord(entry)) {
    return null
  }
  return {
    streaming: entry.streaming === true,
    path: typeof entry.path === 'string' && entry.path ? entry.path : null,
    restarts: typeof entry.restarts === 'number' ? entry.restarts : null,
  }
}
