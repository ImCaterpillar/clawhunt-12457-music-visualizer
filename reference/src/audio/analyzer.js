// Pure ESM onset analyzer (no browser APIs; runs identically in Node and Chrome). MIT.
/**
 * Kick onset detection via 1024-sample short-time log-energy positive flux.
 * For window [p, p+W], dE/dp = x[p+W]^2 - x[p]^2, so during quiet->kick transition
 * positive flux peaks when the leading (right) edge p+W crosses the transient start.
 */
export function analyzeSamples(floatArray, sampleRate = 44100) {
  const n = floatArray.length;
  const win = 1024;
  const hop = 64;
  const fps = 60;
  if (!n || sampleRate <= 0) return { onsets: [], fps };

  // Zero-pad `win` samples before signal start so an attack at t=0 produces a flux peak.
  const pad = win;
  const sq = new Float64Array(n + pad + 1);
  for (let i = 0; i < n; i++) sq[pad + i + 1] = sq[pad + i] + floatArray[i] * floatArray[i];
  const sqAt = (idx) => sq[Math.max(0, Math.min(n + pad, idx + pad))];

  const pos = [], logE = [];
  for (let p = -win; p + win <= n; p += hop) {
    pos.push(p);
    logE.push(Math.log((sqAt(p + win) - sqAt(p)) / win + 1e-12));
  }
  const m = pos.length;
  const flux = new Float64Array(m);
  for (let i = 1; i < m; i++) flux[i] = Math.max(0, logE[i] - logE[i - 1]);

  // Collect local maxima above local-mean * 1.35, then keep strongest peak per cluster
  // (refractory merge < 0.25 s so kick tail / snare never split one beat into two).
  const cands = [];
  const radius = 40; // ~58 ms neighborhood
  for (let i = 0; i < m - 1; i++) {
    let sum = 0, cnt = 0;
    for (let j = Math.max(0, i - radius); j <= Math.min(m - 1, i + radius); j++) {
      if (j !== i) { sum += flux[j]; cnt++; }
    }
    const localMean = cnt ? sum / cnt : 0;
    if (flux[i] > localMean * 1.35 && flux[i] > 0.45 &&
        flux[i] >= flux[i - 1] && flux[i] >= flux[i + 1]) {
      cands.push({ t: (pos[i] + win) / sampleRate, strength: flux[i] });
    }
  }

  const onsets = [];
  for (const c of cands) {
    if (!onsets.length || c.t - onsets[onsets.length - 1].t >= 0.25) {
      onsets.push(c);
    } else {
      const last = onsets[onsets.length - 1];
      if (c.strength > last.strength) { last.t = c.t; last.strength = c.strength; }
    }
  }
  return { onsets: onsets.map((o) => Number(o.t.toFixed(6))), fps };
}
export default { analyzeSamples };
