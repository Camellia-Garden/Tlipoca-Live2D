# Tlipoca Live2D · 特莉波卡

《犹格索托斯的庭院》的非官方 Live2D 半身模型。网页预览包含循环待机与 22 个可选动作。女仆装与死神装、双眼与三眼可以独立切换，当前动作会继续播放。

**[观看双衣装演示 · 60 fps](production/preview/Tlipoca-v20.mp4)**　·　[19 组互动图鉴](production/preview/Reactions.jpg)　·　[面部表情](production/preview/Faces.png)　·　[抱猫与执镰前后对照](production/preview/Gestures-v19-v20.mp4)　·　[抱猫、接镰与放回黑猫慢动作对照](production/preview/Wrists-v19-v20.mp4)　·　[手部近景](production/preview/Hands.png)

![小黑猫从袖口探头，被特莉波卡捧到脸边](production/preview/Kitten.png)

## 本地预览

1. 安装 [Node.js](https://nodejs.org/zh-cn)，下载并解压 [Live2D Cubism SDK for Web](https://www.live2d.com/zh-CHS/sdk/download/web/)。
2. 新建 `production/preview/vendor/` 文件夹，将 SDK 中的 `live2dcubismcore.min.js` 复制进去。
3. 在 Windows 上双击 [Start-Preview.cmd](production/preview/Start-Preview.cmd)，脚本会生成并打开根目录的 `Tlipoca.html`。以后可直接打开这个文件离线体验。

也可以在仓库根目录运行以下命令生成同一份离线页面，无需安装项目依赖。

```sh
node production/preview/build-offline.cjs
```

## 试试这些互动

- 选「抱黑猫」，画面右手摊开掌心，左手从右袖取出小黑猫。等猫爪探出袖口，右手从下方托起猫身，双手一起把它抱到脸边。
- 「执镰」时，右手绕指召出镰刀，左手从下方接住伸出的镰柄，顺势向左下压稳。小幽灵吓得躲在她身后发抖，等镰刀收起才敢探出来松一口气。
- 试试「指尖蝶」和「摸摸头」，看蝴蝶两次停在指尖、小幽灵在掌下眯眼。切到「抚胸」，小幽灵还会学着她把小爪子拢在胸前。
- 22 个动作都在同一个动作栏里。勾选「保持」可以停在动作的关键姿势，呼吸仍会继续。直接选择下一个动作就能连着播放。
- 点击画面让她眨单眼。点击「收起动作」回到待机，关闭「自主动作」和「跟随」就能单独欣赏待机循环。

![小幽灵看到镰刀，受惊后飞到特莉波卡身后](production/preview/Scythe.png)

## 工程文件

| 用途 | 文件 |
| --- | --- |
| 编辑基础模型与分层原画 | [Cubism 工程](production/model/Tlipoca_v02.cmo3) · [人物 PSD](production/psd/Tlipoca_v02.psd) · [道具与表情 PSD](production/psd/Tlipoca_Props.psd) |
| 查看基础绑定与动作曲线 | [运行模型](production/model/export/Tlipoca.model3.json) · [动作文件](production/model/export/motions) |
| 调整网页互动 | [播放器](production/preview/) · [手臂骨架与手势](production/model/ensemble/Arms.gltf) · [表情与动作配置](production/model/ensemble/reactions.json) |

完整效果请用网页预览。Cubism Viewer 可查看基础模型和动作曲线，手指关节、袖摆惯性、精细表情与小幽灵联动由网页播放器实现。

角色与原画来自骨钉工作室的[《犹格索托斯的庭院》](https://store.steampowered.com/app/2194530/)。官方参考原图、Cubism Core 与生成的离线页面均不随仓库分发。
