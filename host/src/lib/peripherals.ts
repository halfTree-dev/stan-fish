// peripherals.ts
// 外设字段名与其显示名称维护

export const PERIPHERALS = [
  { device: 'thruster', label: '推进器' },
  { device: 'magnet', label: '电磁铁' },
  { device: 'light', label: '警示灯' },
  { device: 'gnss', label: 'GNSS' },
  { device: 'camera', label: '摄像头' },
] as const

export type PeripheralDevice = (typeof PERIPHERALS)[number]['device']

export const PERIPHERAL_DEVICES: readonly PeripheralDevice[] = PERIPHERALS.map((item) => item.device)

export function peripheralLabel(device: string): string {
  return PERIPHERALS.find((item) => item.device === device)?.label ?? device
}
