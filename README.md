# Tlipoca Live2D · 特莉波卡

《犹格索托斯的庭院》的非官方 Live2D 半身模型。网页预览包含循环待机、3 个基础动作和 19 组小幽灵互动。女仆装与死神装、双眼与三眼可以独立切换，当前动作会继续播放。

**[观看双衣装演示 · 60 fps](production/preview/Tlipoca-v11.mp4)**　·　[19 组互动图鉴](production/preview/Reactions.jpg)　·　[面部表情](production/preview/Faces.png)　·　[表情前后对照](production/preview/Expressions-v10-v11.mp4)　·　[手部近景](production/preview/Hands.png)

![女仆装特莉波卡的三种神态，从左到右为气鼓鼓、害羞和抱黑猫](production/preview/Portraits.png)

## 本地预览

1. 安装 [Node.js](https://nodejs.org/zh-cn)，下载并解压 [Live2D Cubism SDK for Web](https://www.live2d.com/zh-CHS/sdk/download/web/)。
2. 新建 `production/preview/vendor/` 文件夹，将 SDK 中的 `live2dcubismcore.min.js` 复制进去。
3. 在 Windows 上双击 [Start-Preview.cmd](production/preview/Start-Preview.cmd)，脚本会生成并打开根目录的 `Tlipoca.html`。以后可直接打开这个文件离线体验。

也可以在仓库根目录运行以下命令生成同一份离线页面，无需安装项目依赖。

```sh
node production/preview/build-offline.cjs
```

## 试试这些互动

- 勾选「保持」，选择「抱黑猫」，再切到「面部」看她的笑眼。保持姿势时呼吸仍会继续。
- 依次点选「抱紧」「气鼓鼓」「贴贴」，看她把小幽灵从胸前举到嘴边。选择「害羞」，她会捏住幽灵的尾巴，悄悄移开视线。
- 点击画面让她眨单眼。点击「收起动作」回到待机，关闭「自主动作」和「跟随」就能单独欣赏待机循环。

## 工程文件

| 用途 | 文件 |
| --- | --- |
| 编辑基础模型与分层原画 | [Cubism 工程](production/model/Tlipoca_v02.cmo3) · [人物 PSD](production/psd/Tlipoca_v02.psd) · [道具与表情 PSD](production/psd/Tlipoca_Props.psd) |
| 查看基础绑定与动作曲线 | [运行模型](production/model/export/Tlipoca.model3.json) · [动作文件](production/model/export/motions) |
| 调整网页互动 | [播放器](production/preview/) · [手臂骨架与手势](production/model/ensemble/Arms.gltf) · [表情与动作配置](production/model/ensemble/reactions.json) |

完整效果请用网页预览。Cubism Viewer 可查看基础模型和动作曲线，手指关节、袖摆惯性、精细表情与小幽灵联动由网页播放器实现。

角色与原画来自骨钉工作室的[《犹格索托斯的庭院》](https://store.steampowered.com/app/2194530/)。官方参考原图、Cubism Core 与生成的离线页面均不随仓库分发。
