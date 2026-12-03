// HELP_TEXTS
// 帮助文本常量

import type { WindowKind } from '../../stores/windows'

const FRAME_HELP: readonly string[] = [
  '拖动标题栏移动窗口；拖动窗口边缘或角落改变大小；靠近操作区边缘或其它窗口时边界自动吸附。',
  '右上方“?”打开本帮助，“×”关闭窗口。没有取得对该设备控制时，窗口内容半透明且不可操作，只显示回传数据。',
]

const CONTENT_HELP: Record<WindowKind, readonly string[]> = {
  thruster: [
    '中间的圆显示当前输入：箭头从圆心指向手柄左摇杆的偏移位置，没有输入时只剩中心一点。',
    '左右两根竖条显示下位机回传的推进器值，左边是推进器 1（左舷），右边是推进器 2（右舷），从中间向上或向下填充。',
    '手柄：摇杆 Y 向上是共模输入（前进为正），X 是差模输入（向右为正），两者相加得到左右推进器的值，结果限制在 -1 到 1。',
    '键盘：W 前进，S 后退，A 左转，D 右转，可以组合，按下期间覆盖手柄，全部松开后回到手柄。',
    '推进器值只在输入有显著变化时发送，松手后推进器保持最后一次发送的值。',
  ],
  magnet: [
    '按钮显示电磁铁当前的状态，按下发送切换命令。',
    '等待下位机确认期间按钮停用；3000ms 内没有收到确认则解除停用并记录一条警告。',
  ],
  light: [
    '两个按钮分别对应警示灯 1 与警示灯 2，按钮显示各自的当前状态，按下发送切换命令。',
    '等待下位机确认期间按钮停用；3000ms 内没有收到确认则解除停用并记录一条警告。',
  ],
  gnss: [
    '地图瓦片来自 OpenStreetMap。收到定位数据时地图默认跟随定位标并居中；拖动地图后暂停跟随，左侧出现“恢复跟随”按钮。',
    '左侧列表逐项显示回传的定位数据：纬度、经度、语句类型、UTC 时间、定位质量、卫星数、HDOP、海拔、大地高差等。',
    '定位标上方的标签显示坐标；下位机尚未定位或数据超过 10000ms 没有更新时，定位标变灰并标注“无定位”，地图不再移动。',
  ],
  camera: [
    '画面来自下位机推送到 MediaMTX 的视频流，通过 WebRTC 拉取，保持原始比例，空余部分为黑边。',
    '下位机未推流时显示“未推流”；拉流失败时显示原因并提供“重试”按钮；关闭窗口会释放连接。',
  ],
}

export const HELP_TEXTS: Record<WindowKind, readonly string[]> = {
  thruster: [...FRAME_HELP, ...CONTENT_HELP.thruster],
  magnet: [...FRAME_HELP, ...CONTENT_HELP.magnet],
  light: [...FRAME_HELP, ...CONTENT_HELP.light],
  gnss: [...FRAME_HELP, ...CONTENT_HELP.gnss],
  camera: [...FRAME_HELP, ...CONTENT_HELP.camera],
}
