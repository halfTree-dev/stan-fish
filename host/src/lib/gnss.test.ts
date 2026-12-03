import { describe, expect, it } from 'vitest'
import { GNSS_STALE_MS, formatCoordinate, gnssStale, parseGnss } from './gnss'
import type { Feedback } from '../protocol/messages'

const FIX: Feedback = {
  device: 'gnss',
  related: 'locate',
  parameters: [
    {
      type: 'GNGGA',
      utc_time: '09:27:50.000',
      latitude: { degrees: 53.3613367, direction: 'N' },
      longitude: { degrees: -6.50562, direction: 'W' },
      fix_quality: 1,
      satellites: 8,
      hdop: 0.9,
      altitude: { value: 545.4, unit: 'M' },
      geoid_height: { value: 46.9, unit: 'M' },
      dgps_age: null,
      dgps_station_id: null,
      checksum: '47',
    },
  ],
}

describe('parseGnss', () => {
  it('reads the sample from devices.md', () => {
    const fix = parseGnss(FIX)
    expect(fix?.latitude).toBe(53.3613367)
    expect(fix?.longitude).toBe(-6.50562)
    expect(fix?.fields).toEqual([
      { label: '纬度', value: '53.361337° N' },
      { label: '经度', value: '-6.505620° W' },
      { label: '语句类型', value: 'GNGGA' },
      { label: 'UTC 时间', value: '09:27:50.000' },
      { label: '定位质量', value: '1' },
      { label: '卫星数', value: '8' },
      { label: 'HDOP', value: '0.9' },
      { label: 'DGPS 年龄', value: '—' },
      { label: 'DGPS 站号', value: '—' },
      { label: '校验和', value: '47' },
      { label: '海拔', value: '545.4 M' },
      { label: '大地高差', value: '46.9 M' },
    ])
  })

  it('returns null without a usable fix', () => {
    expect(parseGnss(null)).toBeNull()
    expect(parseGnss({ device: 'gnss', related: 'locate', parameters: [] })).toBeNull()
    expect(parseGnss({ ...FIX, device: 'camera' })).toBeNull()
    const broken = { ...(FIX.parameters[0] as object), latitude: { degrees: '53' } }
    expect(parseGnss({ ...FIX, parameters: [broken] })).toBeNull()
    const outOfRange = { ...(FIX.parameters[0] as object), latitude: { degrees: 95 } }
    expect(parseGnss({ ...FIX, parameters: [outOfRange] })).toBeNull()
  })

  it('formats coordinates with or without a hemisphere letter', () => {
    expect(formatCoordinate(12.3456789, 'S')).toBe('12.345679° S')
    expect(formatCoordinate(-0.5, undefined)).toBe('-0.500000°')
  })
})

describe('gnssStale', () => {
  it('treats a missing fix and fixes older than 10000ms as stale', () => {
    expect(GNSS_STALE_MS).toBe(10000)
    expect(gnssStale(null, 1000)).toBe(true)
    expect(gnssStale(1000, 11_000)).toBe(false)
    expect(gnssStale(1000, 11_001)).toBe(true)
  })
})
