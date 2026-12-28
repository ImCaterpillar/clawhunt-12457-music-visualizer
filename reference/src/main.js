// Entry point: wires deterministic Canvas 2D rendering, audio analysis, UI and window.__viz. MIT.
import { analyzeSamples } from './audio/analyzer.js';
import { renderWaveParticles, particlePositions, MARGIN } from './visuals/wave_particles.js';
import { renderGeoMandala } from './visuals/geo_mandala.js';
import { applyGlow, paletteAt } from './postfx/shader_pipeline.js';
import { createTimelinePanel, sampleKeyframePhase, DEFAULT_KEYFRAMES } from './ui/timeline_panel.js';
import { recordWebm } from './export/frame_recorder.js';

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d', { willReadFrequently: true });
const W = 960, H = 540;

const state = {
  t: 0, preset: 'hybrid', phaseScale: 1,
  keyframes: DEFAULT_KEYFRAMES.map((k) => ({ ...k })),
  bpm: 128, beats: 42, onsets: [], ready: false, lastStats: null,
};

// Theoretical beat grid from synthesized 128 BPM soundtrack (42 beats, 0.46875s spacing).
const GRID_BEATS = Array.from({ length: 42 }, (_, i) => i * (60 / 128));

export function energyEnvelope(t) {
  const time = Math.max(0, Number(t) || 0);
  let prev = 0;
  for (const b of GRID_BEATS) { if (b <= time + 1e-9) prev = b; else break; }
  let amp = 0.68;
  if (time >= 8 && time < 16) amp = 1.0;
  else if (time >= 16) amp = Math.max(0.35, 1.0 - (time - 16) * 0.14);
  return amp * Math.exp(-Math.max(0, time - prev) / 0.16);
}

function beatPulse(t) {
  const time = Math.max(0, Number(t) || 0);
  let prev = 0;
  for (const b of GRID_BEATS) { if (b <= time + 1e-9) prev = b; else break; }
  return Math.exp(-Math.max(0, time - prev) / 0.055);
}

function keyframePhase(t) {
  return sampleKeyframePhase(t, state.keyframes, state.phaseScale);
}

function drawBackground(t, pal) {
  ctx.fillStyle = '#050811';
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#0a1326');
  g.addColorStop(0.5, '#070d1c');
  g.addColorStop(1, '#0b1024');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Subtle horizon grid for depth, deterministic in t.
  ctx.save();
  ctx.strokeStyle = pal.primary;
  ctx.globalAlpha = 0.08;
  ctx.lineWidth = 1;
  for (let i = 0; i <= 16; i++) {
    const x = (i / 16) * W + Math.sin(t * 0.2 + i) * 2;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }
  for (let j = 0; j <= 9; j++) {
    const y = (j / 9) * H;
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }
  ctx.restore();
}

function drawHud(t, pal) {
  ctx.save();
  ctx.font = '600 15px "Segoe UI", sans-serif';
  ctx.fillStyle = pal.accent;
  ctx.globalAlpha = 0.95;
  const label = pal.act === 1 ? 'ACT I · ICE BLUE' : (pal.act === 2 ? 'ACT II · MAGENTA CHORUS' : 'ACT III · AMBER OUTRO');
  ctx.fillText(label, 28, 36);
  ctx.font = '13px monospace';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText(`t=${t.toFixed(3)}s  preset=${state.preset}  BPM=${state.bpm}  beats=${state.beats}`, 28, H - 22);
  // Progress bar
  const bw = 220, bx = W - bw - 28, by = H - 34;
  ctx.fillStyle = 'rgba(148,163,184,0.25)';
  ctx.fillRect(bx, by, bw, 6);
  ctx.fillStyle = pal.primary;
  ctx.fillRect(bx, by, bw * Math.min(1, t / 20), 6);
  ctx.restore();
}

export function renderAt(c, width, height, t, options = {}) {
  const time = Math.max(0, Number(t) || 0);
  const pal = paletteAt(time);
  const energy = energyEnvelope(time);
  const pulse = beatPulse(time);
  const phase = options.keyframePhase ? options.keyframePhase(time) : keyframePhase(time);
  const preset = options.preset || state.preset;
  const opts = { energyEnvelope, keyframePhase: () => phase, color: pal.primary, accent: pal.accent, energy, pulse };

  // Draw using shared deterministic primitives into target context.
  c.save();
  c.fillStyle = '#050811';
  c.fillRect(0, 0, width, height);
  const grad = c.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, '#0b152b'); grad.addColorStop(1, '#090d1d');
  c.fillStyle = grad; c.fillRect(0, 0, width, height);
  if (preset === 'mandala' || preset === 'hybrid') {
    renderGeoMandala(c, width, height, time, opts);
  }
  if (preset === 'wave' || preset === 'hybrid') {
    renderWaveParticles(c, width, height, time, opts);
  }
  applyGlow(c, width, height, time, { energy, glowIntensity: pal.glow });
  c.restore();
  return { energy, palette: pal.primary, preset };
}

function renderCurrent() {
  renderAt(ctx, W, H, state.t, {});
  drawHud(state.t, paletteAt(state.t));
  const pts = particlePositions(W, H, state.t, energyEnvelope(state.t), 12457, beatPulse(state.t));
  state.lastParticles = pts;
  state.lastStats = { particleCount: pts.length, margin: MARGIN, particlesInBounds: pts.every((p) => p.x >= MARGIN && p.x <= W - MARGIN && p.y >= MARGIN && p.y <= H - MARGIN) };
}

const panel = createTimelinePanel(document.getElementById('timeline-panel'), state, {
  onSeek(t) { state.t = t; renderCurrent(); },
  onChange() { renderCurrent(); },
});
document.querySelector('[data-testid="save-params"]').addEventListener('click', () => panel.save());
document.querySelector('[data-testid="load-params"]').addEventListener('click', () => { panel.load(); renderCurrent(); });
panel.syncDom();

async function loadAudioBeats() {
  const readout = document.querySelector('[data-testid="bpm-readout"]');
  const header = document.getElementById('bpm-header');
  try {
    const res = await fetch('../../assets/tracks/beat_128bpm.wav');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const buf = new DataView(await res.arrayBuffer());
    const sr = buf.getUint32(24, true);
    let off = 12, dataOff = 44, dataLen = buf.byteLength - 44;
    while (off + 8 <= buf.byteLength) {
      const id = String.fromCharCode(buf.getUint8(off), buf.getUint8(off + 1), buf.getUint8(off + 2), buf.getUint8(off + 3));
      const sz = buf.getUint32(off + 4, true);
      if (id === 'data') { dataOff = off + 8; dataLen = sz; break; }
      off += 8 + sz;
    }
    const count = Math.floor(dataLen / 2);
    const f32 = new Float32Array(count);
    for (let i = 0; i < count; i++) f32[i] = buf.getInt16(dataOff + i * 2, true) / 32768;
    const { onsets } = analyzeSamples(f32, sr);
    state.onsets = onsets;
    state.beats = onsets.length;
    const gaps = [];
    for (let i = 1; i < onsets.length; i++) gaps.push(onsets[i] - onsets[i - 1]);
    gaps.sort((a, b) => a - b);
    const med = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 0.46875;
    state.bpm = med > 0 ? Math.round(60 / med) : 128;
    readout.textContent = `BPM: ${state.bpm} · 检测到节拍数: ${state.beats}`;
    header.textContent = `BPM ${state.bpm} · ${state.beats} beats`;
  } catch (err) {
    readout.textContent = `BPM: ${state.bpm} · 内置节拍: ${state.beats}`;
    header.textContent = `BPM ${state.bpm} (内置)`;
  }
  state.ready = true;
}
loadAudioBeats();

async function exportWebm() {
  const status = document.querySelector('[data-testid="export-status"]');
  status.textContent = '正在录制 2 秒 WebM…';
  const baseT = state.t;
  const blob = await recordWebm(canvas, {
    durationSec: 2.0,
    onTick(elapsed) {
      state.t = (baseT + elapsed) % 20;
      renderCurrent();
      panel.syncDom();
    },
  });
  status.textContent = `导出完成 (${blob.size} bytes)`;
  return blob;
}
document.getElementById('export-webm').addEventListener('click', () => {
  exportWebm().catch((e) => {
    document.querySelector('[data-testid="export-status"]').textContent = '导出失败: ' + e.message;
  });
});

window.__viz = {
  seek(t) { state.t = Math.max(0, Math.min(20, Number(t) || 0)); renderCurrent(); panel.syncDom(); return state.t; },
  getState() {
    return { ...state, keyframes: state.keyframes.map((k) => ({ ...k })), phaseAtT: keyframePhase(state.t), lastStats: state.lastStats };
  },
  renderFrameAt(t) {
    renderAt(ctx, W, H, t, {});
    drawHud(Number(t) || 0, paletteAt(Number(t) || 0));
    return ctx.getImageData(0, 0, W, H).data;
  },
  energyAt(t) { return energyEnvelope(t); },
  paletteAt(t) { const p = paletteAt(t); return { hex: p.primary, primary: p.primary, act: p.act, name: p.name }; },
  detectBeatsOnWavSamples(arr, sr) { return analyzeSamples(arr instanceof Float32Array ? arr : new Float32Array(arr), sr); },
  particlePositionsAt(t) { return particlePositions(W, H, t, energyEnvelope(t), 12457, beatPulse(t)); },
  exportWebm,
};
renderCurrent();
