import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import ThrusterWindow from './ThrusterWindow.vue'
import MagnetWindow from './MagnetWindow.vue'
import LightWindow from './LightWindow.vue'
import { useDevicesStore } from '../../stores'
import { control } from '../../services/runtime'
import type { Command } from '../../protocol/messages'

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

function setup(component: typeof ThrusterWindow | typeof MagnetWindow | typeof LightWindow): VueWrapper {
  const pinia = createPinia()
  setActivePinia(pinia)
  return mount(component, { props: { lowerId: A }, global: { plugins: [pinia] } })
}

describe('ThrusterWindow', () => {
  it('shows the thruster values reported by the lower machine', async () => {
    const wrapper = setup(ThrusterWindow)
    const devices = useDevicesStore()
    expect(wrapper.findAll('.thruster-value').map((node) => node.text())).toEqual(['—', '—'])
    devices.setFeedback(A, {
      device: 'thruster',
      related: 'pwm_duty',
      parameters: [
        { id: 1, value: 0.3 },
        { id: 2, value: -1 },
      ],
    })
    await nextTick()
    expect(wrapper.findAll('.thruster-value').map((node) => node.text())).toEqual(['+30%', '-100%'])
    const fills = wrapper.findAll('.bar-fill').map((node) => node.attributes('style'))
    expect(fills[0]).toContain('top: 35%')
    expect(fills[0]).toContain('height: 15%')
    expect(fills[1]).toContain('top: 50%')
    expect(fills[1]).toContain('height: 50%')
  })

  it('draws an arrow for the current input and a dot when idle', async () => {
    const wrapper = setup(ThrusterWindow)
    const devices = useDevicesStore()
    expect(wrapper.find('.dial-dot').exists()).toBe(true)
    expect(wrapper.find('.dial-arrow').exists()).toBe(false)
    devices.setInput({ x: 0.5, y: 1, source: 'keyboard', gamepadConnected: false, gamepadName: null })
    await nextTick()
    const arrow = wrapper.find('.dial-arrow')
    expect(arrow.exists()).toBe(true)
    expect(arrow.attributes('x2')).toBe('143')
    expect(arrow.attributes('y2')).toBe('14')
    expect(wrapper.find('.dial-dot').exists()).toBe(false)
  })

  it('reports the gamepad and the control state', async () => {
    const wrapper = setup(ThrusterWindow)
    const devices = useDevicesStore()
    expect(wrapper.find('.thruster-status').text()).toContain('未检测到手柄')
    expect(wrapper.find('.thruster-status').text()).toContain('只读，未取得控制')
    devices.setInput({ x: 0, y: 0, source: 'gamepad', gamepadConnected: true, gamepadName: 'Xbox Pad' })
    devices.setControl({ state: 'established', target: A, reason: 'obey received' })
    await nextTick()
    expect(wrapper.find('.thruster-status').text()).toBe('手柄 Xbox Pad 已连接 · 键盘 W/A/S/D · 可操作')
  })
})

describe('MagnetWindow', () => {
  let sendCommand: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    sendCommand = vi.spyOn(control, 'sendCommand').mockResolvedValue(true)
  })

  it('shows the state from feedback and sends a switch command when pressed', async () => {
    const wrapper = setup(MagnetWindow)
    const devices = useDevicesStore()
    expect(wrapper.find('.switch-state').text()).toBe('状态未知')
    expect(wrapper.find('button').attributes('disabled')).toBeDefined()
    devices.setControl({ state: 'established', target: A, reason: 'obey received' })
    devices.setFeedback(A, { device: 'magnet', related: 'switch', parameters: [{ enable: false }] })
    await nextTick()
    expect(wrapper.find('.switch-state').text()).toBe('已停用')
    expect(wrapper.find('button').text()).toBe('电磁铁停用')
    await wrapper.find('button').trigger('click')
    await flushPromises()
    const command: Command = sendCommand.mock.calls[0][0]
    expect(command).toEqual({ device: 'magnet', operation: 'switch', parameters: [{ enable: true }] })
    expect(wrapper.find('.switch-pending').exists()).toBe(true)
    expect(wrapper.find('button').attributes('disabled')).toBeDefined()
    devices.setFeedback(A, { device: 'magnet', related: 'switch', parameters: [{ enable: true }] })
    await nextTick()
    expect(wrapper.find('.switch-pending').exists()).toBe(false)
    expect(wrapper.find('.switch-state').text()).toBe('已启用')
    expect(wrapper.find('button').text()).toBe('电磁铁启用')
  })

  it('clears the pending state when the command cannot be sent', async () => {
    sendCommand.mockResolvedValue(false)
    const wrapper = setup(MagnetWindow)
    const devices = useDevicesStore()
    devices.setControl({ state: 'established', target: A, reason: 'obey received' })
    devices.setFeedback(A, { device: 'magnet', related: 'switch', parameters: [{ enable: true }] })
    await nextTick()
    await wrapper.find('button').trigger('click')
    await flushPromises()
    expect(wrapper.find('.switch-pending').exists()).toBe(false)
  })
})

describe('LightWindow', () => {
  let sendCommand: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    sendCommand = vi.spyOn(control, 'sendCommand').mockResolvedValue(true)
  })

  it('shows both lights and switches only the pressed one', async () => {
    const wrapper = setup(LightWindow)
    const devices = useDevicesStore()
    devices.setControl({ state: 'established', target: A, reason: 'obey received' })
    devices.setFeedback(A, {
      device: 'light',
      related: 'switch',
      parameters: [
        { id: 1, enable: true },
        { id: 2, enable: false },
      ],
    })
    await nextTick()
    const rows = wrapper.findAll('.switch-row')
    expect(rows).toHaveLength(2)
    expect(rows[0].find('.switch-state').text()).toBe('已点亮')
    expect(rows[1].find('.switch-state').text()).toBe('已熄灭')
    await rows[1].find('button').trigger('click')
    await flushPromises()
    expect(sendCommand.mock.calls[0][0]).toEqual({
      device: 'light',
      operation: 'switch',
      parameters: [{ id: 2, enable: true }],
    })
    expect(rows[1].find('.switch-pending').exists()).toBe(true)
    expect(rows[0].find('.switch-pending').exists()).toBe(false)
    devices.setFeedback(A, {
      device: 'light',
      related: 'switch',
      parameters: [
        { id: 1, enable: true },
        { id: 2, enable: true },
      ],
    })
    await nextTick()
    expect(rows[1].find('.switch-pending').exists()).toBe(false)
    expect(rows[1].find('.switch-state').text()).toBe('已点亮')
  })
})
