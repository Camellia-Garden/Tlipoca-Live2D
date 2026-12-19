# Tlipoca Live2D

《犹格索托斯的庭院》特莉波卡的非官方 Live2D 半身模型。默认女仆装、双眼。可以在呼吸、眨眼和动作中独立切换死神装或三眼。

[观看 21 秒实机演示](production/preview/Tlipoca-v03.mp4) · [Cubism 5.3 工程](production/model/Tlipoca_v02.cmo3) · [分层 PSD](production/psd/Tlipoca_v02.psd) · [模型与动作](production/model/export)

![特莉波卡的衣装、眼型和动作预览](production/preview/Tlipoca.png)

**离线预览**　安装 Node.js，将 `live2dcubismcore.min.js` 放入 `production/preview/vendor/`，在 Windows 上双击 [Start-Preview.cmd](production/preview/Start-Preview.cmd)。也可运行 `node production/preview/build-offline.cjs`，打开根目录生成的 `Tlipoca.html`。

**互动**　点击画面眨单眼，或选择歪头听、四处看。关闭“自主动作”和“跟随”即可只看循环待机。切到三眼时，下眼睑会逐渐睁开，切回双眼时收拢。眼型过渡、三眼高光、视线跟随和半闭眼细节由网页绘制。

**Cubism**　保留整个 [export 目录](production/model/export)，在 Viewer 中打开 `Tlipoca.model3.json`。播放 `Idle` 查看待机。`ParamOutfit` 的 0 和 1 对应女仆装和死神装，`ParamEyeMode` 的 0 和 1 对应双眼和三眼。切换时直接使用端点值。

角色与原画来自骨钉工作室的[《犹格索托斯的庭院》](https://store.steampowered.com/app/2194530/)。仓库不含原始参考图和 Cubism Core。
