// settings.ts
// 设置表单验证与确认

export type ThemeMode = 'light' | 'dark'

export type LogLevelName = 'debug' | 'info' | 'warn' | 'error'

// 设置表单项结构体
export interface Settings {
  readonly keyboardThrust: number
  readonly keyboardTurn: number
  readonly gamepadSampleMs: number
  readonly stickDeadzone: number
  readonly gamepadChangeThreshold: number
  readonly layoutPreset: boolean
  readonly autoCleanup: boolean
  readonly theme: ThemeMode
  readonly snapshotLimit: number
  readonly snapshotPeriodMs: number
  readonly logLevel: LogLevelName
}

export type SettingsKey = keyof Settings

// 默认值
export const DEFAULT_SETTINGS: Settings = {
  keyboardThrust: 0.3,
  keyboardTurn: 0.15,
  gamepadSampleMs: 100,
  stickDeadzone: 0.1,
  gamepadChangeThreshold: 0.05,
  layoutPreset: true,
  autoCleanup: true,
  theme: 'light',
  snapshotLimit: 3600,
  snapshotPeriodMs: 1000,
  logLevel: 'info',
}

export const SETTINGS_STORAGE_KEY = 'stan-fish.host.settings'

// 多选菜单栏可选项
export const THEME_MODES: readonly ThemeMode[] = ['light', 'dark']
export const LOG_LEVEL_NAMES: readonly LogLevelName[] = ['debug', 'info', 'warn', 'error']

// SettingsDraft 是设置快照类型
// 是映射类型，键是设置项
export type SettingsDraft = Record<SettingsKey, string | number | boolean>

// 设置项目及其选项性质
export interface FieldSpec {
  readonly key: SettingsKey
  readonly label: string
  readonly description: string
  readonly kind: 'float' | 'int' | 'boolean' | 'theme' | 'logLevel'
  readonly min?: number
  readonly max?: number
  readonly step?: string
}
export const SETTINGS_FIELDS: readonly FieldSpec[] = [
  { key: 'keyboardThrust', label: '键盘操作推进器推进强度值', description: '0 到 1 的浮点数，按下 W/S 时等效的共模输入', kind: 'float', min: 0, max: 1, step: '0.01' },
  { key: 'keyboardTurn', label: '键盘操作推进器转向强度值', description: '0 到 1 的浮点数，按下 A/D 时等效的差模输入', kind: 'float', min: 0, max: 1, step: '0.01' },
  { key: 'gamepadSampleMs', label: '手柄采样周期', description: '至少 100 的整数（毫秒），每隔这个时间读取一次手柄摇杆', kind: 'int', min: 100, step: '10' },
  { key: 'stickDeadzone', label: '摇杆中性死区', description: '0 到 1 的浮点数，偏移量的模小于它时视为没有偏移', kind: 'float', min: 0, max: 1, step: '0.01' },
  { key: 'gamepadChangeThreshold', label: '手柄发送变化阈值', description: '0 到 1 的浮点数，偏移量相对上次发送值的变化量的模大于它才发送', kind: 'float', min: 0, max: 1, step: '0.01' },
  { key: 'layoutPreset', label: '执行弹窗布局预设', description: '申请控制成功后清除在场弹窗，按预设布局排列该设备的全部外设弹窗', kind: 'boolean' },
  { key: 'autoCleanup', label: '执行弹窗自动清理', description: '解除控制或脱离关注列表时，自动清除对应外设的弹窗', kind: 'boolean' },
  { key: 'theme', label: '主题设置', description: '亮色或暗色', kind: 'theme' },
  { key: 'snapshotLimit', label: '采样点数量上限', description: '至少 1 的整数，回环日志中保留的采样点个数', kind: 'int', min: 1, step: '100' },
  { key: 'snapshotPeriodMs', label: '采样周期', description: '至少 100 的整数（毫秒），每隔这个时间写入一个采样点', kind: 'int', min: 100, step: '100' },
  { key: 'logLevel', label: '日志等级', description: '日志界面中显示的最低等级', kind: 'logLevel' },
]

export type SettingsErrors = Partial<Record<SettingsKey, string>>

export interface ValidatedSettings {
  readonly value: Settings
  readonly errors: SettingsErrors
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}


// SettingsDraft 用于储存用户输入
// 合法的用户输入转化为可供读取的 Settings

export function toDraft(settings: Settings): SettingsDraft {
  const draft = {} as SettingsDraft
  for (const field of SETTINGS_FIELDS) {
    draft[field.key] = String(settings[field.key])
  }
  return draft
}

export function validateDraft(draft: SettingsDraft): ValidatedSettings {
  const value: Record<string, unknown> = {}
  const errors: SettingsErrors = {}
  for (const field of SETTINGS_FIELDS) {
    const raw = String(draft[field.key] ?? '')
    switch (field.kind) {
      case 'float': {
        const parsed = raw.trim() === '' ? Number.NaN : Number(raw)
        if (!Number.isFinite(parsed) || parsed < (field.min ?? 0) || parsed > (field.max ?? 1)) {
          errors[field.key] = `请输入 ${field.min} 到 ${field.max} 之间的数值`
          break
        }
        value[field.key] = parsed
        break
      }
      case 'int': {
        const parsed = raw.trim() === '' ? Number.NaN : Number(raw)
        if (!Number.isInteger(parsed) || parsed < (field.min ?? 1)) {
          errors[field.key] = `请输入不小于 ${field.min} 的整数`
          break
        }
        value[field.key] = parsed
        break
      }
      case 'boolean':
        value[field.key] = raw === 'true'
        break
      case 'theme':
        if (raw !== 'light' && raw !== 'dark') {
          errors[field.key] = '请选择亮色或暗色'
          break
        }
        value[field.key] = raw
        break
      case 'logLevel': {
        const level = raw as LogLevelName
        if (!LOG_LEVEL_NAMES.includes(level)) {
          errors[field.key] = '请选择一个日志等级'
          break
        }
        value[field.key] = level
        break
      }
    }
  }
  return { value: value as unknown as Settings, errors }
}


// 这一对函数负责将设置项转化为字符串或反向转化
// 用于储存结构体到 LocalStorage

export function parseSettings(raw: string | null): Settings {
  if (!raw) {
    return DEFAULT_SETTINGS
  }
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return DEFAULT_SETTINGS
  }
  if (!isRecord(data)) {
    return DEFAULT_SETTINGS
  }
  const draft = {} as SettingsDraft
  for (const field of SETTINGS_FIELDS) {
    const stored = data[field.key]
    const fallback = DEFAULT_SETTINGS[field.key]
    draft[field.key] = stored === undefined ? String(fallback) : String(stored)
  }
  const { value, errors } = validateDraft(draft)
  const merged: Record<string, unknown> = { ...value }
  for (const key of Object.keys(errors) as SettingsKey[]) {
    merged[key] = DEFAULT_SETTINGS[key]
  }
  return merged as unknown as Settings
}

export function serializeSettings(settings: Settings): string {
  return JSON.stringify(settings)
}
