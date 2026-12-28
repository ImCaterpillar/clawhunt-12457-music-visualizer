// Deterministic geometric mandala petal polygons. MIT, original #12457.
export function renderGeoMandala(ctx, width, height, t, options = {}) {
  const cx = width / 2, cy = height / 2;
  const maxR = Math.min(width, height) / 2 - 28;
  const phase = options.keyframePhase ? options.keyframePhase(t) : 0;
  const energy = options.energyEnvelope ? options.energyEnvelope(t) : 0.5;
  const color = options.color || '#38bdf8';
  const accent = options.accent || '#7dd3fc';
  const petals = options.petals || 12;
  ctx.save();
  for (let layer = 0; layer < 3; layer++) {
    const dir = layer % 2 === 0 ? 1 : -1;
    const rot = t * (0.22 + layer * 0.11) * dir + phase + layer * 0.26;
    const radius = maxR * (0.82 - layer * 0.2) * (1 + energy * 0.1);
    const petalLen = radius * 0.48;
    const halfW = petalLen * (0.24 + 0.08 * energy);
    ctx.strokeStyle = layer === 1 ? accent : color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.6;
    ctx.globalAlpha = 0.28 - layer * 0.05;
    for (let p = 0; p < petals; p++) {
      const a = rot + (p / petals) * Math.PI * 2;
      const ux = Math.cos(a), uy = Math.sin(a);
      const nx = -uy, ny = ux;
      const baseR = radius * 0.28;
      const tipR = Math.min(maxR * 0.98, baseR + petalLen);
      ctx.beginPath();
      ctx.moveTo(cx + ux * baseR, cy + uy * baseR);
      ctx.quadraticCurveTo(cx + ux * (baseR + petalLen * 0.5) + nx * halfW, cy + uy * (baseR + petalLen * 0.5) + ny * halfW, cx + ux * tipR, cy + uy * tipR);
      ctx.quadraticCurveTo(cx + ux * (baseR + petalLen * 0.5) - nx * halfW, cy + uy * (baseR + petalLen * 0.5) - ny * halfW, cx + ux * baseR, cy + uy * baseR);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 0.85;
      ctx.stroke();
      ctx.globalAlpha = 0.28 - layer * 0.05;
    }
  }
  // Concentric geometric rings
  ctx.globalAlpha = 0.75;
  ctx.strokeStyle = accent;
  for (const rr of [0.22, 0.52, 0.9]) {
    ctx.beginPath();
    ctx.arc(cx, cy, maxR * rr * (1 + 0.03 * energy), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}
export default { renderGeoMandala };
