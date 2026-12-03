import { describe, expect, it } from 'vitest'
import { filterSnapshots, knownDevices, selectionKey, snapshotCsvRows, snapshotHead } from './snapshotFilter'
import type { Feedback } from '../protocol/messages'
import type { Snapshot } from '../services/snapshot'

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

const thruster: Feedback = { device: 'thruster', related: 'pwm_duty', parameters: [{ id: 1, value: 0.2 }] }
const magnet: Feedback = { device: 'magnet', related: 'switch', parameters: [{ enable: true }] }

function snapshot(timestamp: number, devices: Snapshot['devices']): Snapshot {
  return { timestamp, devices }
}

const SNAPSHOTS: Snapshot[] = [
  snapshot(1000, { [A]: { thruster } }),
  snapshot(2000, { [A]: { thruster, magnet }, [B]: { thruster } }),
  snapshot(3000, { [B]: { magnet } }),
  snapshot(4000, {}),
]

describe('filterSnapshots', () => {
  it('returns every snapshot inside the time range when nothing is selected', () => {
    expect(filterSnapshots(SNAPSHOTS, { from: 1000, to: 4000 }, new Set())).toHaveLength(4)
    expect(filterSnapshots(SNAPSHOTS, { from: 1500, to: 3000 }, new Set()).map((item) => item.timestamp)).toEqual([2000, 3000])
  })

  it('keeps snapshots containing at least one selected device and peripheral pair', () => {
    const selection = new Set([selectionKey(A, 'magnet')])
    expect(filterSnapshots(SNAPSHOTS, { from: 0, to: 9999 }, selection).map((item) => item.timestamp)).toEqual([2000])
    const either = new Set([selectionKey(B, 'thruster'), selectionKey(B, 'magnet')])
    expect(filterSnapshots(SNAPSHOTS, { from: 0, to: 9999 }, either).map((item) => item.timestamp)).toEqual([2000, 3000])
  })

  it('combines the time range with the selection', () => {
    const selection = new Set([selectionKey(B, 'magnet')])
    expect(filterSnapshots(SNAPSHOTS, { from: 0, to: 2500 }, selection)).toEqual([])
  })
})

describe('snapshot helpers', () => {
  it('truncates long json heads and keeps short ones', () => {
    expect(snapshotHead(SNAPSHOTS[0], 10)).toBe('{"aaaaaaaa…')
    const full = JSON.stringify(SNAPSHOTS[0].devices)
    expect(snapshotHead(SNAPSHOTS[0], full.length)).toBe(full)
  })

  it('produces one csv row per snapshot with an iso timestamp and the json text', () => {
    const [timestamp, json] = snapshotCsvRows(SNAPSHOTS)[0]
    expect(new Date(timestamp).toISOString()).toBe(timestamp)
    expect(JSON.parse(json)).toEqual(SNAPSHOTS[0].devices)
  })

  it('collects the known devices from snapshots and the followed list', () => {
    expect(knownDevices(SNAPSHOTS, [B])).toEqual([
      { lowerId: B, devices: ['magnet', 'thruster'] },
      { lowerId: A, devices: ['magnet', 'thruster'] },
    ])
    expect(knownDevices([], ['unseen'])).toEqual([{ lowerId: 'unseen', devices: [] }])
    expect(knownDevices([])).toEqual([])
  })
})
