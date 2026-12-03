// snapshotFilter.ts
// 过滤 snapshots 中存储的快照状态列表

import type { Snapshot } from '../services/snapshot'

// 按照时间过滤时，输入的时间起始点和终结点
export interface SnapshotRange {
  readonly from: number
  readonly to: number
}

// 按照指定下位机的指定设备过滤时，输入的 selectionKey 集合
export type SnapshotSelection = ReadonlySet<string>

export function selectionKey(lowerId: string, device: string): string {
  return `${lowerId}:${device}`
}

export function filterSnapshots(
  snapshots: readonly Snapshot[],
  range: SnapshotRange,
  selection: SnapshotSelection,
): Snapshot[] {
  return snapshots.filter((snapshot) => {
    if (snapshot.timestamp < range.from || snapshot.timestamp > range.to) {
      return false
    }
    if (selection.size === 0) {
      return true
    }
    return Object.entries(snapshot.devices).some(([lowerId, devices]) =>
      Object.keys(devices).some((device) => selection.has(selectionKey(lowerId, device))),
    )
  })
}

// 显示该快照的头部信息
export function snapshotHead(snapshot: Snapshot, maxLength = 96): string {
  const text = JSON.stringify(snapshot.devices)
  return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text
}

// 将快照列表转化为 string[][]
// 该数据结构可以被 csv.ts 处理，进而转化为可下载的 CSV 文件
export function snapshotCsvRows(snapshots: readonly Snapshot[]): string[][] {
  return snapshots.map((snapshot) => [
    new Date(snapshot.timestamp).toISOString(),
    JSON.stringify(snapshot.devices),
  ])
}


// 提取所有可用的设备

export interface KnownDevice {
  readonly lowerId: string
  readonly devices: string[]
}

export function knownDevices(snapshots: readonly Snapshot[], followed: readonly string[] = []): KnownDevice[] {
  const map = new Map<string, Set<string>>()
  for (const lowerId of followed) {
    map.set(lowerId, new Set())
  }
  for (const snapshot of snapshots) {
    for (const [lowerId, devices] of Object.entries(snapshot.devices)) {
      let set = map.get(lowerId)
      if (!set) {
        set = new Set()
        map.set(lowerId, set)
      }
      for (const device of Object.keys(devices)) {
        set.add(device)
      }
    }
  }
  return [...map].map(([lowerId, devices]) => ({ lowerId, devices: [...devices].sort() }))
}
