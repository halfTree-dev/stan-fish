<script setup lang="ts">
import { useConnectionStore } from '../../stores'
import { reasonText } from '../../lib/reasons'
import InlineButton from '../ui/InlineButton.vue'
import ToolMarker from '../ui/ToolMarker.vue'
import ModalShell from './ModalShell.vue'

const emit = defineEmits<{
  close: []
}>()

const connection = useConnectionStore()
</script>

<template>
  <ModalShell index="01" title="连接" @close="emit('close')">
    <template #actions>
      <InlineButton v-if="connection.isBusy" @click="connection.disconnect()">断开</InlineButton>
      <InlineButton v-else accent @click="connection.connect()">连接</InlineButton>
      <InlineButton @click="emit('close')">退出</InlineButton>
    </template>

    <p class="status">
      <ToolMarker kind="connection" :on="connection.isConnected" decorative />
      <span>{{ connection.statusText }}</span>
      <span v-if="connection.reason" class="status-reason">{{ reasonText(connection.reason) }}</span>
    </p>
    <p v-if="connection.lastError" class="field-error">{{ connection.lastError }}</p>

    <form class="fields" @submit.prevent="connection.connect()">
      <label class="field">
        <span class="field-label">MQTT 连接 IP</span>
        <input v-model="connection.form.host" type="text" autocomplete="off" spellcheck="false" :disabled="connection.isBusy" />
      </label>
      <label class="field">
        <span class="field-label">MQTT 连接端口</span>
        <input v-model="connection.form.port" type="number" min="1" max="65535" :disabled="connection.isBusy" />
      </label>
      <label class="field">
        <span class="field-label">MQTT 连接用户</span>
        <input v-model="connection.form.username" type="text" autocomplete="username" spellcheck="false" :disabled="connection.isBusy" />
      </label>
      <label class="field">
        <span class="field-label">MQTT 连接密码</span>
        <input v-model="connection.form.password" type="password" autocomplete="current-password" :disabled="connection.isBusy" />
      </label>
    </form>
    <p class="modal-note">
      broker 要求客户端证书。按下连接后浏览器会弹出证书选择框，请选择已导入的工作站客户端证书；若连接被拒绝，请确认 ca.crt 已导入系统信任存储。
    </p>
  </ModalShell>
</template>
