# 下位机在工控机上的部署

安装 Docker

```sh
curl -fsSL https://get.docker.com -o get-docker.sh && sudo sh get-docker.sh --mirror Aliyun
```

使用 Aliyun 镜像安装 docker-ce。

设定开机自启
```sh
sudo systemctl enable --now docker
```

时间对齐
```sh
sudo timedatectl set-ntp true
```

准备将软件包安装到 `/opt` 之下，执行拉取
```sh
sudo mkdir -p /opt/stan-fish && sudo chown "$USER" /opt/stan-fish
git clone <仓库地址> /opt/stan-fish/lower
mkdir -p /opt/stan-fish/lower-deploy/certs
```

在 `lower-deploy` 编辑 `lower.config.json`, `.env` 和 `uuid.config.json`
```sh
MQTT_PASS=<broker 密码>
CAMERA_SOURCE_URL=rtsp://...
MEDIAMTX_PUBLISH_URL=rtsp://<MTX_PUB_USER>:<MTX_PUB_PASSWORD>@<VM_IP>:<MTX_RTSP_PORT>
```
推流地址携带 VPS 上 `.env` 中的 MediaMTX 发布账号，因为 MediaMTX 对发布启用了鉴权。地址不包含路径，下位机程序会在其后追加 `cam_<UUID>`，MediaMTX 只允许发布和读取以 `cam_` 开头的路径。
```sh
chmod 600 .env
```
```sh
printf '{\n    "uuid": "%s"\n}\n' "$(cat /proc/sys/kernel/random/uuid)" > uuid.config.json
```

`lower.config.json` 中的 MQTT 段落指向 broker 的 TLS 监听，并给出 CA 证书与客户端证书在容器内的路径。证书文件由下方 compose 从 `lower-deploy/certs` 挂载到 `/app/certs`。
```json
{
    "mqtt_broker": "<VM_IP>",
    "mqtt_port": 8883,
    "mqtt_use_tls": true,
    "mqtt_tls_cert_path": "/app/certs/ca.crt",
    "mqtt_tls_client_cert_path": "/app/certs/client.crt",
    "mqtt_tls_client_key_path": "/app/certs/client.key",
    "mqtt_user_name": "<MQTT_USER>",
    "mqtt_password_env_name": "MQTT_PASS",

    ...
}
```

broker 只接受持有有效客户端证书的连接，下位机缺少客户端证书时 TLS 握手会失败。客户端证书由 VPS 上的 `issue-client-cert.sh` 签发，详见下文，取回 `ca.crt`、`client.crt`、`client.key` 三个文件放入 `lower-deploy/certs/`。容器内进程以 uid 1000 运行，这三个文件需要由宿主机上 uid 为 1000 的用户持有，私钥只对持有者可读。
```sh
chown 1000:1000 certs/client.key
chmod 600 certs/client.key
chmod 644 certs/ca.crt certs/client.crt
```

写入 `compose.yml`
```sh
services:
  lower:
    build:
      # 指明构建源码仓库
      context: ../lower
      # 指明目标是 prod
      target: prod

    image: stan-fish/lower:latest
    container_name: lower
    restart: unless-stopped
    # 设备控制特权模式为 true，允许访问各类设备
    privileged: true
    # 进程将以 UID, GID = 0，root 用户运行
    user: "0:0"
    # 容器共享宿主机网络
    network_mode: host
    # tini 进程是 docker-init 进程，会作为 PID 1
    # 它可以转发 SIGTERM、回收僵尸进程
    init: true
    # 优雅退出时限
    # 终结等待时长超过阈值强制终结
    stop_grace_period: 30s
    # 环境变量
    env_file: .env
    # 挂载配置文件
    volumes:
      - type: bind
        source: ./lower.config.json
        target: /app/src/lower.config.json
        read_only: true
      - type: bind
        source: ./uuid.config.json
        target: /app/src/uuid.config.json
      # 证书目录：ca.crt，client.crt，client.key
      - type: bind
        source: ./certs
        target: /app/certs
        read_only: true
    logging:
      driver: json-file
      options: { max-size: "10m", max-file: "3" }
```

准备开始构建之前，有必要设置镜像站，对文件 `/etc/docker/daemon.json`，写入以下内容
```json
{
  "registry-mirrors": [
    "https://docker.1ms.run",
    "https://mirror.ccs.tencentyun.com",
    "https://docker.m.daocloud.io",
    "https://docker.imgdb.de",
    "https://docker-0.unsee.tech",
    "https://docker.hlmirror.com"
  ]
}
```
指定国内镜像以使得拉取不会折磨自己。

构建并启动

```sh
# 启动容器，--build 不存在时先构建，-d 后台启动
docker compose up -d --build
# 列出该项目的容器
docker compose ps
# 在 lower 容器中执行指令
docker compose exec lower ls /dev/ttyUSB0 /dev/gpiochip0 /sys/class/pwm/
# 启用容器的交互时 bash
docker compose exec lower bash

# 跟踪日志
docker compose logs -f
# 跟踪容器状态和重启次数
docker inspect lower --format '{{.State.Status}} restarts={{.RestartCount}}'
```

管理操作
```sh
# 关停，不会被自动拉起
docker compose stop
# 只改了 lower.config.json
docker compose restart
# 若工作区内容改变，执行重建镜像，然后重建容器启动
# docker 本身也具备缓存机制，所以未变动 layer 的部分也不会完全重构
docker compose up -d
# 显式重建镜像
docker compose build

git -C ../lower pull --ff-only && docker compose up -d --build
git -C ../lower checkout <sha> && docker compose up -d --build

# 清理悬空镜像
docker image prune
```

# 在远程 VPS 上部署 Mosquitto 和 MediaMTX

依旧容器化部署，先假设远程上已经安装完毕 docker-ce，然后在 VPS 上作此编排
```sh
mqtt-media-stack/
├── .env
├── compose.yaml
├── setup.sh
├── issue-client-cert.sh
├── clients/
│   └── <客户端名称>/
│       ├── ca.crt
│       ├── client.crt
│       ├── client.key
│       ├── client.p12
│       └── p12.password
├── mosquitto/
│   ├── config/mosquitto.conf
│   ├── certs/
│   └── data/
└── mediamtx/
    └── mediamtx.yml.tpl
```

先编辑 `.env` 文件，其包含各类敏感信息，
```sh
# VPS 对外 IP
VM_IP=192.168.56.10
# 可选，为证书追加 DNS 名称
MQTT_HOSTNAME=

MQTT_USER=app
MQTT_PASSWORD=app-secret-123
MQTT_TLS_PORT=8883
# 浏览器中的上位机使用的 WebSocket over TLS 监听端口
MQTT_WS_PORT=9001
# 需要签发客户端证书的设备名称，以空格分隔；下位机建议命名为 lower-<名称>，上位机工作站建议命名为 host-<名称>
# 留空则 setup.sh 不签发任何客户端证书，之后可用 issue-client-cert.sh 随时补签
MQTT_CLIENTS=lower-kingfish host-station

MTX_PUB_USER=publisher
MTX_PUB_PASSWORD=pub-secret-123
MTX_READ_USER=viewer
MTX_READ_PASSWORD=read-secret-123
MTX_RTSP_PORT=8554
MTX_WEBRTC_HTTP_PORT=8889
MTX_WEBRTC_UDP_PORT=8189
```

然后编辑 `compose.yaml`
```sh
services:
  mosquitto:
    # 需要注意，不能在此省略 alpine 后缀
    image: eclipse-mosquitto:2.1.4-alpine
    restart: unless-stopped
    ports:
        # 明文调试入口，仅宿主机回环可达
      - "127.0.0.1:1883:1883"
        # 对外 TLS 入口，下位机使用原生 MQTT over TLS
      - "${MQTT_TLS_PORT:-8883}:8883"
        # 对外 WebSocket over TLS 入口，浏览器中的上位机使用
      - "${MQTT_WS_PORT:-9001}:9001"
    # 以下是 bind 型挂载，将指定目录挂入容器
    volumes:
      - ./mosquitto/config:/mosquitto/config
      - ./mosquitto/certs:/mosquitto/certs:ro
      - ./mosquitto/data:/mosquitto/data

  mediamtx:
    image: bluenviron/mediamtx:1.21.4
    restart: unless-stopped
    ports:
        # RTSP 暴露
      - "${MTX_RTSP_PORT:-8554}:8554"
        # WebRTC HTTP
      - "${MTX_WEBRTC_HTTP_PORT:-8889}:8889"
        # WebRTC ICE
      - "${MTX_WEBRTC_UDP_PORT:-8189}:8189/udp"
    volumes:
      - type: bind
        source: ./mediamtx/mediamtx.yml
        # 注意，此处将配置文件 mediamtx.yml 映射到容器根目录即可
        # 不是 ./mediamtx/mediamtx.yml，需要注意！
        target: /mediamtx.yml
        read_only: true
```
值得一提的是 `docker compose` 会自动读取 `.env`，所以这其中的环境变量有值

然后编辑 `mosquitto/config`
```sh
persistence true
persistence_location /mosquitto/data/
log_dest stdout

allow_anonymous false
password_file /mosquitto/config/passwd

listener 1883

# TLS，下位机使用
listener 8883
certfile /mosquitto/certs/server.crt
keyfile /mosquitto/certs/server.key
require_certificate true
cafile /mosquitto/certs/ca.crt

# TLS + WebSocket，浏览器中的上位机使用
listener 9001
protocol websockets
certfile /mosquitto/certs/server.crt
keyfile /mosquitto/certs/server.key
require_certificate true
cafile /mosquitto/certs/ca.crt
```

两个对外监听都设置了 `require_certificate true`，broker 在 TLS 握手阶段要求客户端出示由 `ca.crt` 签发的客户端证书，没有证书的连接在握手阶段即被拒绝，不会进入 MQTT 层。`allow_anonymous false` 与 `password_file` 继续生效，通过握手的客户端还要通过用户名密码校验。1883 明文监听只绑定在宿主机回环地址，仅供 VPS 本机调试，不要求证书。

浏览器中的 JavaScript 不能读取证书文件，握手时由浏览器自身向操作者弹出证书选择框，因此上位机工作站的客户端证书以 PKCS#12 文件导入系统或浏览器证书库，操作步骤见 interface.md。

然后编辑 `mediamtx/mediamtx.yml.tpl`
```sh
logLevel: info
logDestinations: [stdout]

rtsp: true
rtspTransports: [tcp]
rtspAddress: :8554
rtmp: false
hls: false
srt: false
moq: false

webrtc: true
# HTTP
webrtcAddress: :8889
# ICE
webrtcLocalUDPAddress: :8189
webrtcIPsFromInterfaces: false
webrtcAdditionalHosts: [__VM_IP__]

authMethod: internal
authInternalUsers:
  - user: __MTX_PUB_USER__
    pass: "sha256:__MTX_PUB_HASH__"
    ips: []
    permissions:
      - action: publish
        path: "~^cam_.*$"
  - user: __MTX_READ_USER__
    pass: "sha256:__MTX_READ_HASH__"
    ips: []
    permissions:
      - action: read
        path: "~^cam_.*$"

paths:
  all_others:
```

然后 root 执行由 AI 生成的本段自动证书签发与容器启动脚本。脚本会对 `.env` 中 `MQTT_CLIENTS` 列出的每个名称调用 `issue-client-cert.sh` 签发一份客户端证书，该脚本也可以在日后单独执行以补签新设备。执行前赋予两个脚本执行权限
```sh
chmod +x setup.sh issue-client-cert.sh
sudo ./setup.sh
```
```sh
#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if [ "$(id -u)" -ne 0 ]; then
  echo "请以 root 运行(需要 chown 为容器内 uid 1883):sudo ./setup.sh" >&2
  exit 1
fi
[ -f .env ] || { echo "缺少 .env" >&2; exit 1; }
command -v openssl >/dev/null || { echo "宿主机缺少 openssl" >&2; exit 1; }

set -a; . ./.env; set +a
: "${VM_IP:?请在 .env 中填写 VM_IP}"
: "${MQTT_USER:?}"; : "${MQTT_PASSWORD:?}"
: "${MTX_PUB_USER:?}"; : "${MTX_PUB_PASSWORD:?}"
: "${MTX_READ_USER:?}"; : "${MTX_READ_PASSWORD:?}"

mkdir -p mosquitto/config mosquitto/certs mosquitto/data mediamtx

# 自签证书
if [ ! -f mosquitto/certs/ca.crt ]; then
  openssl genrsa -out mosquitto/certs/ca.key 4096
  openssl req -x509 -new -sha256 -days 3650 \
    -subj "/CN=VM-Lab MQTT CA" \
    -key mosquitto/certs/ca.key -out mosquitto/certs/ca.crt
  echo "[证书] 已生成自签 CA"
fi

# 服务器证书
SAN="IP:127.0.0.1, IP:${VM_IP}"
[ -n "${MQTT_HOSTNAME:-}" ] && SAN="DNS:${MQTT_HOSTNAME}, ${SAN}"
cat > mosquitto/certs/server.ext <<EOF
basicConstraints = CA:FALSE
keyUsage = digitalSignature, keyEncipherment
extendedKeyUsage = serverAuth
subjectAltName = ${SAN}
EOF

# OpenSSL 操作
openssl genrsa -out mosquitto/certs/server.key 2048
openssl req -new -key mosquitto/certs/server.key \
  -subj "/CN=${MQTT_HOSTNAME:-${VM_IP}}" -out mosquitto/certs/server.csr
openssl x509 -req -in mosquitto/certs/server.csr \
  -CA mosquitto/certs/ca.crt -CAkey mosquitto/certs/ca.key \
  -CAcreateserial -days 825 -sha256 \
  -extfile mosquitto/certs/server.ext \
  -out mosquitto/certs/server.crt
openssl verify -CAfile mosquitto/certs/ca.crt mosquitto/certs/server.crt

# 更改权限
chown 1883:1883 mosquitto/certs/*
chmod 600 mosquitto/certs/ca.key mosquitto/certs/server.key
chmod 644 mosquitto/certs/ca.crt mosquitto/certs/server.crt

# 客户端证书，每个设备的 p12 使用独立的随机导出密码，密码写入 clients/<名称>/p12.password
mkdir -p clients
for name in ${MQTT_CLIENTS:-}; do
  p12_password="$(openssl rand -base64 18)"
  ./issue-client-cert.sh "$name" "$p12_password"
  (umask 077; printf '%s\n' "$p12_password" > "clients/${name}/p12.password")
  echo "[证书] ${name}.p12 的导出密码保存在 clients/${name}/p12.password"
done

# 需要注意的是，为了保证 docker compose up -d 正常执行，mediamtx.yml 文件应当提前被创建好，否则接下来 docker 会以目录形式挂载目标
if [ ! -f mediamtx/mediamtx.yml ]; then
  touch mediamtx/mediamtx.yml
fi

# 构造 MQTT 密码文件
docker compose run --rm mosquitto \
  mosquitto_passwd -c -b /mosquitto/config/passwd "$MQTT_USER" "$MQTT_PASSWORD"
chown 1883:1883 mosquitto/config/passwd
chmod 600 mosquitto/config/passwd

# 将 .env 中的 MediaMTX 配置写入文件中
sha() { printf '%s' "$1" | openssl dgst -binary -sha256 | openssl base64 -A; }
sed -e "s|__VM_IP__|${VM_IP}|g" \
    -e "s|__MTX_PUB_USER__|${MTX_PUB_USER}|g" \
    -e "s|__MTX_PUB_HASH__|$(sha "$MTX_PUB_PASSWORD")|g" \
    -e "s|__MTX_READ_USER__|${MTX_READ_USER}|g" \
    -e "s|__MTX_READ_HASH__|$(sha "$MTX_READ_PASSWORD")|g" \
    mediamtx/mediamtx.yml.tpl > mediamtx/mediamtx.yml
chmod 640 mediamtx/mediamtx.yml

# 启动
docker compose run --rm mosquitto \
  mosquitto -c /mosquitto/config/mosquitto.conf --test-config
docker compose up -d
docker compose ps
```

`issue-client-cert.sh` 用 `mosquitto/certs` 中的 CA 签发一份客户端证书。第一个参数是客户端名称，它会成为证书的 CN；第二个参数是 p12 的导出密码，省略时交互式询问。产物写入 `clients/<名称>/`：`client.crt` 与 `client.key` 供下位机使用，`client.p12` 携带完整证书链，供上位机工作站导入系统或浏览器证书库，`ca.crt` 是 CA 证书的副本，供分发。补签新设备时以 root 执行
```sh
sudo ./issue-client-cert.sh lower-perch
```
```sh
#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if [ "$#" -lt 1 ]; then
  echo "用法: $0 <客户端名称> [p12 导出密码]" >&2
  exit 1
fi
[ -f mosquitto/certs/ca.crt ] && [ -f mosquitto/certs/ca.key ] || { echo "缺少 CA，请先运行 setup.sh" >&2; exit 1; }
command -v openssl >/dev/null || { echo "宿主机缺少 openssl" >&2; exit 1; }

name="$1"
p12_password="${2:-}"
if [ -z "$p12_password" ]; then
  read -rsp "请输入 ${name}.p12 的导出密码: " p12_password
  echo
fi

out="clients/${name}"
mkdir -p "$out"

openssl genrsa -out "${out}/client.key" 2048
openssl req -new -key "${out}/client.key" -subj "/CN=${name}" -out "${out}/client.csr"
cat > "${out}/client.ext" <<EOF
basicConstraints = CA:FALSE
keyUsage = digitalSignature, keyEncipherment
extendedKeyUsage = clientAuth
EOF
openssl x509 -req -in "${out}/client.csr" \
  -CA mosquitto/certs/ca.crt -CAkey mosquitto/certs/ca.key \
  -CAcreateserial -days 825 -sha256 \
  -extfile "${out}/client.ext" \
  -out "${out}/client.crt"
openssl verify -CAfile mosquitto/certs/ca.crt "${out}/client.crt"
cp mosquitto/certs/ca.crt "${out}/ca.crt"

openssl pkcs12 -export -name "${name}" \
  -inkey "${out}/client.key" -in "${out}/client.crt" \
  -certfile mosquitto/certs/ca.crt \
  -passout "pass:${p12_password}" \
  -out "${out}/client.p12"
rm -f "${out}/client.csr" "${out}/client.ext"

chmod 600 "${out}/client.key" "${out}/client.p12"
chmod 644 "${out}/client.crt" "${out}/ca.crt"
echo "[证书] 已签发客户端证书 ${name}，产物位于 ${out}/"
```