import { createApp } from 'vue'
import './style.css'
import App from './App.vue'
import { createPinia } from 'pinia'
import { router } from './router'
import { bindServices } from './bindings'
import { popupAlert, popupNotify } from './components/popups/popup'
import { startServices } from './services/runtime'

export const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)

app.mount('#app')

bindServices({ alert: popupAlert, notify: popupNotify })
startServices()
