<script setup lang="ts">
import InlineButton from '../ui/InlineButton.vue'
import ModalShell from './ModalShell.vue'
import DeviceList from './DeviceList.vue'

const emit = defineEmits<{
  close: []
}>()
</script>

<template>
  <ModalShell index="02" title="设备" @close="emit('close')">
    <template #actions>
      <InlineButton @click="emit('close')">退出</InlineButton>
    </template>
    <p class="modal-note">点击设备矩形框将其加入或移出关注列表；已关注的设备右侧显示外设图标，点击图标打开或关闭对应的弹窗。</p>
    <DeviceList mode="follow" />
  </ModalShell>
</template>
