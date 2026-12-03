<script setup lang="ts">
withDefaults(
  defineProps<{
    kind: 'connection' | 'control'
    on: boolean
    decorative?: boolean
  }>(),
  { decorative: false },
)

const LABELS = {
  connection: { on: '已连接', off: '未连接' },
  control: { on: '控制中', off: '未控制' },
} as const
</script>

<template>
  <span
    class="tool-marker"
    :class="{ 'is-on': on }"
    :role="decorative ? undefined : 'img'"
    :aria-label="decorative ? undefined : LABELS[kind][on ? 'on' : 'off']"
    :aria-hidden="decorative ? 'true' : undefined"
  >
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <g v-if="kind === 'connection'">
        <path d="M3 3h18" />
        <g class="marker-plug">
          <path d="M9 3v9M15 3v9" />
          <path class="marker-body" d="M7 12h10v2a5 5 0 0 1-10 0z" />
        </g>
      </g>
      <g v-else>
        <path class="marker-body" d="M6 7h12l4 4v6l-4 3H6l-4-3v-6z" />
        <path class="marker-detail" d="M7 11v6M4 14h6" />
        <circle class="marker-dot" cx="16" cy="12.5" r="1.4" />
        <circle class="marker-dot" cx="18.5" cy="15.5" r="1.4" />
      </g>
    </svg>
  </span>
</template>
