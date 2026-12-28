// Timeline keyframe editor + parameter persistence. Pure ESM, deterministic. MIT.

export const DEFAULT_KEYFRAMES = [
  { t: 0, phase: 0 },
  { t: 5, phase: 3.2 },
  { t: 8, phase: 6.4 },
  { t: 12, phase: 11.0 },
  { t: 16, phase: 16.0 },
  { t: 20, phase: 20.5 },
];

export const STORAGE_KEY = 'clawhunt12457.viz.params';

export function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, Number(v)));
}

export function sortKeyframes(kfs) {
  return kfs.map((k) => ({ t: clamp(k.t, 0, 20), phase: Number(k.phase) || 0 }))
    .sort((a, b) => a.t - b.t);
}

export function sampleKeyframePhase(t, keyframes, phaseScale = 1) {
  const kfs = keyframes && keyframes.length ? keyframes : DEFAULT_KEYFRAMES;
  const x = clamp(t, 0, 20);
  let i = 0;
  while (i < kfs.length - 2 && x > kfs[i + 1].t) i++;
  const a = kfs[i];
  const b = kfs[Math.min(kfs.length - 1, i + 1)];
  const span = Math.max(1e-6, b.t - a.t);
  const u = clamp((x - a.t) / span, 0, 1);
  const s = u * u * (3 - 2 * u);
  return (a.phase + (b.phase - a.phase) * s) * clamp(phaseScale, 0.5, 2.0);
}

export function createTimelinePanel(root, state, callbacks = {}) {
  root.innerHTML = [
    '<div class="panel-row"><label for="preset">Preset</label>',
    '<select data-testid="preset" id="preset">',
    '<option value="wave">wave</option>',
    '<option value="mandala">mandala</option>',
    '<option value="hybrid">hybrid</option></select></div>',
    '<div class="panel-row"><label for="seek">Seek <span data-testid="time-readout">0.00</span>s</label>',
    '<input type="range" data-testid="seek" id="seek" min="0" max="20" step="0.001" value="0"></div>',
    '<div class="panel-row"><label for="phase-scale">phaseScale <span data-testid="phase-scale-value">1.00</span></label>',
    '<input type="range" data-testid="phase-scale" id="phase-scale" min="0.5" max="2.0" step="0.01" value="1"></div>',
    '<div class="panel-row">',
    '<button type="button" data-testid="add-keyframe" id="add-keyframe">Add Keyframe</button>',
    '<button type="button" data-testid="save-params" id="save-params">Save Params</button>',
    '<button type="button" data-testid="load-params" id="load-params">Load Params</button></div>',
    '<div class="panel-row"><label for="kf-select">Keyframe</label>',
    '<select data-testid="keyframe-select" id="keyframe-select"></select>',
    '<input type="number" data-testid="keyframe-phase" id="keyframe-phase" step="0.1" value="0">',
    '<button type="button" data-testid="update-keyframe" id="update-keyframe">Update</button></div>',
    '<div class="panel-row meta"><span data-testid="bpm-readout" id="bpm-readout">BPM detecting...</span></div>',
    '<div class="panel-row meta"><span data-testid="param-status" id="param-status">ready</span>',
    '<span data-testid="export-status" id="export-status"></span></div>',
  ].join('');
  const $ = (sel) => root.querySelector(sel);
  const presetEl = $('[data-testid="preset"]');
  const seekEl = $('[data-testid="seek"]');
  const scaleEl = $('[data-testid="phase-scale"]');
  const scaleVal = $('[data-testid="phase-scale-value"]');
  const timeVal = $('[data-testid="time-readout"]');
  const statusEl = $('[data-testid="param-status"]');
  const kfSel = $('[data-testid="keyframe-select"]');
  const kfPhase = $('[data-testid="keyframe-phase"]');

  function refreshKfOptions() {
    kfSel.innerHTML = '';
    state.keyframes.forEach((k, i) => {
      const o = document.createElement('option');
      o.value = String(i);
      o.textContent = '#' + i + ' t=' + k.t.toFixed(2) + 's';
      kfSel.appendChild(o);
    });
    const cur = state.keyframes[Number(kfSel.value) || 0];
    kfPhase.value = String(cur ? cur.phase : 0);
  }

  function syncDom() {
    presetEl.value = state.preset;
    seekEl.value = String(state.t);
    scaleEl.value = String(state.phaseScale);
    scaleVal.textContent = state.phaseScale.toFixed(2);
    timeVal.textContent = state.t.toFixed(2);
    refreshKfOptions();
  }

  presetEl.addEventListener('change', () => { state.preset = presetEl.value; callbacks.onChange && callbacks.onChange('preset'); });
  seekEl.addEventListener('input', () => {
    state.t = clamp(parseFloat(seekEl.value), 0, 20);
    timeVal.textContent = state.t.toFixed(2);
    callbacks.onSeek ? callbacks.onSeek(state.t) : (callbacks.onChange && callbacks.onChange('seek'));
  });
  scaleEl.addEventListener('input', () => {
    state.phaseScale = clamp(parseFloat(scaleEl.value), 0.5, 2.0);
    scaleVal.textContent = state.phaseScale.toFixed(2);
    callbacks.onChange && callbacks.onChange('phaseScale');
  });
  $('[data-testid="add-keyframe"]').addEventListener('click', () => {
    const t = Number(state.t.toFixed(3));
    const phase = sampleKeyframePhase(t, state.keyframes, 1) + 1.5;
    state.keyframes = sortKeyframes([...state.keyframes, { t, phase }]);
    refreshKfOptions();
    callbacks.onChange && callbacks.onChange('keyframes');
  });
  kfSel.addEventListener('change', () => {
    const k = state.keyframes[Number(kfSel.value) || 0];
    if (k) kfPhase.value = String(k.phase);
  });
  $('[data-testid="update-keyframe"]').addEventListener('click', () => {
    const idx = Number(kfSel.value) || 0;
    if (state.keyframes[idx]) {
      state.keyframes[idx].phase = Number(kfPhase.value) || 0;
      callbacks.onChange && callbacks.onChange('keyframes');
    }
  });
  const api = { syncDom, root, statusEl, callbacks, state,
    save() {
      const payload = { preset: state.preset, phaseScale: state.phaseScale,
        keyframes: sortKeyframes(state.keyframes), t: state.t };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      statusEl.textContent = 'saved phaseScale=' + payload.phaseScale.toFixed(2);
    },
    load() {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) { statusEl.textContent = 'no saved params'; return false; }
      const p = JSON.parse(raw);
      state.preset = p.preset || 'hybrid';
      state.phaseScale = clamp(p.phaseScale ?? 1, 0.5, 2.0);
      state.keyframes = sortKeyframes(Array.isArray(p.keyframes) && p.keyframes.length ? p.keyframes : DEFAULT_KEYFRAMES);
      syncDom();
      statusEl.textContent = 'loaded phaseScale=' + state.phaseScale.toFixed(2);
      callbacks.onChange && callbacks.onChange('load');
      return true;
    } };
  $('[data-testid="save-params"]').addEventListener('click', () => { api.save(); api.callbacks.onChange && api.callbacks.onChange('save'); });
  $('[data-testid="load-params"]').addEventListener('click', () => { api.load(); });
  return api;
}
