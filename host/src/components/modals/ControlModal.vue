<script setup lang="ts">
import InlineButton from '../ui/InlineButton.vue'
import ModalShell from './ModalShell.vue'
import DeviceList from './DeviceList.vue'

const emit = defineEmits<{
  close: []
}>()
</script>

<template>
  <ModalShell index="03" title="操控" @close="emit('close')">
    <template #actions>
      <InlineButton @click="emit('close')">退出</InlineButton>
    </template>
    <p class="modal-note">
      点击矩形框申请控制设备；再次点击已控制的设备解除控制。
    </p>
    <DeviceList mode="control" />
  </ModalShell>
</template>
