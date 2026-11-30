# 上位机用户界面

上位机本质上是一个 Vue.js 客户端应用，该应用根据用户配置链接到 MQTT Broker，监视下位机客户端，并提供操作界面以令用户观测客户端数据和发送命令。

下文讨论用户界面的组成与应用代码逻辑。

## 交互面板与对应功能

进入网页端后，以下是主操作界面的组成部分。

顶部具有横向工具栏，包含六个选项，分别为：“连接”、“设备”、“操控”、“观测”、“日志”、“设置”。

- 连接

该选项卡的视觉表现是：连接汉字后跟随一个已连接或断开的图形标记，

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
MQTT_TLS_PORT=8883
```
选项卡有“连接/断开”按钮和退出按钮并排位于弹窗下方。

当目前 MQTT 连接空闲时，按钮显示连接字样，按下时按照当前配置连接；MQTT 保持连接/正在重试时，按下断开字样按钮终止。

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

该选项卡的视觉表现是：操控汉字后跟随一个已连接或断开的图形标记，

用户点击该选项卡后，背景界面变化不透明，弹出一个弹窗，弹窗的整个部分显示一个列表，列表的样式和“设备”中的一致。

点击该选项卡会控制/解除对指定下位机的控制。

被控制的下位机会被以强调色显示，正在申请控制中的目标会有半透明强调色遮罩。两种情况下，其它的选项卡都将处于禁用状态。

操控面也具备一排外设图标，效用和设备中的一致。

- 观测

系统会对接收到的数据状态进行一定周期的采样，并存储到回环日志中，日志最多保留一定数量的采样点，最新的采样点会覆盖最旧的。

观测选项卡允许用户导出过去的采样点。当选项卡被打开，背景界面变化不透明，弹出一个弹窗，弹窗中显示一个事件过滤器选项卡，一个筛选按钮，一个导出为 CSV 按钮，和一个列表框占据下方的大部分空间。

筛选按钮按照秒级允许用户设置两个时间点，按下筛选将在列表中展示所有时间内的快照项，每一个快照项都由一列表项展示，列表项展示该快照的时间戳与记录时的 JSON 信息的首部一段文本。点击列表项将进一步呼出一个弹窗，弹窗显示全部记录 JSON 信息的内容。

按下导出为 CSV 导出所有的列表项为 CSV 表格。CSV 表格由时间戳和 JSON 文本构成。

- 日志

在 Vue 软件中，封装一个统一的 logging 入口，在接下来的调试中以此代替 console 标准输入输出。然后，当日志选项卡被选中，背景界面变化不透明，弹出一个弹窗，弹窗中逐条显示过去发生的日志信息。

有一个导出按钮，可以导出日志为文本文件。

- 设置

按下设置选项卡将呼出一个弹窗，背景界面变化不透明，弹窗展示以下表单，同时底部有保存与退出按钮。

每个设置选项左边是选项名称和更小字体的简要描述文本，右边是选项输入栏。

表单包含这些设置选项：
- 键盘操作推进器推进强度值
    要求输入一个 0 到 1 的浮点数，默认为 0.3
- 键盘操作推进器转向强度值
    要求输入一个 0 到 1 的浮点数，默认为 0.15
- 手柄操作推进器的刷新时间
    要求输入一个整数，至少大于 100，默认为 1000（单位为毫秒）；每 100 ms 采样一次手柄，若手柄的状态相较于上一次发送命令时有显著变化，那么执行一次发送。
- 手柄操作推进器的死区范围
    要求输入一个 0 到 1 的浮点数，显著变化的定义为手柄的 X Y 偏移量相较上次发送时的偏移量之差的模大于这个数，默认为 0.05。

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
    要求输入一个整数，至少大于 100，默认为 1000（单位为毫秒）
- 日志等级
    为单选栏，与日志界面中的显示等级挂钩，默认为 INFO。

设置选项的值储存在 localStorage。不同步。

---

然后，除去顶部工具栏下方的所有区域都为操作区，操作区可以承载若干个弹窗，每个弹窗各具有操作功能，当场上没有任何一个弹窗时，背景图以半透明显示在操作区。

拖动弹窗的边界可以重设弹窗的大小；拖动弹窗的上边沿可以移动弹窗位置，弹窗之间足够靠近时边界自动吸附。

弹窗之间可以具备覆盖关系，一个弹窗可以覆盖在另一个弹窗上。

弹窗中内容应当自适应弹窗大小，弹窗调整大小时具有下界以使得其中内容可以正常显示。

当在观测/操控中启用了外设的操作弹窗时，操作区将展示对应的弹窗。具体来说，这些弹窗的外观和功能如下。

- 推进器弹窗

    推进器弹窗展示一个圆，圆的左右两侧有两个竖直进度条，它的表征方式如下：

    - 两个数值进度条从中间向上/下填充，进度条上方显示一个带正负号百分数，体现推进器正反推进的强度。

    - 当用户的设备连接手柄，那么圆上出现一个箭头，箭头从圆心出发，指向手柄左摇杆的偏移位置。同时，取偏移位置的 X Y 偏移量，将 Y 偏移量作为两个电机的共模输入，X 作为差模，发送电机转速指令，实现箭头所指方向基本与船的推进方向类似。

    当基本没有偏移量时，圆中不显式画出箭头，而是仅在原点点出一点。

    - 当用户按下键盘上的 W A S D，那么根据设置中设置的键盘操作强度值，等效地进行设置。

    至于发送指令的时机

- 电磁铁

    电磁铁弹窗仅展示一个按钮，该按钮上的文本为“电磁铁启用”或“电磁铁停用”，按下按钮发送切换命令，没有接到发回响应前停用。

- 警示灯

    警示灯弹窗仅展示两个按钮，按钮上的文本为“警示灯启用”或“警示灯停用”，按下按钮发送切换命令，没有接到发回响应前停用。

    两个按钮并列排列，按钮左方有短文本展示对应警示灯 1 或 2。

当用户不是船的控制者，上述弹窗的操作界面都不可用，UI 呈现半透明。但是接受得到的数据，状态仍然可以显示在进度条/按钮上。

- GNSS

    GNSS 弹窗由地图构成

    地图采用 Leaflet 地图。

    当接收到用户 GNSS 数据，地图聚焦到发来 GNSS 的地理坐标上，在地图中央显示一个定位标，在定位标上方创建一个弹窗显示其简要坐标信息。

    在左侧侧边栏展示一个弹窗，列表的词条是回传的 GNSS JSON 结构中的各项数据，以纵向列表形式展示。

- 摄像头

    摄像头弹窗全部用于展示当前下位机回传视频画面，根据传回的 MediaMTX 拉流地址，在当前弹窗的 WebRTC 界面上执行对应的拉流。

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

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)

app.mount('#app')
```
对于单例模式的初始化，其初始化代码一并加入其中。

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

应当使用 Pinia 储存当前的客户端状态，主要包含存活列表，关注列表，操控状态，最新数据快照，快照历史，日志文段等。

Pinia 仓库的初始化范例如下
```ts
export const useHudStore = defineStore('hud', () => {
    const fps = ref(0)

    function setDebug(info: DebugInfo): void {
        fps.value = info.fps
    }

    return { fps }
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

针对常驻服务的管理普遍采用单例模式，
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
在 MainView 启动后挂载时，自动实例化单例，并在卸载时自动销毁。针对该软件的需求，计划创建多个单例，并采用收发事件方案链接它们。主要包括管理 MQTT 的 MQTT 链接，消息收发，断开和重连服务：MQTTService 等。具体需要你依照将实现的功能整理需要实现的单例。

针对弹窗功能的实现，可以使用 render 新建节点，例如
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
    render(vnode, wrapper);
}
```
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

## UI 风格

主题色的风格为亮色/暗色，取决于用户的设置。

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

