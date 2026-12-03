// reasons.ts
// 状态原因的中文文案

export const REASON_TEXT: Readonly<Record<string, string>> = {
  'connect requested': '正在发起连接',
  'connack received': '已收到 broker 确认',
  'retrying': '连接中断，正在重试',
  'connection closed': '连接已关闭',
  'disconnected by operator': '操作者断开了连接',
  'control requested': '已发出控制申请，等待下位机确认',
  'obey received': '下位机已确认控制',
  'released by operator': '操作者解除了控制',
  'unfollowed': '取消关注，控制随之解除',
  'service stopped': '服务已停止',
  'mqtt disconnected': 'MQTT 连接断开',
  'rejected by lower': '下位机拒绝了控制申请',
  'lower betrayed': '下位机解除了控制',
  'obey timeout': '6000ms 内没有收到下位机的 obey，控制已解除',
  'obey timeout (page in background)': '页面处于后台，心跳被浏览器限流，6000ms 内没有收到 obey，控制已解除',
  'no obey within timeout': '6000ms 内没有收到下位机的 obey，申请已停止',
  'target timed out': '被控制的设备已从存活列表移除，控制已解除',
}

const REFUSED_PREFIX = 'refused by broker: '

export function reasonText(reason: string): string {
  if (reason.startsWith(REFUSED_PREFIX)) {
    return `broker 拒绝了连接：${reason.slice(REFUSED_PREFIX.length)}`
  }
  return REASON_TEXT[reason] ?? reason
}

export const ALERT_REASONS: ReadonlySet<string> = new Set([
  'rejected by lower',
  'no obey within timeout',
  'lower betrayed',
])
