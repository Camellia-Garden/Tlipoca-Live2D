# Tlipoca Live2D

《犹格索托斯的庭院》特莉波卡的非官方 Live2D 半身模型。女仆装与死神装、双眼与三眼可独立切换。网页预览包含循环待机、3 个基础动作和 19 组小幽灵联动。特莉波卡会在抱起黑猫时贴近它、弯眼浅笑，身边的小幽灵会跟着她的情绪变换表情。

[动作前后对照](production/preview/Expressions-v09-v10.mp4) · [手部近景](production/preview/Hands.png) · [19 组互动图鉴](production/preview/Reactions.jpg) · [面部特写](production/preview/Faces.png) · [双衣装连续换动作 · 60 fps](production/preview/Tlipoca-v10.mp4) · [眼型切换特写](production/preview/Tlipoca-v03.mp4)

![特莉波卡抱着黑猫](production/preview/Tlipoca.png)

**离线预览**　安装 Node.js，将 `live2dcubismcore.min.js` 放入 `production/preview/vendor/`，在 Windows 上双击 [Start-Preview.cmd](production/preview/Start-Preview.cmd)。也可运行 `node production/preview/build-offline.cjs`，再用浏览器打开根目录的 `Tlipoca.html`。

**互动**　点击画面眨单眼。单次动作持续 5.8 至 12 秒。勾选「保持」再选择「她和小幽灵」中的动作，可以保留神态并继续呼吸。连续选择新动作，双手和小幽灵会从当前姿势接着动。点击「收起动作」回到待机。关闭「自主动作」和「跟随」即可只看待机。

**工程**　[基础模型](production/model/Tlipoca_v02.cmo3) · [人物 PSD](production/psd/Tlipoca_v02.psd) · [手臂骨架与手势](production/model/ensemble/Arms.gltf) · [道具与装饰 PSD](production/psd/Tlipoca_Props.psd) · [动作与运行模型](production/model/export) · [网页互动素材](production/model/ensemble)

独立 Cubism Viewer 可打开 `export/Tlipoca.model3.json` 查看基础绑定与动作曲线。完整效果请用网页预览。播放器将 glTF 手臂骨架绑定到 Cubism 肩点，按衣装切换袖子材质，并实时绘制小幽灵的轮廓与表情。女仆装的袖布与花边会跟随前臂和手腕的运动自然垂落、回摆。衣装及眼型参数 `ParamOutfit` 和 `ParamEyeMode` 均使用 0 或 1 切换。

角色与原画来自骨钉工作室的[《犹格索托斯的庭院》](https://store.steampowered.com/app/2194530/)。仓库不含原始参考图和 Cubism Core。
