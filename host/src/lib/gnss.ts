import type { Feedback } from '../protocol/messages'

export const GNSS_STALE_MS = 10000

export interface GnssField {
  readonly label: string
  readonly value: string
}

export interface GnssFix {
  readonly latitude: number
  readonly longitude: number
  readonly fields: readonly GnssField[]
}

const SIMPLE_FIELDS: readonly (readonly [key: string, label: string])[] = [
  ['type', '语句类型'],
  ['utc_time', 'UTC 时间'],
  ['fix_quality', '定位质量'],
  ['satellites', '卫星数'],
  ['hdop', 'HDOP'],
  ['dgps_age', 'DGPS 年龄'],
  ['dgps_station_id', 'DGPS 站号'],
  ['checksum', '校验和'],
]

const MEASURED_FIELDS: readonly (readonly [key: string, label: string])[] = [
  ['altitude', '海拔'],
  ['geoid_height', '大地高差'],
]

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function formatNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : String(Math.round(value * 10000) / 10000)
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined) {
    return '—'
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? formatNumber(value) : '—'
  }
  return String(value)
}

export function formatCoordinate(degrees: number, direction: unknown): string {
  const suffix = typeof direction === 'string' && direction ? `° ${direction}` : '°'
  return `${degrees.toFixed(6)}${suffix}`
}

export function parseGnss(feedback: Feedback | null): GnssFix | null {
  if (!feedback || feedback.device !== 'gnss') {
    return null
  }
  const entry = feedback.parameters[0]
  if (!isRecord(entry) || !isRecord(entry.latitude) || !isRecord(entry.longitude)) {
    return null
  }
  const latitude = entry.latitude.degrees
  const longitude = entry.longitude.degrees
  if (typeof latitude !== 'number' || typeof longitude !== 'number') {
    return null
  }
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
    return null
  }
  const fields: GnssField[] = [
    { label: '纬度', value: formatCoordinate(latitude, entry.latitude.direction) },
    { label: '经度', value: formatCoordinate(longitude, entry.longitude.direction) },
  ]
  for (const [key, label] of SIMPLE_FIELDS) {
    if (key in entry) {
      fields.push({ label, value: formatValue(entry[key]) })
    }
  }
  for (const [key, label] of MEASURED_FIELDS) {
    const measure = entry[key]
    if (isRecord(measure) && typeof measure.value === 'number') {
      const unit = typeof measure.unit === 'string' ? ` ${measure.unit}` : ''
      fields.push({ label, value: `${formatValue(measure.value)}${unit}` })
    }
  }
  return { latitude, longitude, fields }
}

export function gnssStale(lastFixAt: number | null, now: number): boolean {
  return lastFixAt === null || now - lastFixAt > GNSS_STALE_MS
}
