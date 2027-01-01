# Tlipoca Live2D · 特莉波卡

《犹格索托斯的庭院》特莉波卡的非官方 Live2D 女仆装半身模型。在月夜庭院中，她会呼吸、眨眼、跟随视线，小幽灵会跟着她的动作变换神情。可选 22 个动作，双眼和三眼可以随时平滑切换。

**[待机呼吸演示 · 32 秒 · 60 fps](production/preview/Tlipoca-v24.mp4)**　·　[呼吸与视线跟随对比](production/preview/Breath-v23-v24.mp4)　·　[19 组互动图鉴](production/preview/Reactions.jpg)　·　[面部表情](production/preview/Faces.png)

![特莉波卡与小幽灵在月夜庭院中待机，右侧为动作和视图面板](production/preview/Tlipoca.png)

## 本地预览

1. 安装 [Node.js](https://nodejs.org/zh-cn)，下载并解压 [Live2D Cubism SDK for Web](https://www.live2d.com/zh-CHS/sdk/download/web/)。
2. 新建 `production/preview/vendor/` 文件夹，将 SDK 中的 `live2dcubismcore.min.js` 复制进去。
3. 在 Windows 上双击 [Start-Preview.cmd](production/preview/Start-Preview.cmd)，脚本会生成并打开根目录的 `Tlipoca.html`。以后可直接打开这个文件离线体验。

也可以在仓库根目录运行以下命令生成同一份离线页面，无需安装项目依赖。

```sh
node production/preview/build-offline.cjs
```

## 预览操作

- 关闭「自主动作」和「视线跟随」，可以单独欣赏 32 秒的待机循环。吸气时领结轻轻抬起，双臂自然下垂，指尖和袖口只跟着微动。
- 开启「视线跟随」后，在人物附近移动鼠标。她会先抬眼，头和肩膀稍后跟上，移开鼠标就会慢慢回正。
- 在动作面板上选择动作。开启「保持动作」会停在关键姿势，呼吸继续。左下角的回转箭头让她收起动作，暂停键可定格整幅画面。
- 点击人物让她眨单眼。画面右上角可以隐藏面板或进入全屏，按 Esc 可恢复面板。

## 试试这些互动

- 选「抱黑猫」，画面右手摊开掌心，左手从右袖取出小黑猫。等猫爪探出袖口，右手从下方托起猫身，双手一起把它抱到脸边。
- 「执镰」时，右手绕指召出镰刀，左手从下方接住伸出的镰柄，顺势向左下压稳。小幽灵吓得躲在她身后发抖，等镰刀收起才敢探出来松一口气。
- 试试「指尖蝶」和「摸摸头」，看蝴蝶两次停在指尖、小幽灵在掌下眯眼。切到「抚胸」，小幽灵还会学着她把小爪子拢在胸前。

[抱黑猫分镜](production/preview/Kitten.png)　·　[执镰分镜](production/preview/Scythe.png)　·　[手腕与袖口对比](production/preview/Hands.png)

v22 动作回放　[抱猫与执镰](production/preview/Tlipoca-v22.mp4)　·　[全部 22 个动作慢放](production/preview/MotionReview-v22.mp4)

## 工程文件

| 用途 | 文件 |
| --- | --- |
| 编辑基础模型与分层原画 | [Cubism 工程](production/model/Tlipoca_v02.cmo3) · [人物 PSD](production/psd/Tlipoca_v02.psd) · [道具与表情 PSD](production/psd/Tlipoca_Props.psd) |
| 查看基础绑定与动作曲线 | [运行模型](production/model/export/Tlipoca.model3.json) · [动作文件](production/model/export/motions) |
| 调整网页互动 | [播放器](production/preview/) · [手臂骨架与手势](production/model/ensemble/Arms.gltf) · [表情与动作配置](production/model/ensemble/reactions.json) |

完整效果请用网页预览。Cubism Viewer 可查看基础模型和动作曲线，呼吸时肩胸与发卷的联动、手指关节、袖摆惯性、精细表情与小幽灵反应由网页播放器实现。

角色与原画来自骨钉工作室的[《犹格索托斯的庭院》](https://store.steampowered.com/app/2194530/)。月夜庭院背景由 AI 生成。官方参考原图、Cubism Core 与生成的离线页面均不随仓库分发。
