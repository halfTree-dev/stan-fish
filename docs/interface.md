# 上位机用户界面

上位机本质上是一个 Vue.js 客户端应用，该应用根据用户配置链接到 MQTT Broker，监视下位机客户端，并提供操作界面以令用户观测客户端数据和发送命令。

下文讨论用户界面的组成与应用代码逻辑。

## 工作站准备

上位机运行在浏览器中。浏览器不允许程序自己建立 TCP 连接，只允许 HTTP 请求和 WebSocket 连接；WebSocket 是一条在 HTTP 握手之后升级而成的双向字节通道，mqtt.js 的浏览器版本把 MQTT 报文装在 WebSocket 里传输。因此上位机连接的是 broker 的 WebSocket over TLS 监听（`wss://MQTT_IP:MQTT_WS_PORT`），而不是下位机使用的 8883 端口，两个监听都要求客户端证书。

浏览器中的 JavaScript 不能读取证书文件，也不能告诉浏览器信任某个 CA，证书的提交与信任都由浏览器自身完成。所以每台运行上位机的工作站需要事先导入两个文件，它们由 deploy.md 中的 `issue-client-cert.sh` 签发并分发给操作者。

`ca.crt` 是 broker 自建 CA 的证书，导入操作系统的受信任根证书存储。缺少它时浏览器拒绝 `wss://` 连接，界面上表现为连接失败。

`client.p12` 是 PKCS#12 格式的文件，内含上位机工作站的客户端证书、私钥和 CA 证书，导入操作系统的个人证书存储，导入时需要 `p12.password` 文件中的导出密码。broker 在 TLS 握手阶段索要客户端证书时，浏览器弹出证书选择框，操作者选中它后握手继续；选择框为空说明尚未导入。

Windows 与 macOS 上双击文件即可完成导入，Chrome 和 Edge 直接使用系统证书库。Linux 上 Chrome 使用 NSS 证书库，用下面的命令导入：

```sh
pk12util -d sql:$HOME/.pki/nss-db -i client.p12
certutil -d sql:$HOME/.pki/nss-db -A -t "CT,C,C" -n "VM-Lab MQTT CA" -i ca.crt
```

Firefox 使用自己的证书库，在“设置 → 隐私与安全 → 证书 → 查看证书”中导入两个文件。Firefox 默认每次连接都弹出证书选择框，Chrome 在第一次选择后可以记住决定。

上位机页面由 nginx 以 HTTP 80 端口提供。HTTP 页面下 `wss://`、WebRTC 接收、手柄 API 与 localStorage 都可用。

## 交互面板与对应功能

进入网页端后，以下是主操作界面的组成部分。

顶部具有横向工具栏，包含六个选项，分别为：“连接”、“设备”、“操控”、“观测”、“日志”、“设置”。

- 连接

该选项卡的视觉表现是：连接汉字后跟随一个插头图形标记。已连接时插头插在插座上并以强调色填充，断开时插头与插座之间留出间隙、仅有文字色描边；标记是内联 SVG，不依赖图标库或字体，

用户点击该选项卡后，背景界面变化不透明，弹出一个弹窗，显示表单，包含以下字段的输入框
    - MQTT 连接 IP
    - MQTT 连接用户
    - MQTT 连接密码
    - MQTT 连接端口
这些字段预装填值是环境变量文件 `.env` 的值，
```sh
MQTT_IP=192.168.56.10
MQTT_USER=app
MQTT_PASSWORD=app-secret-123
MQTT_WS_PORT=9001
MTX_IP=192.168.56.10
MTX_WEBRTC_HTTP_PORT=8889
MTX_READ_USER=viewer
MTX_READ_PASSWORD=read-secret-123
```
MQTT 四项用于连接 broker，端口是 broker 的 WebSocket over TLS 监听端口。MTX 四项用于摄像头弹窗从 MediaMTX 拉流，MediaMTX 对读取启用了鉴权，所以需要读取账号。`.env` 中的值在构建时写入产物：Vite 默认只向客户端代码暴露带 `VITE_` 前缀的变量，因此在 vite.config.ts 中将 `envPrefix` 设为 `['VITE_', 'MQTT_', 'MTX_']`。这些值随静态文件分发，任何能打开页面的人都能读到，这与本项目“连接者都是可信操作者”的前提一致；修改 broker 地址或账号后需要重新构建镜像。

选项卡有“连接/断开”按钮和退出按钮并排位于弹窗下方。

当目前 MQTT 连接空闲时，按钮显示连接字样，按下时按照当前配置连接；正在连接（包括等待操作者在证书选择框中做出选择）、MQTT 保持连接或正在重试时，按下断开字样按钮终止。首次连接的超时时间放宽到 120 s，为证书选择框留出时间；连接失败时，原因写入日志并以提示弹窗告知。

已经连接时，字段处于禁用状态。

- 设备

该选项卡的视觉表现是：设备汉字后跟随一个数字标记，显示为 X/Y 格式，Y 是当前存活列表中的下位机个数，X 是关注列表中的下位机个数。

用户点击该选项卡后，背景界面变化不透明，弹出一个弹窗，弹窗的整个部分显示一个列表，列表的每一项都显示在一个长方形框中，每个框显示一个下位机，名称加重大号字体靠左，id 使用较小字体靠左下。

点击该选项卡会将其加入/移除出关注列表。

处于关注列表中的选项卡会以强调色显示。

处于关注列表中的设备，其选项卡对应的矩形框的右方居中会显示一排图标，分别是“推进器”，“电磁铁”，“警示灯”，“GNSS”，“摄像头”，鼠标悬停在图标上会显示对应字样。

点击这些图标会让操作弹窗在操作区现形/消失，下方将阐述具体情况。

弹窗下方有退出按钮。

- 操控

该选项卡的视觉表现是：操控汉字后跟随一个手柄图形标记。控制某台下位机时手柄以强调色填充、按键以黑色挖空，未控制时仅有文字色描边，

用户点击该选项卡后，背景界面变化不透明，弹出一个弹窗，弹窗的整个部分显示一个列表，列表的样式和“设备”中的一致。

点击该选项卡会控制/解除对指定下位机的控制。

被控制的下位机会被以强调色显示，正在申请控制中的目标会有半透明强调色遮罩。两种情况下，其它的选项卡都将处于禁用状态。

申请被下位机拒绝，或 6000ms 内没有收到下位机的 obey 时，停止申请并清除遮罩，以提示弹窗告知原因。控制期间 6000ms 没有收到 obey，或被控制的设备从存活列表中移除时，自动解除控制，其外设弹窗按设置中的“执行弹窗自动清理”处理。状态转换的规则见 protocol.md。

操控面也具备一排外设图标，效用和设备中的一致。

- 观测

系统每隔一个采样周期（见设置）把所有关注中设备的最新状态合并为一个采样点，并写入回环日志，日志最多保留一定数量的采样点，最新的采样点会覆盖最旧的。采样点的结构是 `{timestamp, devices}`，devices 以设备 UUID 为键，值是该设备各外设最近一次 feedback 的内容。没有关注任何设备时不产生采样点。

观测选项卡允许用户查看和导出过去的采样点。当选项卡被打开，背景界面变化不透明，弹出一个弹窗，弹窗中显示一个事件过滤器选项卡，一个筛选按钮，一个导出为 CSV 按钮，和一个列表框占据下方的大部分空间。

筛选分为两部分。时间范围由两个精确到秒的时间点指定。事件过滤器按设备与外设类型筛选：设备列表列出关注中的设备，每个设备下列出推进器、电磁铁、警示灯、GNSS、摄像头五类外设，以复选框选择。按下筛选后，列表中展示时间范围内所有含有至少一个所选设备与外设组合的采样点，每一个采样点由一列表项展示，列表项展示该采样点的时间戳与记录时的 JSON 信息的首部一段文本。点击列表项将进一步呼出一个弹窗，弹窗显示该采样点全部记录 JSON 信息的内容。

按下导出为 CSV 把列表中当前的采样点导出为 CSV 表格，每行由时间戳和 JSON 文本两列构成。JSON 文本中含有逗号和引号，导出时按 RFC 4180 对字段加引号并转义内部的引号，以保证用 Excel 等软件打开时列不会错位。

- 日志

在 Vue 软件中，封装一个统一的 logging 入口，在接下来的调试中以此代替 console 标准输入输出。日志分 DEBUG、INFO、WARN、ERROR 四个等级，内存中最多保留 2000 条，超出后最旧的被覆盖。当日志选项卡被选中，背景界面变化不透明，弹出一个弹窗，弹窗中逐条显示过去发生的日志信息，只显示等级不低于设置中“日志等级”的条目。

有一个导出按钮，可以导出日志为文本文件。

- 设置

按下设置选项卡将呼出一个弹窗，背景界面变化不透明，弹窗展示以下表单，同时底部有保存与退出按钮。

每个设置选项左边是选项名称和更小字体的简要描述文本，右边是选项输入栏。

表单包含这些设置选项：
- 键盘操作推进器推进强度值
    要求输入一个 0 到 1 的浮点数，默认为 0.3
- 键盘操作推进器转向强度值
    要求输入一个 0 到 1 的浮点数，默认为 0.15
- 手柄采样周期
    要求输入一个整数，至少为 100，默认为 100（单位为毫秒）。每隔这个时间读取一次手柄摇杆的偏移量，若偏移量相较于上一次发送命令时的偏移量有显著变化，那么执行一次发送；没有显著变化时不发送，推进器保持上一次发送的值。
- 摇杆中性死区
    要求输入一个 0 到 1 的浮点数，默认为 0.1。摇杆偏移量的模小于这个值时视为没有偏移，X 与 Y 都按 0 处理。手柄的摇杆回到中心附近时常常残余一个很小的偏移，没有中性死区的话船会在操作者松手后缓慢漂移。
- 手柄发送变化阈值
    要求输入一个 0 到 1 的浮点数，默认为 0.05。显著变化的定义为手柄的 X Y 偏移量相较上次发送时的偏移量之差的模大于这个数。它的作用是减少发送次数，与中性死区是两个不同的概念：中性死区决定什么算作零，变化阈值决定何时发送。

- 执行弹窗布局预设
    开关选项，当打开时，若申请了对指定下位机的控制，那么自动清除所有在场的弹窗，然后按照一种预设布局自动排列好该设备所有的外设弹窗。默认为真。
- 执行弹窗自动清理
    开关选项，当打开时，解除对指定下位机控制或其脱离关注列表，会自动清除对应外设的弹窗。默认为真。

弹窗布局预设为：屏幕的右侧边从上到下依次部署电机、电磁铁、警示灯的操作界面，左边的大部分空间上方部署地图，下方部署摄像头界面。

- 主题设置
    亮色/暗色，默认为亮色。
- 采样点数量上限
    要求输入一个整数，默认为 3600
- 采样周期
    要求输入一个整数，至少为 100，默认为 1000（单位为毫秒）
- 日志等级
    为单选栏，与日志界面中的显示等级挂钩，默认为 INFO。

设置选项的值储存在 localStorage，不在多台工作站之间同步。上位机自身的 UUID 也储存在 localStorage，首次启动时随机生成；关注列表不持久化，页面刷新后清空。

---

然后，除去顶部工具栏下方的所有区域都为操作区，操作区可以承载若干个弹窗，每个弹窗各具有操作功能，当场上没有任何一个弹窗时，背景图以半透明显示在操作区。当前仓库中没有背景图资源，用纯色网格占位，资源就位后替换。

拖动弹窗的边界可以重设弹窗的大小；拖动弹窗的上边沿可以移动弹窗位置，弹窗之间足够靠近时边界自动吸附。

弹窗之间可以具备覆盖关系，一个弹窗可以覆盖在另一个弹窗上。

弹窗中内容应当自适应弹窗大小，弹窗调整大小时具有下界以使得其中内容可以正常显示。

在“设备”或“操控”选项卡中点亮外设图标时，操作区将展示对应设备的外设弹窗。从“设备”选项卡打开的弹窗属于关注中的设备，只读；从“操控”选项卡打开的弹窗属于正在控制的设备，可操作。具体来说，这些弹窗的外观和功能如下。

- 推进器弹窗

    推进器弹窗展示一个圆，圆的左右两侧有两个竖直进度条。进度条与百分数显示下位机最近一次回传的推进器值，圆显示操作者当前的输入。它的表征方式如下：

    - 两个数值进度条从中间向上/下填充，进度条上方显示一个带正负号百分数，体现推进器正反推进的强度。左边的进度条对应推进器 1，右边的对应推进器 2。

    - 当用户的设备连接手柄，那么圆上出现一个箭头，箭头从圆心出发，指向手柄左摇杆的偏移位置。同时，取偏移位置的 X Y 偏移量，将 Y 偏移量作为两个电机的共模输入，X 作为差模，发送电机转速指令，实现箭头所指方向基本与船的推进方向类似。

    混控的约定如下。推进器 1 安装在左舷，推进器 2 安装在右舷。浏览器 Gamepad API 的 Y 轴向上为负，因此先翻转 Y 的符号，使向上推为正、向下推为负；X 向右推为正。共模是两个推进器相同的那部分，差模是相反的那部分，于是

$$
v_{\text{左}} = \operatorname{clamp}(y + x,\,-1,\,1),\qquad v_{\text{右}} = \operatorname{clamp}(y - x,\,-1,\,1)
$$

    其中 v左 发送给推进器 1，v右 发送给推进器 2。clamp 不可省略：摇杆推到圆的边缘时 |y| + |x| 可以接近 1.41，而 devices.md 规定 value 超出 [-1, 1] 的命令整条被拒绝且不做截断，不截断的话斜向推杆反而会让推进器完全不响应。

    摇杆偏移量先经过中性死区处理：偏移量的模小于设置中的“摇杆中性死区”时，x 与 y 都按 0 处理。处理后的偏移量为 0 时，圆中不显式画出箭头，而是仅在原点点出一点。

    - 当用户按下键盘上的 W A S D，那么根据设置中设置的键盘操作强度值，等效地进行设置。W 对应共模输入 +推进强度值，S 对应 −推进强度值，A 对应差模输入 −转向强度值（左转），D 对应 +转向强度值（右转）。多个键同时按下时先相加再混控，结果同样经过 clamp。

    至于发送指令的时机。手柄每隔“手柄采样周期”读取一次，读取到的偏移量与上次发送时的偏移量之差的模大于“手柄发送变化阈值”时发送一次；键盘在 keydown 和 keyup 时立即按当前按下的组合重新计算并发送。两者都不做周期性重发，因为下位机只以 dominate 心跳判定链路存活，不要求命令重发。键盘与手柄同时输入时，键盘按下期间覆盖手柄，按键全部松开后回到手柄。

- 电磁铁

    电磁铁弹窗仅展示一个按钮，该按钮上的文本为“电磁铁启用”或“电磁铁停用”，按钮上的状态显示下位机最近一次回传的值。按下按钮发送切换命令，没有接到发回响应前停用。

    响应的判定：下位机执行命令后立即回一次完整状态，之后每 2000ms 的周期上报结构与它相同，两者在报文上无法区分，因此以反馈中的 enable 值与请求值一致作为“命令已被接受”的依据，而不是只看 related 字段。请求发出后 3000ms 内没有等到一致的反馈，解除停用并记录一条警告日志；收到 related 为 error 的反馈时同样解除停用，并把 message 写入日志。

- 警示灯

    警示灯弹窗仅展示两个按钮，按钮上的文本为“警示灯启用”或“警示灯停用”，按钮上的状态显示下位机最近一次回传的值。按下按钮发送切换命令，命令的 parameters 只列出该按钮对应的警示灯 id，没有接到发回响应前停用。响应的判定与电磁铁相同。

    两个按钮并列排列，按钮左方有短文本展示对应警示灯 1 或 2。

当用户不是船的控制者，上述弹窗的操作界面都不可用，UI 呈现半透明。但是接受得到的数据，状态仍然可以显示在进度条/按钮上。

- GNSS

    GNSS 弹窗由地图构成

    地图采用 Leaflet 地图，瓦片来自 OpenStreetMap。GNSS 回传的是 WGS-84 坐标，OpenStreetMap 瓦片也是 WGS-84 坐标系，可以直接叠加；国内高德、百度的瓦片分别使用 GCJ-02 和 BD-09 坐标系，直接叠加会有数百米偏移。

    当接收到用户 GNSS 数据，地图聚焦到发来 GNSS 的地理坐标上，在地图中央显示一个定位标，在定位标上方创建一个弹窗显示其简要坐标信息。默认处于跟随状态，每次收到新的坐标都重新居中；操作者拖动地图后暂停跟随，地图左侧显示“恢复跟随”按钮，按下后回到跟随状态。回传的 parameters 为空列表（尚无定位，或数据超过 10000ms 未更新）时，定位标变为灰色并标注“无定位”，地图不再移动。

    在左侧侧边栏展示一个弹窗，列表的词条是回传的 GNSS JSON 结构中的各项数据，以纵向列表形式展示。

- 摄像头

    摄像头弹窗全部用于展示当前下位机回传视频画面。下位机在 camera 的 feedback 中回传 path，上位机据此拼出 MediaMTX 的拉流地址 `http://MTX_IP:MTX_WEBRTC_HTTP_PORT/<path>/whep`，用 WHEP 协议建立 WebRTC 连接：携带 HTTP Basic 认证头（MTX_READ_USER 与 MTX_READ_PASSWORD）向该地址 POST 一个 SDP offer，把返回的 answer 交给 RTCPeerConnection。

    feedback 中 streaming 为 false 时弹窗显示“未推流”的占位文本；拉流建立中显示“连接中”；失败时显示错误原因并提供“重试”按钮。弹窗关闭或设备脱离关注时关闭 RTCPeerConnection 释放资源。

    不要拉伸原视频流，当原视频流和弹窗区域不匹配，在两侧或竖直方向上留下黑边。

## 代码架构逻辑

项目是基于 Vue.js 的前端项目，能够被分发到证书和连接账户/密码的设备都是由可信操作者操作的，所以不需要考虑在连接后的恶意操作问题。

对于 Vue.js 的程序入口，采用 vue-router 方式维护：

main.ts
```ts
import { createApp } from 'vue'
import './style.css'
import App from './App.vue'
import { createPinia } from 'pinia'
import { router } from './router'

export const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)

app.mount('#app')
```
对于单例模式的初始化，其初始化代码一并加入其中。app 需要导出，供下文通过 render 新建节点的弹窗函数设置 appContext。

App.vue
```vue
<script setup lang="ts">
import { RouterView } from 'vue-router'
</script>

<template>
  <router-view></router-view>
</template>
```
对于 App 主入口，将其引导到 router

router.ts
```ts
import { createRouter, createWebHistory } from 'vue-router'
import MainView from './views/MainView.vue'

export const router = createRouter({
    history: createWebHistory(),
    routes: [
        { path: '/', component: MainView },
    ]
})
```
对于 router，引用到 view/ 子目录中的视图子 Vue 模块。

应当使用 Pinia 储存当前的客户端状态，划分为六个 store：connection（连接状态）、devices（存活列表、关注列表、操控状态、各设备最新 feedback）、snapshots（采样点环形缓冲）、logs（日志环形缓冲）、settings（设置项）、windows（操作区中的弹窗列表）。采样点环形缓冲默认 3600 条，每条含完整 JSON，用 shallowRef 或 markRaw 保存纯对象，只有计数与最新一条需要响应式；若用深层响应式包装，筛选与导出时每次访问都要经过响应式 Proxy。

Pinia 仓库的初始化范例如下
```ts
export const useHudStore = defineStore('hud', () => {
    const fps = ref(0)

    function setDebug(info: DebugInfo): void {
        fps.value = info.fps
    }

    return { fps, setDebug }
})
```

Pinia 还可以用于存储开发常量，例如对于主题色号，可以将 Primary, Secondary, Accent 色号包装为结构体，储存其中，方便后续修改。

对于设置界面中“执行弹窗布局预设”，弹窗大小和位置也可以预储存。


引用者首先 import，然后引用
```ts
import { useHudStore, type DebugInfo } from '../../stores/hud'
// ...
const hud = useHudStore()
```

针对常驻服务的管理普遍采用单例模式。依赖 DOM 元素的单例跟随视图的生命周期，
```ts
let app: Game | null = null

onMounted(async () => {
    if (!canvasRef.value) return
    const canvas = canvasRef.value
    // 挂载时绑定 Game 实例
    app = new Game(canvas)
    await app.setup()
})

onBeforeUnmount(() => {
    // 卸载时销毁 Game 实例
    app?.dispose()
    app = null
})
```
在 MainView 启动后挂载时，自动实例化单例，并在卸载时自动销毁。不依赖 DOM 的常驻服务（MQTT 连接、协议状态机、采样、日志）的实例集中定义在 `src/services/runtime.ts`，由 main.ts 在 `app.mount` 之后调用其中的 `startServices()` 启动，不放进 MainView：MQTT 连接不依赖任何 DOM 元素，放进视图意味着将来增加路由时切换视图会断开连接；放在 main.ts 则会形成 main.ts → App.vue → 视图 → main.ts 的循环导入，因为视图需要 import 服务实例。只有依赖 DOM 的部分（键盘监听、手柄轮询、弹窗层）放在 MainView。

针对该软件的需求，计划创建以下单例，它们之间采用收发事件方案链接，与下位机 MqttService、Manager、DeviceManager 之间用 pyee 事件总线连接的结构一致：

| 单例 | 职责 | 启动位置 |
|---|---|---|
| Logger | 统一日志入口，等级过滤，2000 条内存环形缓冲，供日志弹窗显示与导出 | main.ts |
| Identity | 首次生成 UUID 并持久化到 localStorage | main.ts |
| MqttService | 连接、断开、订阅、退订、发布，断线自动重连，重连后恢复订阅；发出 connected/disconnected/message 事件 | main.ts |
| ControlManager | host/alive 广播与存活列表超时、关注列表、dominate/obey/reject/betray 状态机、command 发送、request_full_update、feedback 分发 | main.ts |
| SnapshotService | 按采样周期写入环形缓冲，按时间范围与设备/外设类型筛选，CSV 导出 | main.ts |
| InputService | 键盘与手柄采集、中性死区、共模/差模混控、变化阈值判断，产出 thruster 命令交给 ControlManager | MainView |
| VideoService | 按 path 建立 WHEP 会话，销毁时关闭 RTCPeerConnection | 摄像头弹窗 |

服务不直接 import Pinia store，由一个薄的绑定层订阅服务事件并写入 store，这样协议逻辑可以在浏览器环境之外被单元测试。事件发射器是一个带类型的小型实现，不引入依赖。Identity 生成 UUID 时优先使用 `crypto.randomUUID()`，它只在安全上下文（HTTPS 或 localhost）中存在，HTTP 页面下回退到用 `crypto.getRandomValues` 拼装 v4 UUID。

周期任务（host/alive 广播、dominate 心跳、超时扫描、采样）像下位机的 `next_at` 一样用 `performance.now()` 计算下一次时刻，而不是累加 tick 次数，否则定时器的抖动会累积成漂移。它们运行在主线程定时器上。浏览器对不可见标签页的定时器限流：Chrome 对隐藏页面把定时器唤醒限制为每秒最多一次，隐藏超过 5 分钟后进一步降为每分钟一次，使用 WebRTC 的页面不受后一条限制。后果是页面切到后台一段时间后 dominate 心跳中断，下位机 6 s 后判定断链、回中推进器并解除控制，采样也变得稀疏。这是有意接受的：控制界面需要在前台操作，失联时下位机复位是期望的安全行为。ControlManager 因 obey 超时而丢失控制时，若 `document.hidden` 为真，日志注明页面处于后台。mqtt.js 自身的 keepalive 已使用 Web Worker 定时器，MQTT 连接层不受影响。

弹窗分两类。推进器、电磁铁、警示灯、GNSS、摄像头五个工作窗口由 MainView 中的 WindowLayer 组件声明式渲染：它对 Pinia windows store 中的数组做 v-for，每项含 id、设备 UUID、窗口类型、位置、尺寸与 z 序；公共的 WindowFrame 组件负责标题栏拖动、八方向缩放、边界吸附（阈值 10px）、最小尺寸、聚焦置顶和帮助按钮，内容通过插槽注入。窗口列表放在 store 里，“执行弹窗布局预设”与“执行弹窗自动清理”两项设置只需修改这个数组；组件留在应用组件树内，Pinia、HMR 和 devtools 正常工作；拖拽和缩放用 Pointer Events 实现，不引入第三方库。

一次性的提示弹窗与通知使用 render 新建节点，例如
```ts
export function popupAlert(options: AlertOptions) {
    const wrapper = document.createElement('div');
    document.body.appendChild(wrapper);

    const currentZIndex = alertZIndex--;

    const remove = () => {
        render(null, wrapper);
        wrapper.remove();
        alertZIndex++;
    };

    const vnode = createVNode(AlertPopup, { ...options, zIndex: currentZIndex, remove });
    vnode.appContext = app._context;
    render(vnode, wrapper);
}
```
通过 `render()` 挂载的组件没有 appContext，Vue 会给它一个空的上下文，组件内调用 `useXxxStore()` 时 Pinia 抛出 "getActivePinia() was called but there was no active Pinia"。因此创建 vnode 后必须设置 `vnode.appContext = app._context`，app 从 main.ts 导入。
其中 AlertPopup 可以是独立 vue 组件，例如
```ts
<template>
    <transition name="alert-fade" @after-leave="remove">
        <!-- zIndex 是弹窗的层级，越大的值越在上层，关闭时先关闭上层弹窗 -->
        <div class="alert-overlay" v-show="visible" @click.self="close" :style="{ zIndex }">
            <div class="alert-box">
                <h2 class="alert-title">{{ title }}</h2>
                <p class="alert-message">{{ message }}</p>
                <div class="alert-actions">
                    <button class="btn-primary" @click="close">确定</button>
                </div>
            </div>
        </div>
    </transition>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useGameStore } from '../../stores/game';

const props = defineProps<{
    title: string
    message: string
    zIndex: number
    remove: () => void
}>()

const visible = ref(false)

onMounted(() => {
    visible.value = true
})

const close = () => {
    sendAlertToContextMessage();
    visible.value = false
}

const sendAlertToContextMessage = () => {
    const gameStore = useGameStore();
    gameStore.contextMessages.push({
        sender: props.title,
        content: props.message,
        timestamp: Date.now(),
        sendType: 'system'
    })
}
</script>
```
这样即可实现呼出其它 vue 组件构成的弹窗。

还可以添加从左下角弹出的暂时性提示性弹窗以提醒用户一些事件的发生。使用 Timeout 定时摧毁。
```ts
export function popupNotify(options: NotifyOptions) {
    let container = document.getElementById('notify-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'notify-container';
        container.style.position = 'fixed';
        container.style.left = '20px';
        container.style.bottom = '20px';
        container.style.display = 'flex';
        // 使用 column-reverse，新加入的 wrapper 节点在最后，但是会因为 flex 属性排在上面
        container.style.flexDirection = 'column-reverse';
        container.style.gap = '15px';
        container.style.zIndex = '9999';
        container.style.pointerEvents = 'none';
        document.body.appendChild(container);
    }

    const wrapper = document.createElement('div');
    container.appendChild(wrapper);

    const remove = () => {
        render(null, wrapper);
        wrapper.remove();
        if (container?.childNodes.length === 0) {
            container.remove();
        }
    };

    const vnode = createVNode(NotifyPopup, { ...options, remove });
    vnode.appContext = app._context;
    render(vnode, wrapper);
}
```
```vue
<template>
    <transition name="notify-slide" @after-leave="remove">
        <div class="notify-popup" v-show="visible">
            <h3 class="notify-title">{{ title }}</h3>
            <p class="notify-message">{{ message }}</p>
        </div>
    </transition>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'

const props = defineProps<{
    title: string
    message: string
    duration?: number
    remove: () => void
}>()

const visible = ref(false)

        onMounted(() => {
            visible.value = true
            if (props.duration !== 0) {
                setTimeout(() => {
                    visible.value = false
                }, props.duration || 3000)
            }
        })
    </script>
```

### 工程约束

tsconfig.app.json 开启了 `erasableSyntaxOnly`，它禁止 TypeScript 中无法被直接擦除的语法：enum、namespace、构造函数参数属性（`constructor(private readonly x: T)`）与 `import x = require()`。单例用 class 编写时，字段必须显式声明再在构造函数中赋值。`noUnusedLocals` 与 `noUnusedParameters` 也已开启。协议状态机、混控与环形缓冲等脱离 DOM 的逻辑用 Vitest 做单元测试。

## UI 风格

主题色的风格为亮色/暗色，取决于用户的设置。

暗色主题由亮色色板反色推导：画布 #000000，正文、标题与栏线 #ffffff，列表行默认竖线 #3a3a3a、hover 背景 #1a1a1a；信号红 #ff0000 与镉黄 #ffcc00 保留，黄色块内文字仍为黑色；链接与可点击标记的蓝改为 #4da3ff，它在黑底上的对比度约为 8:1。下文的风格参考描述的是亮色。

红色作为文字颜色时（编号、错误提示、待确认提示、强调按钮的文字）对比度不足：#ff0000 在白底上为 4.0:1，在 hover 底色 #f0f0f0 上为 3.5:1，低于 WCAG AA 对普通字号要求的 4.5:1。因此文字使用单独的变量 `--accent-text`，亮色为 #d40000（白底 5.5:1，hover 底色 4.9:1），暗色为 #ff3333（黑底 5.8:1，hover 底色 4.8:1）；线条、色块、箭头与定位标仍用 #ff0000。红底上的文字按对比度规则取黑色（5.25:1），即芯片点亮时的文字为黑色。

字号在风格参考给出的跨度上整体乘以约 0.9 并取整，使页面更紧凑：display 80px、heading-lg 50px、heading 29px、body-lg 18px、body 14px、caption 12px、label 10px，对应的变量依次是 `--text-display`、`--text-heading-lg`、`--text-heading`、`--text-body-lg`、`--text-body`、`--text-caption`、`--text-label`。其中 caption 是新增的一档，承接此前直接写作 13px 的位置：工具栏选项卡、窗口标题、按钮文字、说明性小字与日志行。间距与固定尺寸（工具栏 56px、窗口标题栏 32px、列表行 48px 与 64px）没有随之改动。

动效有三条规则。选项弹窗由 Vue 的 `<Transition>` 包裹并采用 out-in 模式：打开时 200ms 淡入，关闭时 120ms 淡出，从一个选项卡切到另一个时先淡出再淡入，两个全屏弹窗不会叠在一起把操作区透出来。操作区的浮窗、窗口内的帮助覆盖层、观测的 JSON 详情层、设备行上的外设芯片与操作区的 STAN-FISH 占位文字共用同一个 fade 过渡，正在淡出的元素带 `pointer-events: none`，不会截走点击。工具栏选项卡、行内按钮、芯片与窗口的关闭、帮助按钮在悬停时以 `skewX(-8deg)` 倾斜，过渡 150ms，变换原点在左侧或左下，左对齐的位置与下划线不移动；禁用状态的按钮不倾斜。倾斜会改变按钮的命中区域，指针停在按钮左缘时可能因区域移开而反复进出悬停态，因此每个按钮用一个向左延伸 2 到 8px 的透明 `::after` 扩大判定区，使倾斜后的区域仍然覆盖原位置。系统开启“减少动态效果”时，全局规则把所有过渡时长压到 0.01ms，淡入淡出变为瞬时切换。

画面中的元素布局和表现风格，交互面板中的 label, button, windwos 等元素设计应当以清晰为第一任务，具体的设计风格可以参考 Swiss International 的设计风格：https://www.stylekit.top/zh/styles/swiss-style

同时，有必要在各个操作窗口都加入帮助按钮，帮助按钮一般设置界面的右上方，按下后，弹出一个弹窗，弹窗展示一段文本，以展示如何使用本部分功能。

以下是关于该设计风格的提示词：

```md
# 瑞士国际风格 — 风格参考

> 网格、左对齐、无衬线、三原色——让结构本身成为装饰。

**Theme:** light

瑞士国际风格来自 1950 年代的平面设计：一切对齐到一张严格的网格，文字一律左对齐（从不居中），字体只用无衬线的常规与粗体两档，装饰被彻底删掉，只留下黑、白与三原色（红、蓝、黄）。页面的秩序来自栏线与留白的节奏，而不是卡片边框。交互也保持结构感：hover 时左侧的引导线从灰变红、底色轻微变灰，等于把那条结构线「激活」，而不是加阴影或位移。

## Colors

| Name | Value | Token | Role |
|---|---|---|---|
| Black | `#000000` | `--color-black` | 正文、标题与栏线。瑞士风格允许纯黑，因为它追求印刷级对比。 |
| White | `#ffffff` | `--color-white` | 页面画布，不做任何灰度渐变。 |
| Signal Red | `#ff0000` | `--color-red` | 唯一的强调色：编号、激活线、关键数据。面积控制在一个字符宽。 |
| Ultramarine | `#0057b8` | `--color-blue` | 链接与可点击标记。与红同屏时只出现一种。 |
| Cadmium Yellow | `#ffcc00` | `--color-yellow` | 大面积色块与海报式区块，用于分区而非强调。 |

## Typography

### Helvetica Neue — 全站唯一字体，只用 400 与 700 两档。层级完全由字号与栏宽承担。

- **Substitute:** Inter, Arial, 'Helvetica Neue', sans-serif
- **Weights:** 400, 700
- **Sizes:** 11, 13, 15, 20, 32, 56, 88
- **Line height:** 0.98 (display), 1.05 (headings), 1.5 (body)
- **Letter spacing:** -0.03em on display, 0.08em on uppercase labels

### Type Scale

| Role | Family | Weight | Size | Line Height | Letter Spacing | Token |
|---|---|---|---|---|---|---|
| display | — | 700 | 88px | 0.98 | -0.03em | `--text-display` |
| heading-lg | — | 700 | 56px | 1 | -0.02em | `--text-heading-lg` |
| heading | — | 700 | 32px | 1.05 | — | `--text-heading` |
| body-lg | — | 400 | 20px | 1.4 | — | `--text-body-lg` |
| body | — | 400 | 15px | 1.5 | — | `--text-body` |
| label | — | 700 | 11px | 1.3 | 0.08em | `--text-label` |

## Spacing & Layout

**Base unit:** 8px
**Density:** comfortable

### Spacing Scale

| Name | Value | Token |
|---|---|---|
| 8 | 8px | `--spacing-8` |
| 16 | 16px | `--spacing-16` |
| 24 | 24px | `--spacing-24` |
| 32 | 32px | `--spacing-32` |
| 48 | 48px | `--spacing-48` |
| 64 | 64px | `--spacing-64` |
| 96 | 96px | `--spacing-96` |
| 128 | 128px | `--spacing-128` |

### Border Radius

| Element | Value |
|---|---|
| cards | 0 |
| buttons | 0 |
| inputs | 0 |

- **Page max-width:** 1200px
- **Section gap:** 96px
- **Card padding:** 24px
- **Element gap:** 16px

## Components

### Structural List Row

**Role:** 列表、目录与索引行

无背景、无圆角、无阴影。左侧 2px 竖线默认 #d4d4d4，行高 64px，内边距左 16px。编号用 11px/700、0.08em 字距、红色。标题 20px/700 左对齐。hover 时左侧竖线变红、背景变 #f0f0f0，过渡 200ms；不做位移。

- **States:** hover: rule grey to red, ground #f0f0f0

### Section Label

**Role:** 栏目编号与分类标签

11px、700 字重、0.08em 字距、全大写。编号与标题之间用一条 24px 的黑色短线连接。不接受胶囊形状与圆角。

### Inline Button

**Role:** 行动按钮与链接按钮

无填充、无描边、无圆角，左对齐，文字 13px/700 全大写 0.08em，下方一条 2px 黑线。hover 时线变红、文字保持黑色，200ms；按下时线加粗到 3px，不做其他变化。

### Color Field

**Role:** 分区色块与海报区

整块填充红、蓝或黄，无圆角、无阴影、无渐变。块内文字一律白色或黑色（按对比度选），字号至少 32px/700，左对齐并贴齐色块内边距 48px。色块在一屏内不超过一块。

## Do's and Don'ts

### Do

- 一切左对齐，永不居中
- 只用 400 与 700 两档字重
- 红作为唯一强调，控制在一个字符宽
- 分隔用 1px 或 2px 黑线，不用卡片框
- hover 激活结构线，不加阴影与位移
- 字号跨度大：11px 到 88px

### Don't

- 不要用圆角
- 不要用阴影与渐变
- 不要居中排版
- 不要让红与蓝同时作为强调
- 不要用超过两档字重
- 不要用卡片包裹内容

## Surfaces

| Level | Name | Value | Purpose |
|---|---|---|---|
| 0 | White | `#ffffff` | 页面画布 |
| 1 | Black Block | `#000000` | 反色区块与栏线 |
| 2 | Yellow Block | `#ffcc00` | 分区色块 |

## Elevation

- **None:** `none`

## Imagery

黑白摄影、几何构图、大字号排版本身即是图像。允许整版单色块。不使用彩色摄影、插画、图标墙与任何柔和过渡。

## Layout

12 栏、上限 1200px、栏间距 24px。所有内容左对齐、贴齐栏线，标题可跨 8 栏以上。区块间距 96px，允许一条 1px 黑线贯穿整宽作为分隔。页面拒绝居中排版与卡片容器。

## Agent Prompt Guide

### Implementation Contract

- 以用户请求中的页面、用户任务和真实内容为依据，只实施指定范围；标明缺失的业务信息，不编造数据或能力。
- 先检查现有项目、技术栈与组件；沿用项目结构、路由和依赖，复用已有组件，不重建未要求的页面或功能。
- 沿用项目断点，调整窄屏与桌面的网格和留白；保留信息层级，避免意外横向溢出。
- 对本次涉及的交互，处理键盘焦点与减少动态效果；补齐适用的禁用、加载、空内容与错误状态。
- 完成后按项目现有脚本检查，仅报告实际运行的测试与视觉检查，并列出未验证项。

QUICK COLOR REFERENCE:

- text: `#000000`
- background: `#ffffff`
- accent: `#ff0000`
- link: `#0057b8`
- block: `#ffcc00`
- rule: `#d4d4d4`

EXAMPLE COMPONENT PROMPTS:

1. 做一个瑞士风格索引列表：每行无背景、无圆角、高 64px、左侧 2px #d4d4d4 竖线、内边距左 16px。行内左边 11px/700 红色编号（0.08em 字距），右边 20px/700 黑色标题，全部左对齐。hover 时左侧竖线变 #ff0000、背景变 #f0f0f0，transition 200ms，不加位移与阴影。

## Similar Brands

- **Vercel** — 同样的左对齐、栏线与零圆角纪律
- **Swiss Poster** — 同一套网格与字号跨度的海报化版本

## Quick Start

```css

:root {
  /* Colors */
  --color-black: #000000;
  --color-white: #ffffff;
  --color-red: #ff0000;
  --color-blue: #0057b8;
  --color-yellow: #ffcc00;

  /* Typography — Font Families */
  --font-sans: 'Helvetica Neue', ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;

  /* Typography — Scale */
  --text-display: 88px;
  --leading-display: 0.98;
  --tracking-display: -0.03em;
  --text-heading-lg: 56px;
  --leading-heading-lg: 1;
  --tracking-heading-lg: -0.02em;
  --text-heading: 32px;
  --leading-heading: 1.05;
  --text-body-lg: 20px;
  --leading-body-lg: 1.4;
  --text-body: 15px;
  --leading-body: 1.5;
  --text-label: 11px;
  --leading-label: 1.3;
  --tracking-label: 0.08em;

  /* Typography — Weights */
  --font-weight-regular: 400;
  --font-weight-bold: 700;

  /* Spacing */
  --spacing-unit: 8px;
  --spacing-8: 8px;
  --spacing-16: 16px;
  --spacing-24: 24px;
  --spacing-32: 32px;
  --spacing-48: 48px;
  --spacing-64: 64px;
  --spacing-96: 96px;
  --spacing-128: 128px;

  /* Layout */
  --page-max-width: 1200px;
  --section-gap: 96px;
  --card-padding: 24px;
  --element-gap: 16px;
  --density: comfortable;

  /* Border Radius */
  --radius-cards: 0;
  --radius-buttons: 0;
  --radius-inputs: 0;

  /* Surfaces */
  --surface-white: #ffffff;
  --surface-black-block: #000000;
  --surface-yellow-block: #ffcc00;
}

```
```

