<script setup lang="ts">
import { reactive, ref } from 'vue'
import { useSettingsStore } from '../../stores'
import {
  LOG_LEVEL_NAMES,
  SETTINGS_FIELDS,
  THEME_MODES,
  toDraft,
  validateDraft,
  type SettingsDraft,
  type SettingsErrors,
  type ThemeMode,
  type LogLevelName,
} from '../../lib/settings'
import InlineButton from '../ui/InlineButton.vue'
import ModalShell from './ModalShell.vue'

const emit = defineEmits<{
  close: []
}>()

const settings = useSettingsStore()
const draft = reactive<SettingsDraft>(toDraft(settings.value))
const errors = ref<SettingsErrors>({})

function save(): void {
  const result = validateDraft(draft)
  errors.value = result.errors
  if (Object.keys(result.errors).length > 0) {
    return
  }
  settings.save(result.value)
  emit('close')
}

function discard(): void {
  Object.assign(draft, toDraft(settings.value))
  errors.value = {}
  emit('close')
}

const THEME_LABELS: Record<ThemeMode, string> = { light: '亮色', dark: '暗色' }
const LOG_LEVEL_LABELS: Record<LogLevelName, string> = { debug: 'DEBUG', info: 'INFO', warn: 'WARN', error: 'ERROR' }
</script>

<template>
  <ModalShell index="06" title="设置" @close="discard">
    <template #actions>
      <InlineButton accent @click="save()">保存</InlineButton>
      <InlineButton @click="discard()">退出</InlineButton>
    </template>

    <div class="settings">
      <div v-for="field in SETTINGS_FIELDS" :key="field.key" class="setting">
        <div class="setting-text">
          <span class="setting-label">{{ field.label }}</span>
          <span class="setting-desc">{{ field.description }}</span>
        </div>
        <div class="setting-input">
          <template v-if="field.kind === 'float' || field.kind === 'int'">
            <input v-model="draft[field.key]" type="number" :min="field.min" :max="field.max" :step="field.step ?? (field.kind === 'int' ? 1 : 0.01)" />
          </template>
          <template v-else-if="field.kind === 'boolean'">
            <label class="switch">
              <input v-model="draft[field.key]" type="checkbox" true-value="true" false-value="false" />
              <span>{{ draft[field.key] === 'true' ? '开' : '关' }}</span>
            </label>
          </template>
          <template v-else-if="field.kind === 'theme'">
            <label v-for="mode in THEME_MODES" :key="mode" class="radio">
              <input v-model="draft.theme" type="radio" name="theme" :value="mode" />
              <span>{{ THEME_LABELS[mode] }}</span>
            </label>
          </template>
          <template v-else>
            <select v-model="draft.logLevel">
              <option v-for="level in LOG_LEVEL_NAMES" :key="level" :value="level">{{ LOG_LEVEL_LABELS[level] }}</option>
            </select>
          </template>
          <span v-if="errors[field.key]" class="field-error">{{ errors[field.key] }}</span>
        </div>
      </div>
    </div>
    <p class="modal-note">设置将保存在本地。</p>
  </ModalShell>
</template>
