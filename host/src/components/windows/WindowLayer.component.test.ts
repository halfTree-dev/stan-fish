import { describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import WindowLayer from './WindowLayer.vue'
import { useWindowsStore } from '../../stores/windows'

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'

function settle(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 150))
}

function mountLayer(): { wrapper: VueWrapper; windows: ReturnType<typeof useWindowsStore> } {
  const pinia = createPinia()
  setActivePinia(pinia)
  const windows = useWindowsStore()
  const wrapper = mount(WindowLayer, {
    global: { plugins: [pinia], stubs: { transition: false, 'transition-group': false } },
  })
  return { wrapper, windows }
}

function windowsInDom(wrapper: VueWrapper): Element[] {
  return Array.from(wrapper.element.querySelectorAll('.window'))
}

describe('WindowLayer with the real transition group', () => {
  it('fades a window in when it opens and keeps it until its fade-out ends', async () => {
    const { wrapper, windows } = mountLayer()
    expect(windowsInDom(wrapper)).toHaveLength(0)
    const item = windows.open(A, 'thruster')
    await nextTick()
    expect(windowsInDom(wrapper)[0].classList.contains('fade-enter-active')).toBe(true)
    await settle()
    expect(windowsInDom(wrapper)[0].classList.contains('fade-enter-active')).toBe(false)
    windows.close(item.id)
    await nextTick()
    expect(windowsInDom(wrapper)).toHaveLength(1)
    expect(windowsInDom(wrapper)[0].classList.contains('fade-leave-active')).toBe(true)
    await settle()
    expect(windowsInDom(wrapper)).toHaveLength(0)
  })

  it('fades the help overlay in and out', async () => {
    const { wrapper, windows } = mountLayer()
    windows.open(A, 'thruster')
    await settle()
    await wrapper.find('[aria-label="帮助"]').trigger('click')
    expect(wrapper.find('.help-overlay').classes()).toContain('fade-enter-active')
    await settle()
    await wrapper.find('.help-overlay button').trigger('click')
    expect(wrapper.find('.help-overlay').classes()).toContain('fade-leave-active')
    await settle()
    expect(wrapper.find('.help-overlay').exists()).toBe(false)
  })

  it('replaces a window that is reopened while it is still fading out', async () => {
    const { wrapper, windows } = mountLayer()
    const first = windows.open(A, 'magnet')
    await settle()
    windows.close(first.id)
    windows.open(A, 'magnet')
    await nextTick()
    expect(windowsInDom(wrapper)).toHaveLength(2)
    await settle()
    const remaining = windowsInDom(wrapper)
    expect(remaining).toHaveLength(1)
    expect(remaining[0].getAttribute('style')).toContain(`z-index: ${windows.items[0].id}`)
    expect(remaining[0].classList.contains('fade-enter-active')).toBe(false)
  })
})
