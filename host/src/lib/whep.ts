export interface WhepOptions {
  readonly endpoint: string
  readonly username: string
  readonly password: string
  readonly gatherTimeoutMs?: number
  readonly requestTimeoutMs?: number
}

export interface WhepSession {
  close(): void
}

const DEFAULT_GATHER_TIMEOUT_MS = 2000
const DEFAULT_REQUEST_TIMEOUT_MS = 10000

export function basicAuth(username: string, password: string): string {
  const bytes = new TextEncoder().encode(`${username}:${password}`)
  let binary = ''
  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }
  return `Basic ${btoa(binary)}`
}

export function waitForIceGathering(pc: RTCPeerConnection, timeoutMs: number): Promise<void> {
  if (pc.iceGatheringState === 'complete') {
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    const timer = setTimeout(done, timeoutMs)
    function done(): void {
      clearTimeout(timer)
      pc.removeEventListener('icegatheringstatechange', onChange)
      resolve()
    }
    function onChange(): void {
      if (pc.iceGatheringState === 'complete') {
        done()
      }
    }
    pc.addEventListener('icegatheringstatechange', onChange)
  })
}

export function fetchWithTimeout(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  return fetch(url, { ...init, signal: controller.signal }).finally(() => {
    clearTimeout(timer)
  })
}

export function errorText(error: unknown): string {
  if (error instanceof Error) {
    return error.name === 'AbortError' ? '请求超时' : error.message
  }
  return String(error)
}

export async function startWhep(video: HTMLVideoElement, options: WhepOptions): Promise<WhepSession> {
  const requestTimeoutMs = options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS
  const gatherTimeoutMs = options.gatherTimeoutMs ?? DEFAULT_GATHER_TIMEOUT_MS
  const pc = new RTCPeerConnection({ iceServers: [] })
  pc.addTransceiver('video', { direction: 'recvonly' })
  const stream = new MediaStream()
  pc.addEventListener('track', (event) => {
    stream.addTrack(event.track)
    video.srcObject = stream
    void Promise.resolve(video.play()).catch(() => undefined)
  })
  const headers = {
    'Content-Type': 'application/sdp',
    Authorization: basicAuth(options.username, options.password),
  }
  try {
    const offer = await pc.createOffer()
    await pc.setLocalDescription(offer)
    await waitForIceGathering(pc, gatherTimeoutMs)
    const sdp = pc.localDescription?.sdp ?? offer.sdp ?? ''
    const response = await fetchWithTimeout(
      options.endpoint,
      { method: 'POST', headers, body: sdp },
      requestTimeoutMs,
    )
    if (!response.ok) {
      throw new Error(`WHEP 请求失败：HTTP ${response.status}`)
    }
    const answer = await response.text()
    const location = response.headers.get('Location')
    const sessionUrl = location ? new URL(location, options.endpoint).toString() : null
    await pc.setRemoteDescription({ type: 'answer', sdp: answer })
    return {
      close(): void {
        pc.close()
        video.srcObject = null
        if (sessionUrl) {
          void fetchWithTimeout(sessionUrl, { method: 'DELETE', headers }, requestTimeoutMs).catch(
            () => undefined,
          )
        }
      },
    }
  } catch (error) {
    pc.close()
    video.srcObject = null
    throw error instanceof Error ? error : new Error(String(error))
  }
}
