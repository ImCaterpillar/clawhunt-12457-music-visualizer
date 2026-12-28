// Radial spectrum bars + deterministic ring particles. MIT, original #12457.
export function hash(i, seed = 1337) {
  let h = (Math.imul(i + 1, 2654435761) ^ Math.imul(seed + 17, 2246822519)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 3266489917) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const MARGIN = 20;
export const BAR_COUNT = 64;
export const PARTICLE_COUNT = 240;

export function bandWeight(i) {
  const x = i / (BAR_COUNT - 1);
  return 0.45 + 0.55 * Math.cos(x * Math.PI * 0.5) + 0.18 * Math.sin(i * 1.7);
}

export function particlePositions(width, height, t, energy, seed = 12457, pulse = 0) {
  const margin = MARGIN;
  const cx = width / 2, cy = height / 2;
  const maxR = Math.min(width, height) / 2 - margin;
  const baseR = maxR * 0.44;
  const ringR = Math.min(maxR * 0.94, baseR * (1 + 0.12 * energy + pulse * 0.22));
  const out = [];
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const a = (i / PARTICLE_COUNT) * Math.PI * 2 + t * 0.35 + hash(i, seed) * 0.08;
    const jitter = (hash(i, seed + 99) - 0.5) * maxR * 0.28;
    const r = Math.min(maxR * 0.98, Math.max(maxR * 0.35, ringR + jitter + energy * maxR * 0.14 * hash(i, seed + 7)));
    let x = cx + Math.cos(a) * r;
    let y = cy + Math.sin(a) * r;
    x = Math.max(margin, Math.min(width - margin, x));
    y = Math.max(margin, Math.min(height - margin, y));
    out.push({ x, y, r: 1.4 + 2.8 * hash(i, seed + 3) + energy * 1.5 });
  }
  return out;
}

export function renderWaveParticles(ctx, width, height, t, options = {}) {
  const energyFn = options.energyEnvelope || ((tt) => 0.5 + 0.4 * Math.sin(tt * 4));
  const energy = energyFn(t);
  const phase = options.keyframePhase ? options.keyframePhase(t) : 0;
  const pulse = options.pulse || 0;
  const margin = MARGIN;
  const cx = width / 2, cy = height / 2;
  const maxR = Math.min(width, height) / 2 - margin;
  const innerR = maxR * 0.24;
  const color = options.color || '#38bdf8';
  const accent = options.accent || '#7dd3fc';
  const positions = [];

  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < BAR_COUNT; i++) {
    const a = (i / BAR_COUNT) * Math.PI * 2 - Math.PI / 2 + phase * 0.25;
    const local = energy * (0.55 + 0.45 * Math.abs(Math.sin(t * 7.3 + i * 0.61)));
    const len = (maxR * 0.42) * bandWeight(i) * (0.35 + local * 1.25);
    const r1 = innerR;
    const r2 = Math.min(maxR * 0.98, innerR + len);
    ctx.strokeStyle = i % 2 === 0 ? color : accent;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
    ctx.stroke();
    positions.push({ x1: cx + Math.cos(a) * r1, y1: cy + Math.sin(a) * r1, x2: cx + Math.cos(a) * r2, y2: cy + Math.sin(a) * r2 });
  }

  const pts = particlePositions(width, height, t, energy, 12457, pulse);
  ctx.fillStyle = accent;
  for (const p of pts) {
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  if (options.collectStats) options.collectStats({ bars: positions, particles: pts, margin, energy });
  return { bars: positions, particles: pts, energy };
}

export default { renderWaveParticles, particlePositions, hash, MARGIN };
