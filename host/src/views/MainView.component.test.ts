import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'
import MainView from './MainView.vue'
import { useConnectionStore, useDevicesStore, useLogsStore, useSettingsStore, useSnapshotsStore, useWindowsStore } from '../stores'
import type { Snapshot } from '../services/snapshot'

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const TAB_LABELS = ['连接', '设备', '操控', '观测', '日志', '设置']

function mountView(): VueWrapper {
  const pinia = createPinia()
  setActivePinia(pinia)
  return mount(MainView, { global: { plugins: [pinia] } })
}

async function openTab(wrapper: VueWrapper, label: string): Promise<void> {
  const tab = wrapper.findAll('.tool-tab').find((node) => node.find('.tool-label').text() === label)
  expect(tab).toBeDefined()
  await tab!.trigger('click')
  await nextTick()
}

function footButton(wrapper: VueWrapper, label: string) {
  const button = wrapper.findAll('.modal-foot button').find((node) => node.text() === label)
  expect(button).toBeDefined()
  return button!
}

describe('MainView', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.dataset.theme = 'light'
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('renders the six toolbar tabs over an empty workspace', () => {
    const wrapper = mountView()
    expect(wrapper.findAll('.tool-tab .tool-label').map((node) => node.text())).toEqual(TAB_LABELS)
    expect(wrapper.find('.workspace-mark').exists()).toBe(true)
    expect(wrapper.find('.modal').exists()).toBe(false)
    expect(wrapper.find('.tool-marker').classes()).not.toContain('is-on')
  })

  it('opens each modal and closes it with the exit button', async () => {
    const wrapper = mountView()
    for (const label of TAB_LABELS) {
      await openTab(wrapper, label)
      expect(wrapper.findAll('.modal')).toHaveLength(1)
      expect(wrapper.find('.modal-title').text()).toBe(label)
      expect(wrapper.find('.workspace-mark').exists()).toBe(true)
      await footButton(wrapper, '退出').trigger('click')
      expect(wrapper.find('.modal').exists()).toBe(false)
    }
  })

  it('toggles a modal when its tab is clicked twice', async () => {
    const wrapper = mountView()
    await openTab(wrapper, '日志')
    expect(wrapper.find('.modal').exists()).toBe(true)
    await openTab(wrapper, '日志')
    expect(wrapper.find('.modal').exists()).toBe(false)
  })

  it('shows the follow count and the connection marker', async () => {
    const wrapper = mountView()
    const devices = useDevicesStore()
    devices.setAlive([
      { id: A, name: 'KingFish' },
      { id: B, name: 'Perch' },
    ])
    devices.setFollowed([A])
    await nextTick()
    expect(wrapper.find('.tool-count').text()).toBe('1/2')
    useConnectionStore().applyState({ state: 'connected', reason: 'connack received' })
    await nextTick()
    expect(wrapper.findAll('.tool-marker')[0].classes()).toContain('is-on')
  })

  it('marks the connection and control tabs with a plug and a gamepad icon', async () => {
    const wrapper = mountView()
    const markers = wrapper.findAll('.tool-marker')
    expect(markers).toHaveLength(2)
    expect(markers.map((node) => node.attributes('aria-label'))).toEqual(['未连接', '未控制'])
    expect(markers.every((node) => node.attributes('role') === 'img')).toBe(true)
    expect(markers[0].find('svg .marker-plug').exists()).toBe(true)
    expect(markers[1].find('svg .marker-body').exists()).toBe(true)
    expect(markers.map((node) => node.find('svg').element.namespaceURI)).toEqual([
      'http://www.w3.org/2000/svg',
      'http://www.w3.org/2000/svg',
    ])
    expect(markers[0].find('svg path').element.namespaceURI).toBe('http://www.w3.org/2000/svg')
    useConnectionStore().applyState({ state: 'connected', reason: 'connack received' })
    useDevicesStore().setControl({ state: 'established', target: A, reason: 'obey received' })
    await nextTick()
    expect(markers.map((node) => node.attributes('aria-label'))).toEqual(['已连接', '控制中'])
    expect(markers.every((node) => node.classes().includes('is-on'))).toBe(true)
  })

  it('lists devices with peripheral chips for the followed ones and opens windows from the chips', async () => {
    const wrapper = mountView()
    const devices = useDevicesStore()
    devices.setAlive([
      { id: A, name: 'KingFish' },
      { id: B, name: 'Perch' },
    ])
    devices.setFollowed([A])
    await openTab(wrapper, '设备')
    const rows = wrapper.findAll('.device')
    expect(rows).toHaveLength(2)
    expect(rows[0].text()).toContain('KingFish')
    expect(rows[0].text()).toContain(A)
    expect(rows[0].classes()).toContain('is-followed')
    expect(rows[0].find('.chips').exists()).toBe(true)
    expect(rows[1].find('.chips').exists()).toBe(false)
    expect(rows[0].findAll('.chip').map((node) => node.text())).toEqual(['推进器', '电磁铁', '警示灯', 'GNSS', '摄像头'])
    await rows[0].findAll('.chip')[0].trigger('click')
    expect(useWindowsStore().isOpen(A, 'thruster')).toBe(true)
    expect(wrapper.find('.modal').exists()).toBe(true)
    await footButton(wrapper, '退出').trigger('click')
    expect(wrapper.find('.window').text()).toContain('推进器(KingFish)')
    expect(wrapper.find('.workspace-mark').exists()).toBe(false)
  })

  it('marks the pending target and disables the other devices in the control list', async () => {
    const wrapper = mountView()
    const devices = useDevicesStore()
    devices.setAlive([
      { id: A, name: 'KingFish' },
      { id: B, name: 'Perch' },
    ])
    devices.setControl({ state: 'pending', target: A, reason: 'control requested' })
    await openTab(wrapper, '操控')
    const rows = wrapper.findAll('.device')
    expect(rows[0].classes()).toContain('is-pending')
    expect(rows[1].classes()).toContain('is-disabled')
    devices.setControl({ state: 'established', target: A, reason: 'obey received' })
    await nextTick()
    expect(rows[0].classes()).toContain('is-controlled')
    expect(rows[0].classes()).not.toContain('is-pending')
  })

  it('saves valid settings, applies the theme and persists them', async () => {
    const wrapper = mountView()
    await openTab(wrapper, '设置')
    expect(wrapper.findAll('.setting')).toHaveLength(11)
    await wrapper.find('input[type="radio"][value="dark"]').setValue()
    await footButton(wrapper, '保存').trigger('click')
    expect(wrapper.find('.modal').exists()).toBe(false)
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(useSettingsStore().value.theme).toBe('dark')
    expect(JSON.parse(localStorage.getItem('stan-fish.host.settings') ?? '{}').theme).toBe('dark')
  })

  it('keeps the settings modal open and explains invalid input', async () => {
    const wrapper = mountView()
    await openTab(wrapper, '设置')
    await wrapper.find('input[type="number"]').setValue('5')
    await footButton(wrapper, '保存').trigger('click')
    expect(wrapper.find('.modal').exists()).toBe(true)
    expect(wrapper.find('.field-error').text()).toBe('请输入 0 到 1 之间的数值')
    expect(useSettingsStore().value.keyboardThrust).toBe(0.3)
  })

  it('shows the connection form prefilled and disables it while busy', async () => {
    const wrapper = mountView()
    const connection = useConnectionStore()
    connection.form.host = 'broker.example'
    connection.form.port = '9001'
    await openTab(wrapper, '连接')
    const inputs = wrapper.findAll('.fields input')
    expect(inputs).toHaveLength(4)
    expect((inputs[0].element as HTMLInputElement).value).toBe('broker.example')
    expect((inputs[3].element as HTMLInputElement).type).toBe('password')
    expect(footButton(wrapper, '连接')).toBeDefined()
    expect(wrapper.find('.status .tool-marker').attributes('aria-hidden')).toBe('true')
    connection.applyState({ state: 'connecting', reason: 'connect requested' })
    await nextTick()
    expect(wrapper.findAll('.fields input').every((node) => node.attributes('disabled') !== undefined)).toBe(true)
    expect(footButton(wrapper, '断开')).toBeDefined()
    expect(wrapper.find('.status').text()).toContain('正在连接')
  })

  it('lists log entries at or above the configured level', async () => {
    const wrapper = mountView()
    useLogsStore().replace([
      { time: 1_000, level: 'debug', scope: 'mqtt', message: 'noise' },
      { time: 2_000, level: 'warn', scope: 'control', message: 'careful' },
    ])
    await openTab(wrapper, '日志')
    const rows = wrapper.findAll('.log-row')
    expect(rows).toHaveLength(1)
    expect(rows[0].text()).toContain('WARN')
    expect(rows[0].text()).toContain('careful')
  })

  it('lists snapshots and narrows them with the time range', async () => {
    const wrapper = mountView()
    const snapshots: Snapshot[] = [
      { timestamp: new Date(2026, 10, 30, 12, 0, 0).getTime(), devices: { [A]: { thruster: { device: 'thruster', related: 'pwm_duty', parameters: [] } } } },
      { timestamp: new Date(2026, 10, 30, 13, 0, 0).getTime(), devices: { [A]: { magnet: { device: 'magnet', related: 'switch', parameters: [] } } } },
    ]
    useSnapshotsStore().sync(snapshots)
    await openTab(wrapper, '观测')
    expect(wrapper.findAll('.list-row')).toHaveLength(2)
    const rangeInputs = wrapper.findAll('input[type="datetime-local"]')
    await rangeInputs[0].setValue('2026-11-30T12:30:00')
    await footButton(wrapper, '筛选').trigger('click')
    const rows = wrapper.findAll('.list-row')
    expect(rows).toHaveLength(1)
    expect(rows[0].text()).toContain('2026-11-30 13:00:00')
    await rows[0].trigger('click')
    expect(wrapper.find('.detail-json').text()).toContain('"magnet"')
    await wrapper.find('.detail-head button').trigger('click')
    expect(wrapper.find('.detail').exists()).toBe(false)
  })
})

describe('MainView with the real transitions', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.dataset.theme = 'light'
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  function mountReal(): VueWrapper {
    const pinia = createPinia()
    setActivePinia(pinia)
    return mount(MainView, { global: { plugins: [pinia], stubs: { transition: false } } })
  }

  function settle(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, 150))
  }

  it('fades a modal in and keeps it in the DOM until its fade-out ends', async () => {
    const wrapper = mountReal()
    await openTab(wrapper, '日志')
    expect(wrapper.find('.modal').classes()).toContain('fade-enter-active')
    await settle()
    expect(wrapper.find('.modal').classes()).not.toContain('fade-enter-active')
    await footButton(wrapper, '退出').trigger('click')
    expect(wrapper.find('.modal').classes()).toContain('fade-leave-active')
    await settle()
    expect(wrapper.find('.modal').exists()).toBe(false)
  })

  it('fades the open modal out before the next one fades in', async () => {
    const wrapper = mountReal()
    await openTab(wrapper, '日志')
    await settle()
    await openTab(wrapper, '设置')
    expect(wrapper.findAll('.modal')).toHaveLength(1)
    expect(wrapper.find('.modal-title').text()).toBe('日志')
    expect(wrapper.find('.modal').classes()).toContain('fade-leave-active')
    await settle()
    expect(wrapper.findAll('.modal')).toHaveLength(1)
    expect(wrapper.find('.modal-title').text()).toBe('设置')
    expect(wrapper.find('.modal').classes()).not.toContain('fade-enter-active')
  })

  it('fades the detail overlay and the workspace mark', async () => {
    const wrapper = mountReal()
    expect(wrapper.find('.workspace-mark').exists()).toBe(true)
    useSnapshotsStore().sync([
      { timestamp: new Date(2026, 10, 30, 12, 0, 0).getTime(), devices: { [A]: { thruster: { device: 'thruster', related: 'pwm_duty', parameters: [] } } } },
    ])
    await openTab(wrapper, '观测')
    await settle()
    await wrapper.find('.list-row').trigger('click')
    expect(wrapper.find('.detail').classes()).toContain('fade-enter-active')
    await settle()
    await wrapper.find('.detail-head button').trigger('click')
    expect(wrapper.find('.detail').classes()).toContain('fade-leave-active')
    await settle()
    expect(wrapper.find('.detail').exists()).toBe(false)
    useWindowsStore().open(A, 'thruster')
    await nextTick()
    expect(wrapper.find('.workspace-mark').classes()).toContain('fade-leave-active')
    await settle()
    expect(wrapper.find('.workspace-mark').exists()).toBe(false)
  })
})
