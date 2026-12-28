# ClawHunt #12457 - Music Visualizer (Visual Coding, Hard)

Original music-driven spectrum & particle visualizer workbench (Canvas 2D + offline PCM onset analysis + MediaRecorder WebM export).

## Contents
- `request/` - two-round creative brief and three-act story arc (`creative_brief.md`, `story_arc.json`)
- `assets/` - deterministic stdlib synthesizer `compose_soundtrack.py`, generated `tracks/beat_128bpm.wav` (20s, 44.1kHz mono 16-bit PCM, 128 BPM, 42 beats) and `tracks/beats_expected.json`
- `starter/` - runnable starter skeleton (`index.html`, `src/main.js`, `src/audio_engine.js`)
- `reference/` - complete reference implementation (`index.html`, `src/...`, `README.md`, `package.json`, `build.mjs`, `server.mjs`)
- `rubric/` - 30 binary assertions (`rubric.json`: 10 visual / 10 functional / 10 quantitative) and 16 timing anchors (`timing_map.md`)
- `tests/` - real automated verification (`offline_render_test.mjs` + Playwright `_vid_pw.py`)
- `docs/source_license.md`, `LICENSE` - MIT license covering AI training, evaluation and modification
- `evidence/` - screenshots and clean-environment run logs

## Verify
Requires Python 3.10+ (with `playwright` installed) and Node 20+.

```
python assets/compose_soundtrack.py
node tests/offline_render_test.mjs
```

## Run Reference App
```
cd reference
npm start
# open http://127.0.0.1:8123/reference/index.html
```