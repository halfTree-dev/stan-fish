// 读取环境变量的结构

interface ImportMetaEnv {
  readonly MQTT_IP: string
  readonly MQTT_USER: string
  readonly MQTT_PASSWORD: string
  readonly MQTT_WS_PORT: string
  readonly MTX_IP: string
  readonly MTX_WEBRTC_HTTP_PORT: string
  readonly MTX_READ_USER: string
  readonly MTX_READ_PASSWORD: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
