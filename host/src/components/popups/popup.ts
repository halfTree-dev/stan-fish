import { createVNode, render } from 'vue'
import { app } from '../../main'
import AlertPopup from './AlertPopup.vue'
import NotifyPopup from './NotifyPopup.vue'

export interface AlertOptions {
  title: string
  message: string
}

export interface NotifyOptions {
  title: string
  message: string
  duration?: number
}

const NOTIFY_CONTAINER_ID = 'notify-container'

let alertZIndex = 10000

function ensureNotifyContainer(): HTMLElement {
  let container = document.getElementById(NOTIFY_CONTAINER_ID)
  if (!container) {
    container = document.createElement('div')
    container.id = NOTIFY_CONTAINER_ID
    document.body.appendChild(container)
  }
  return container
}

export function popupAlert(options: AlertOptions): void {
  const wrapper = document.createElement('div')
  document.body.appendChild(wrapper)
  const remove = () => {
    render(null, wrapper)
    wrapper.remove()
    alertZIndex += 1
  }
  const vnode = createVNode(AlertPopup, { ...options, zIndex: alertZIndex, remove })
  vnode.appContext = app._context
  alertZIndex -= 1
  render(vnode, wrapper)
}

export function popupNotify(options: NotifyOptions): void {
  const container = ensureNotifyContainer()
  const wrapper = document.createElement('div')
  container.appendChild(wrapper)
  const remove = () => {
    render(null, wrapper)
    wrapper.remove()
    if (container.childNodes.length === 0) {
      container.remove()
    }
  }
  const vnode = createVNode(NotifyPopup, { ...options, remove })
  vnode.appContext = app._context
  render(vnode, wrapper)
}
