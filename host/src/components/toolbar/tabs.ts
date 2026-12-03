// tabs.ts
// 储存工具栏选项列表，映射其到工具名称

export type TabId = 'connection' | 'devices' | 'control' | 'observation' | 'logs' | 'settings'

export interface TabSpec {
  readonly id: TabId
  readonly label: string
  readonly index: string
}

export const TABS: readonly TabSpec[] = [
  { id: 'connection', label: '连接', index: '01' },
  { id: 'devices', label: '设备', index: '02' },
  { id: 'control', label: '操控', index: '03' },
  { id: 'observation', label: '观测', index: '04' },
  { id: 'logs', label: '日志', index: '05' },
  { id: 'settings', label: '设置', index: '06' },
]
