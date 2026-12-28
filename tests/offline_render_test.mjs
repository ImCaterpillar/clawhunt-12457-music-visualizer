// Offline end-to-end verifier for ClawHunt #12457. Exits 0 only when every assertion passes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0;
function check(cond, label, detail = '') {
  if (!cond) { console.error(`FAIL: ${label} ${detail}`); process.exit(1); }
  passed++;
  console.log(`PASS [${passed}] ${label}${detail ? ' - ' + detail : ''}`);
}

function decodeWav(file) {
  const b = fs.readFileSync(file);
  let off = 12, fmt = null, dataOff = 44, dataSize = b.length - 44;
  while (off + 8 <= b.length) {
    const id = b.toString('ascii', off, off + 4);
    const sz = b.readUInt32LE(off + 4);
    if (id === 'fmt ') fmt = { channels: b.readUInt16LE(off + 10), sr: b.readUInt32LE(off + 12), bits: b.readUInt16LE(off + 22) };
    if (id === 'data') { dataOff = off + 8; dataSize = sz; break; }
    off += 8 + sz + (sz & 1);
  }
  const n = Math.floor(dataSize / (2 * fmt.channels));
  const arr = new Float32Array(n);
  for (let i = 0; i < n; i++) arr[i] = b.readInt16LE(dataOff + i * fmt.channels * 2) / 32768;
  return { arr, fmt };
}

// 1) Node-side real onset analysis on the synthesized WAV.
const { arr, fmt } = decodeWav(path.join(ROOT, 'assets/tracks/beat_128bpm.wav'));
check(fmt.sr === 44100 && fmt.channels === 1 && fmt.bits === 16 && Math.abs(arr.length / fmt.sr - 20) < 1e-6,
  'WAV format 20.0s / 44100Hz / mono / 16-bit PCM', `${(arr.length / fmt.sr).toFixed(4)}s`);

const { analyzeSamples } = await import(pathToFileURL(path.join(ROOT, 'reference/src/audio/analyzer.js')).href);
const det = analyzeSamples(arr, fmt.sr);
const exp = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/tracks/beats_expected.json'), 'utf8'));
check(exp.bpm === 128 && exp.beat_times.length === 42 && exp.duration === 20.0, 'beats_expected.json 128 BPM / 42 beats');

let matched = 0, errSum = 0;
for (const bt of exp.beat_times) {
  let best = Infinity;
  for (const o of det.onsets) best = Math.min(best, Math.abs(o - bt));
  if (best <= 0.0167) { matched++; errSum += best; }
}
const rate = matched / exp.beat_times.length;
const mae = errSum / Math.max(1, matched);
check(rate >= 0.95, `Kick detection recall >= 95%`, `${matched}/${exp.beat_times.length} = ${(rate * 100).toFixed(2)}%`);
check(mae <= 0.0167, `Mean absolute beat error <= 16.7ms`, `${(mae * 1000).toFixed(3)}ms`);
let minGap = Infinity;
for (let i = 1; i < det.onsets.length; i++) minGap = Math.min(minGap, det.onsets[i] - det.onsets[i - 1]);
check(minGap >= 0.25, 'Refractory merging: min onset gap >= 0.25s', `${minGap.toFixed(4)}s`);

// 2) Spawn real headless Chromium Playwright verification.
const r = spawnSync('python', ['tests/_vid_pw.py'], {
  cwd: ROOT, encoding: 'utf-8', timeout: 180000,
  env: { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8', PYTHONDONTWRITEBYTECODE: '1' },
  creationflags: 0x08000000,
});
if (r.status !== 0) {
  console.error('Python Playwright script failed, exit =', r.status);
  console.error(r.stdout || '');
  console.error(r.stderr || '');
  process.exit(1);
}
const line = (r.stdout || '').split(/\r?\n/).find((l) => l.startsWith('RESULT_JSON:'));
check(!!line, 'Playwright _vid_pw.py completed and emitted RESULT_JSON');
const res = JSON.parse(line.slice('RESULT_JSON:'.length));
check(res.anchors.length === 16 && res.anchors.every((a) => a.ratio > 0.10), '16 anchors non-black pixel ratio > 10%', `min=${Math.min(...res.anchors.map((a) => a.ratio)).toFixed(3)}`);
check(res.anchors.every((a) => a.inBounds && a.count === 240), 'All 240 particles within margin=20 at all 16 anchors');
check(res.redRatioAct2 > res.redRatioAct1 + 0.06, '8.0s act2 magenta/red dominance significantly higher than act1', `redRatio ${res.redRatioAct1} -> ${res.redRatioAct2}`);
check(Object.values(res.determinismRuns).every((v) => v === 1), 'Deterministic render: 3 times x 20 runs FNV-1a hash 100% identical');
check(Math.abs(res.phaseScaleRestored - 1.75) < 1e-9, 'UI preset/seek/save/load restores phaseScale identically', `phaseScale=${res.phaseScaleRestored}`);
check(res.webm.bytes > 1000 && res.webm.magic === '1a45dfa3', 'WebM download >1000 bytes with EBML magic 1a45dfa3', `${res.webm.name} (${res.webm.bytes} bytes)`);
check(res.consoleErrors.length === 0, 'Zero console.error during entire browser session');
for (const f of ['act1.png', 'act2.png', 'act3.png']) {
  const p = path.join(ROOT, 'evidence/screenshots', f);
  check(fs.existsSync(p) && fs.statSync(p).size > 10000, `Screenshot saved: evidence/screenshots/${f}`, `${fs.existsSync(p) ? fs.statSync(p).size : 0} bytes`);
}
console.log(`TOTAL PASS: ${passed}/${passed} checks passed (exit 0)`);
