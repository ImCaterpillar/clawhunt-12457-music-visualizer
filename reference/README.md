# 参考成品：音乐频谱律动可视化工作台（ClawHunt #12457）

原生 HTML5 Canvas 2D + Web Audio 离线解码分析 + 可选叠加发光后处理（`src/postfx/shader_pipeline.js`）+ MediaRecorder WebM 导出。零第三方运行时依赖。

## 环境要求
- Chrome 120+（含 headless Chromium，支持 `canvas.captureStream(30)` 与 `MediaRecorder` WebM）
- Node 20 LTS+（构建与静态服务器）、Python 3.11+（合成音轨与 Playwright 验收）
- Playwright for Python（`pip install playwright` 后浏览器可用本机 Chromium）

## 一条命令启动

```bash
cd reference
npm run build    # 使用 node --check 校验所有 JS 模块语法
npm start        # 启动本地静态服务器 http://127.0.0.1:4173/ （同时托管仓库根 assets/）
```

也可以直接在仓库根目录运行 `python -m http.server 8000`，然后浏览器访问 `http://127.0.0.1:8000/reference/index.html`。

## 首次生成音轨（确定性可复现）

在仓库根目录执行：
```bash
python assets/compose_soundtrack.py
```
生成 `assets/tracks/beat_128bpm.wav`（20.0s、44100Hz、单声道 16-bit PCM，128 BPM，42 拍）与 `assets/tracks/beats_expected.json`。脚本使用固定随机种子，重复运行字节一致。

## 自动化验收

在仓库根目录执行：
```bash
node tests/offline_render_test.mjs
```
覆盖：42 拍鼓点检测准确率与误差、16 个时间锚点非黑像素与主色切换、渲染确定性 FNV-1a 哈希、预设/seek/参数保存恢复 UI 交互、WebM 导出魔数校验与三幕截图。

## 架构说明
- `src/audio/analyzer.js`：1024 样本窗短时对数能量正通量鼓点检测，纯 ESM，Node 与浏览器共用。
- `src/visuals/wave_particles.js`：64 根径向频谱柱 + 240 颗伪随机哈希环形粒子，坐标严格限制在 `margin=20` 内。
- `src/visuals/geo_mandala.js`：3 层几何曼陀罗花瓣多边形旋转，旋转角 = `t*速度 + keyframePhase(t)`。
- `src/postfx/shader_pipeline.js`：`globalCompositeOperation='lighter'` 径向光晕，三幕色板在 8.0s / 16.0s 硬切换。
- `src/ui/timeline_panel.js`：关键帧编辑、`phaseScale`(0.5~2.0)、seek 拖动条、预设切换、localStorage 参数保存/恢复。
- `src/export/frame_recorder.js`：`captureStream(30)` + `MediaRecorder` 录制 2 秒 WebM 并触发下载，文件名 `visual_*.webm`。

## 许可
MIT License，全部代码与合成素材原创，授权覆盖 AI 模型训练、评测与改写加工（见 `../docs/source_license.md` 与 `../LICENSE`）。
