# 部署总览

系统由三部分组成。VPS 上运行 Mosquitto 与 MediaMTX，工控机上运行下位机，操作者的工作站上运行上位机站点。

证书方面，VPS 的 `setup.sh` 会生成自签 CA 并签发客户端证书：

下位机要取 `ca.crt`、`client.crt`、`client.key`，

工作站要取 `ca.crt`、`client.p12` 与 `p12.password`。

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

把当前用户加入 docker 组，重新登录后可以不带 sudo 使用 docker
```sh
sudo usermod -aG docker "$USER"
```

时间对齐
```sh
sudo timedatectl set-ntp true
```

准备将软件包安装到 `/opt` 之下，执行拉取
```sh
sudo mkdir -p /opt/stan-fish && sudo chown "$USER" /opt/stan-fish
git clone <仓库地址> /opt/stan-fish/repo
mkdir -p /opt/stan-fish/lower-deploy/certs
```

仓库是 monorepo，`lower/` 与 `host/` 各是一个构建上下文，整体克隆到 `repo`，下文 compose 中的 `context` 指向 `repo/lower`。

在 `lower-deploy` 编辑 `lower.config.json`, `.env` 和 `uuid.config.json`。`lower.config.json` 以仓库中的 `repo/lower/src/lower.config.json` 为底稿，它包含协议周期、外设引脚等全部字段，下文只摘录需要改动的 MQTT 段落。镜像本身不包含这两个配置文件（`lower/.dockerignore` 排除了 `*.config.json`），它们由下方 compose 挂载进容器。

```sh
MQTT_PASS=<broker 密码>
CAMERA_SOURCE_URL=rtsp://...
MEDIAMTX_PUBLISH_URL=rtsp://<MTX_PUB_USER>:<MTX_PUB_PASSWORD>@<VM_IP>:<MTX_RTSP_PORT>
```

推流地址携带 VPS 上 `.env` 中的 MediaMTX 发布账号，因为 MediaMTX 对发布启用了鉴权。地址不包含路径，下位机程序会在其后追加 `cam_<UUID>`，MediaMTX 只允许发布和读取以 `cam_` 开头的路径。密码、推流地址中含有 `$`、`#` 或空格时用单引号包住整段值。

```sh
chmod 600 .env
```

```sh
printf '{\n    "uuid": "%s"\n}\n' "$(cat /proc/sys/kernel/random/uuid)" > uuid.config.json
```

`uuid.config.json` 生成后不要再改动，它决定该下位机在协议中的话题（如 `host/dominate/<UUID>`）。bind 挂载的三个源文件必须在 `docker compose up` 之前存在，否则 Docker 会在宿主机上创建同名目录，容器启动时读到的是目录而不是文件。

`lower.config.json` 中的 MQTT 段落指向 broker 的 TLS 监听，并给出 CA 证书与客户端证书在容器内的路径。证书文件由下方 compose 从 `lower-deploy/certs` 挂载到 `/app/certs`。其中 `mqtt_broker` 必须与 VPS `.env` 的 `VM_IP` 逐字相同（或填 `MQTT_HOSTNAME` 设定的域名），TLS 握手时程序用这个地址核对服务器证书的 SAN，写成别的地址会因主机名不匹配而失败。`client_name` 是下位机在 alive 报文里报告的名称，同时是 MQTT 的客户端标识，每台下位机必须不同，否则同名的两台会互相把对方踢下线。

```json
{
    "client_name": "<下位机名称>",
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

broker 只接受持有有效客户端证书的连接，下位机缺少客户端证书时 TLS 握手会失败。客户端证书由 VPS 上的 `issue-client-cert.sh` 签发，详见下文，取回 `ca.crt`、`client.crt`、`client.key` 三个文件放入 `lower-deploy/certs/`

```sh
scp root@<VM_IP>:<VPS 上的 mqtt-media-stack 路径>/clients/<下位机名称>/{ca.crt,client.crt,client.key} /opt/stan-fish/lower-deploy/certs/
```

下方 compose 把 `user` 设为 `0:0`，容器内进程以 root 运行，读取这些文件不受属主限制；私钥只保留持有者的读权限，防止工控机上的其他用户读取

```sh
chmod 600 certs/client.key
chmod 644 certs/ca.crt certs/client.crt
```

写入 `compose.yml`
```sh
services:
  lower:
    build:
      # 指明构建源码仓库
      context: ../repo/lower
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

写入后重启守护进程，镜像站才会生效
```sh
sudo systemctl restart docker
```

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

# 只看每个容器最后 100 行
docker compose logs -f --tail 100
# 最近 10 分钟起
docker compose logs -f --since 10m

# 跟踪容器状态和重启次数
docker inspect lower --format '{{.State.Status}} restarts={{.RestartCount}}'
```

管理操作
```sh
# 关停，不会被自动拉起
docker compose stop
# 只改了 lower.config.json
docker compose restart
# 只改了 .env 或 compose.yml：环境变量在创建容器时注入，restart 不会重新读取，需要重建容器
docker compose up -d
# 若工作区内容改变，执行重建镜像，然后重建容器启动
# docker 本身也具备缓存机制，所以未变动 layer 的部分也不会完全重构
docker compose up -d
# 显式重建镜像
docker compose build

git -C ../repo pull --ff-only && docker compose up -d --build
git -C ../repo checkout <sha> && docker compose up -d --build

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
MQTT_CLIENTS="lower-kingfish host-station"

MTX_PUB_USER=publisher
MTX_PUB_PASSWORD=pub-secret-123
MTX_READ_USER=viewer
MTX_READ_PASSWORD=read-secret-123
MTX_RTSP_PORT=8554
MTX_WEBRTC_HTTP_PORT=8889
MTX_WEBRTC_UDP_PORT=8189
```

`.env` 同时被 docker compose 和 `setup.sh` 读取，后者用 bash 的 `.` 加载它，因此含空格的值必须加双引号；密码含 `$`、`#` 或空格时用单引号包住，避免被当作变量或注释。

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

云厂商安全组与 VPS 自身的防火墙（如 ufw）需要放通下列入站端口，否则客户端在 TCP 层就连不上

| 端口 | 协议 | 允许来源 | 用途 |
|---|---|---|---|
| `MQTT_TLS_PORT`（默认 8883） | TCP | 下位机所在网络 | 下位机的 MQTT over TLS |
| `MQTT_WS_PORT`（默认 9001） | TCP | 上位机工作站 | 浏览器的 MQTT over WebSocket over TLS |
| `MTX_RTSP_PORT`（默认 8554） | TCP | 下位机所在网络 | 下位机 ffmpeg 推流 |
| `MTX_WEBRTC_HTTP_PORT`（默认 8889） | TCP | 上位机工作站 | 浏览器的 WHEP 信令 |
| `MTX_WEBRTC_UDP_PORT`（默认 8189） | UDP | 上位机工作站 | 浏览器的 WebRTC 媒体通道 |

1883 只绑定在宿主机回环地址，不对公网开放。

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
# CA 必须带 keyUsage 扩展：下位机容器的 Python 3.13 起对 TLS 默认执行
# RFC 5280 严格校验，会拒绝不带 keyUsage 的 CA 证书
if [ ! -f mosquitto/certs/ca.crt ]; then
  openssl genrsa -out mosquitto/certs/ca.key 4096
  openssl req -x509 -new -sha256 -days 3650 \
    -subj "/CN=VM-Lab MQTT CA" \
    -addext "basicConstraints=critical,CA:TRUE" \
    -addext "keyUsage=critical,keyCertSign,cRLSign" \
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
openssl verify -x509_strict -CAfile mosquitto/certs/ca.crt mosquitto/certs/server.crt

# 更改权限
chown 1883:1883 mosquitto/certs/server.key mosquitto/certs/server.crt mosquitto/certs/ca.crt
chmod 600 mosquitto/certs/ca.key mosquitto/certs/server.key
chmod 644 mosquitto/certs/ca.crt mosquitto/certs/server.crt

# 客户端证书，每个设备的 p12 使用独立的随机导出密码，密码写入 clients/<名称>/p12.password
mkdir -p clients
for name in ${MQTT_CLIENTS:-}; do
  p12_password="$(openssl rand -base64 18)"
  ./issue-client-cert.sh "$name" "$p12_password"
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

eclipse-mosquitto 2.1 镜像以 root 启动，入口脚本把 `/mosquitto/data` 交给 uid 1883，随后 mosquitto 自行降权到该用户运行，因此 `server.key`、`passwd` 与 `data` 目录都要归 1883 所有。`ca.key` 是 CA 的私钥，只用于签发证书，脚本把它留在 root 名下且权限 600；`mosquitto/certs` 整个目录被挂载进 broker 容器，broker 进程读不到它，容器被攻破也无法伪造客户端证书。

服务器证书与客户端证书有效期 825 天，CA 为 3650 天。修改 `.env` 后重新执行 `sudo ./setup.sh`：它保留 CA，重新生成服务器证书与密码文件，并重签 `MQTT_CLIENTS` 中的全部客户端证书。下位机与浏览器信任的是 CA，服务器证书更换后不需要重新导入；被重签的客户端证书需要重新分发。只新增一台设备时不必重跑 `setup.sh`，单独执行 `issue-client-cert.sh` 即可。

`issue-client-cert.sh` 用 `mosquitto/certs` 中的 CA 签发一份客户端证书。第一个参数是客户端名称，它会成为证书的 CN；第二个参数是 p12 的导出密码，省略时交互式询问；两种方式下密码都会写入 `clients/<名称>/p12.password`。产物写入 `clients/<名称>/`：`client.crt` 与 `client.key` 供下位机使用，`client.p12` 携带完整证书链，供上位机工作站导入系统或浏览器证书库，`ca.crt` 是 CA 证书的副本，供分发。补签新设备时以 root 执行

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
openssl verify -x509_strict -CAfile mosquitto/certs/ca.crt "${out}/client.crt"
cp mosquitto/certs/ca.crt "${out}/ca.crt"

openssl pkcs12 -export -name "${name}" \
  -inkey "${out}/client.key" -in "${out}/client.crt" \
  -certfile mosquitto/certs/ca.crt \
  -passout "pass:${p12_password}" \
  -out "${out}/client.p12"
rm -f "${out}/client.csr" "${out}/client.ext"
(umask 077; printf '%s\n' "${p12_password}" > "${out}/p12.password")

chmod 600 "${out}/client.key" "${out}/client.p12"
chmod 644 "${out}/client.crt" "${out}/ca.crt"
echo "[证书] 已签发客户端证书 ${name}，产物位于 ${out}/"
```

# 上位机在工作站上的部署

上位机是一个静态站点：`host/Dockerfile` 的 prod 阶段先用 node 镜像执行 `npm run build` 生成 `dist/`，再把产物交给 nginx 镜像，以 HTTP 80 端口提供。`host/.env` 中的 MQTT 与 MediaMTX 参数在构建时写入脚本，因此 `.env` 是构建输入，改动后要重新构建镜像；这些值随静态文件分发，任何能打开页面的人都能读到，这与“连接者都是可信操作者”的前提一致。

工作站需要 Docker（Linux 的 docker-ce，或 Windows、macOS 的 Docker Desktop）以及支持客户端证书的浏览器（Chrome、Edge 或 Firefox）。以下命令在 bash 中执行，Windows 在 WSL 或 Git Bash 中执行，目录可以换成任意位置。

## 取回证书

VPS 上的 `setup.sh` 为 `.env` 的 `MQTT_CLIENTS` 中列出的每个名称签发一份客户端证书，工作站使用为自己签发的那一份；之后新增的工作站用 `issue-client-cert.sh` 单独签发，名称建议为 `host-<工作站名>`，执行方式见上一节。从 VPS 取回三个文件

```sh
scp root@<VM_IP>:<VPS 上的 mqtt-media-stack 路径>/clients/<工作站名称>/{ca.crt,client.p12,p12.password} .
```

`ca.crt` 导入操作系统的受信任根证书存储，`client.p12` 导入个人证书存储，导入密码在 `p12.password` 文件中。各操作系统的导入步骤见 interface.md 的“工作站准备”。缺少 `ca.crt` 时浏览器拒绝 `wss://` 连接；没有导入 `client.p12` 时，浏览器弹出的证书选择框是空的。

## 准备配置

```sh
mkdir -p ~/stan-fish && cd ~/stan-fish
git clone <仓库地址> repo
cp repo/host/.env.example repo/host/.env
```

编辑 `repo/host/.env`，每一项都来自 VPS 上的 `.env`

| `host/.env` | VPS `.env` | 说明 |
|---|---|---|
| `MQTT_IP` | `VM_IP` | 必须与服务器证书 SAN 中的地址一致，浏览器据此校验 `wss://` 的证书 |
| `MQTT_USER` | `MQTT_USER` | |
| `MQTT_PASSWORD` | `MQTT_PASSWORD` | |
| `MQTT_WS_PORT` | `MQTT_WS_PORT` | 默认 9001 |
| `MTX_IP` | `VM_IP` | WHEP 信令地址的主机 |
| `MTX_WEBRTC_HTTP_PORT` | `MTX_WEBRTC_HTTP_PORT` | 默认 8889 |
| `MTX_READ_USER` | `MTX_READ_USER` | |
| `MTX_READ_PASSWORD` | `MTX_READ_PASSWORD` | |

VPS 设置了 `MQTT_HOSTNAME` 并以该域名连接时，`MQTT_IP` 填该域名。工作站所在网络需要放通到 VPS 的 9001/tcp、8889/tcp 与 8189/udp 出站。

## 启动

在 `~/stan-fish/host-deploy` 写入 `compose.yaml`
```yaml
services:
  host:
    build:
      context: ../repo/host
      target: prod

    image: stan-fish/host:latest
    container_name: host
    restart: unless-stopped
    ports:
      - "80:80"
```

`.env` 位于构建上下文 `repo/host` 之内，Vite 在构建时读取它；`host/.gitignore` 忽略了 `.env`，`git pull` 不会覆盖它。Docker Hub 拉取与 npm 安装较慢时，可以为 Docker 配置镜像站（同下位机一节的 `daemon.json`，Docker Desktop 在 Settings 中的 Docker Engine 页编辑），npm 源可以在 `host/Dockerfile` 的 build 阶段的 `npm ci` 之前加一行 `RUN npm config set registry https://registry.npmmirror.com`。

```sh
mkdir -p ~/stan-fish/host-deploy
# 把上面的 compose.yaml 放入该目录
cd ~/stan-fish/host-deploy
docker compose up -d --build
docker compose ps
docker compose logs -f
```

工作站的 80 端口被占用时，把 `ports` 改为 `"8080:80"` 一类的映射。Windows 上 Docker Desktop 需要开启随登录启动，否则重启后站点不会自动运行。

## 管理操作

```sh
# 停止
docker compose stop
# 更新代码或修改 host/.env 之后
git -C ../repo pull --ff-only && docker compose up -d --build
# 回退到某个提交
git -C ../repo checkout <sha> && docker compose up -d --build
# 清理悬空镜像
docker image prune
```
