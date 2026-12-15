# Tlipoca Live2D

《犹格索托斯的庭院》特莉波卡的非官方 Live2D 半身模型。默认女仆装、双眼，可独立切换死神装和三眼。当前为基础版，尚未绑定表情和动作。

![特莉波卡女仆装与眼型切换面板](production/preview/Tlipoca.png)

- **编辑**　用 Cubism Editor 5.3 打开 [模型工程](production/model/Tlipoca_v01.cmo3)，美术源文件见 [分层 PSD](production/psd/Tlipoca_v01.psd)。
- **运行**　将 [export](production/model/export) 整个目录保存在一起，用 Cubism Viewer 打开 `Tlipoca.model3.json`。
- **切换**　`ParamOutfit` 为 0 女仆装、1 死神装，`ParamEyeMode` 为 0 双眼、1 三眼。直接设置端点值，避免中间值叠影。

**离线预览**　安装 Node.js，将 `live2dcubismcore.min.js` 放入 `production/preview/vendor/`。Windows 双击 [Start-Preview.cmd](production/preview/Start-Preview.cmd)，其他系统运行 `node production/preview/build-offline.cjs`。生成后可直接用浏览器打开根目录的 `Tlipoca.html`。更新模型后需重新生成。

**本机服务**　运行 `node production/preview/serve.cjs` 后访问 [本机预览](http://127.0.0.1:18753/)，退出服务后请使用离线版。

角色与原画来自骨钉工作室的[《犹格索托斯的庭院》](https://store.steampowered.com/app/2194530/)。本项目未附原始参考图及 Cubism Core。
