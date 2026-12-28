// Optional glow / bloom post-processing layer (Canvas 2D additive radial gradients).
// Pure deterministic rendering given t and palette; no Math.random or wall clock. MIT.

export const PALETTES = [
  { act: 1, name: 'ice_blue', primary: '#38bdf8', accent: '#7dd3fc', rgb: [56, 189, 248], glow: 0.55 },
  { act: 2, name: 'magenta', primary: '#f43f5e', accent: '#fb7185', rgb: [244, 63, 94], glow: 0.85 },
  { act: 3, name: 'amber_gold', primary: '#f59e0b', accent: '#fbbf24', rgb: [245, 158, 11], glow: 0.65 },
];

export function paletteAt(t) {
  const time = Number(t) || 0;
  if (time < 8.0) return PALETTES[0];
  if (time < 16.0) return PALETTES[1];
  return PALETTES[2];
}

export function hexToRgb(hex) {
  const h = String(hex).replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

/**
 * Apply additive bloom halos using globalCompositeOperation = 'lighter'.
 * Sharp palette switch at t = 8.0s and t = 16.0s via paletteAt(t).
 */
export function applyGlow(ctx, width, height, t, options = {}) {
  const pal = paletteAt(t);
  const intensity = options.glowIntensity ?? pal.glow;
  const [r, g, b] = pal.rgb;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  // Central atmospheric halo
  const cx = width * 0.5, cy = height * 0.5;
  const rad = Math.min(width, height) * (0.62 + 0.12 * (options.energy || 0));
  const grad = ctx.createRadialGradient(cx, cy, rad * 0.05, cx, cy, rad);
  const a0 = Math.min(0.65, 0.28 * intensity + 0.16 * (options.energy || 0));
  grad.addColorStop(0, `rgba(${r},${g},${b},${a0.toFixed(4)})`);
  grad.addColorStop(0.45, `rgba(${r},${g},${b},${(a0 * 0.42).toFixed(4)})`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  // Corner accent halos to guarantee rich non-black coverage and vivid hue
  const corners = [[width * 0.12, height * 0.15], [width * 0.88, height * 0.15],
    [width * 0.12, height * 0.85], [width * 0.88, height * 0.85]];
  for (const [x, y] of corners) {
    const cg = ctx.createRadialGradient(x, y, 4, x, y, Math.min(width, height) * 0.42);
    cg.addColorStop(0, `rgba(${r},${g},${b},${(0.22 * intensity).toFixed(4)})`);
    cg.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = cg;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.restore();
  return pal;
}

export default { applyGlow, paletteAt, PALETTES, hexToRgb };
