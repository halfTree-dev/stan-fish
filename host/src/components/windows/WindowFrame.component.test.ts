import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import WindowFrame from './WindowFrame.vue'
import { MIN_VISIBLE } from '../../lib/windowGeometry'
import { WINDOW_MIN_SIZES, useWindowsStore } from '../../stores/windows'

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

function pointer(element: Element, type: string, clientX: number, clientY: number, button = 0): void {
  element.dispatchEvent(new MouseEvent(type, { clientX, clientY, button, bubbles: true, cancelable: true }))
}

function mountFrame(readonly = false): { wrapper: VueWrapper; windows: ReturnType<typeof useWindowsStore> } {
  const pinia = createPinia()
  setActivePinia(pinia)
  const windows = useWindowsStore()
  windows.open(A, 'thruster')
  const wrapper = mount(WindowFrame, {
    props: { item: windows.items[0], title: '推进器(KingFish)', help: ['第一行', '第二行'], readonly },
    slots: { default: '<p class="content">内容</p>' },
    global: { plugins: [pinia] },
  })
  return { wrapper, windows }
}

function header(wrapper: VueWrapper): Element {
  return wrapper.find('.window-head').element
}

describe('WindowFrame', () => {
  beforeEach(() => {
    document.body.classList.remove('is-dragging')
  })

  it('renders the title, the help and close buttons, eight handles and the content', () => {
    const { wrapper } = mountFrame()
    expect(wrapper.find('.window-title').text()).toBe('推进器(KingFish)')
    expect(wrapper.findAll('.window-button').map((node) => node.attributes('aria-label'))).toEqual(['帮助', '关闭'])
    expect(wrapper.findAll('.handle')).toHaveLength(8)
    expect(wrapper.find('.content').text()).toBe('内容')
    expect(wrapper.find('.help-overlay').exists()).toBe(false)
    expect(wrapper.classes()).toContain('is-top')
  })

  it('moves the window when the header is dragged', async () => {
    const { wrapper, windows } = mountFrame()
    pointer(header(wrapper), 'pointerdown', 100, 100)
    pointer(header(wrapper), 'pointermove', 150, 180)
    pointer(header(wrapper), 'pointerup', 150, 180)
    await nextTick()
    expect(windows.items[0]).toMatchObject({ x: 66, y: 96 })
    expect(document.body.classList.contains('is-dragging')).toBe(false)
  })

  it('snaps to the workspace edge when dropped close to it', () => {
    const { wrapper, windows } = mountFrame()
    pointer(header(wrapper), 'pointerdown', 100, 100)
    pointer(header(wrapper), 'pointermove', 92, 100)
    expect(windows.items[0].x).toBe(0)
  })

  it('keeps part of the window visible when dragged far away', () => {
    const { wrapper, windows } = mountFrame()
    pointer(header(wrapper), 'pointerdown', 100, 100)
    pointer(header(wrapper), 'pointermove', -5000, -5000)
    const item = windows.items[0]
    expect(item.x).toBe(MIN_VISIBLE - item.width)
    expect(item.y).toBe(0)
  })

  it('does not drag when a header button is pressed and closes on the close button', async () => {
    const { wrapper, windows } = mountFrame()
    const close = wrapper.find('[aria-label="关闭"]').element
    const before = { ...windows.items[0] }
    pointer(close, 'pointerdown', 200, 20)
    pointer(header(wrapper), 'pointermove', 400, 200)
    expect(windows.items[0]).toMatchObject({ x: before.x, y: before.y })
    await wrapper.find('[aria-label="关闭"]').trigger('click')
    expect(windows.isEmpty).toBe(true)
  })

  it('resizes from the corner handles and respects the minimum size', () => {
    const { wrapper, windows } = mountFrame()
    const southEast = wrapper.find('.handle-se').element
    pointer(southEast, 'pointerdown', 300, 300)
    pointer(southEast, 'pointermove', 350, 340)
    pointer(southEast, 'pointerup', 350, 340)
    expect(windows.items[0]).toMatchObject({ x: 16, y: 16, width: 410, height: 340 })
    const northWest = wrapper.find('.handle-nw').element
    pointer(northWest, 'pointerdown', 16, 16)
    pointer(northWest, 'pointermove', 5000, 5000)
    const item = windows.items[0]
    expect(item.width).toBe(WINDOW_MIN_SIZES.thruster.width)
    expect(item.height).toBe(WINDOW_MIN_SIZES.thruster.height)
    expect(item.x + item.width).toBe(16 + 410)
    expect(item.y + item.height).toBe(16 + 340)
  })

  it('never resizes above the top of the workspace', () => {
    const { wrapper, windows } = mountFrame()
    const north = wrapper.find('.handle-n').element
    pointer(north, 'pointerdown', 100, 16)
    pointer(north, 'pointermove', 100, -400)
    const item = windows.items[0]
    expect(item.y).toBe(0)
    expect(item.height).toBe(316)
  })

  it('toggles the help overlay', async () => {
    const { wrapper } = mountFrame()
    await wrapper.find('[aria-label="帮助"]').trigger('click')
    const overlay = wrapper.find('.help-overlay')
    expect(overlay.exists()).toBe(true)
    expect(overlay.findAll('.help-line').map((node) => node.text())).toEqual(['第一行', '第二行'])
    expect(overlay.text()).toContain('推进器(KingFish) 帮助')
    await overlay.find('button').trigger('click')
    expect(wrapper.find('.help-overlay').exists()).toBe(false)
  })

  it('marks the frame readonly on request', () => {
    const { wrapper } = mountFrame(true)
    expect(wrapper.classes()).toContain('is-readonly')
  })

  it('raises the window above the others on pointer down', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const windows = useWindowsStore()
    windows.open(A, 'thruster')
    windows.open(B, 'thruster')
    const wrapper = mount(WindowFrame, {
      props: { item: windows.items[0], title: 'A', help: [] },
      global: { plugins: [pinia] },
    })
    expect(wrapper.classes()).not.toContain('is-top')
    await wrapper.trigger('pointerdown', { button: 0 })
    expect(windows.items[0].z).toBeGreaterThan(windows.items[1].z)
    expect(wrapper.classes()).toContain('is-top')
  })
})
