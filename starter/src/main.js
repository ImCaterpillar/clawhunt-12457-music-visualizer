// Starter skeleton for ClawHunt #12457 music visualizer. MIT License.
import { AudioEngine } from './audio_engine.js';

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const seek = document.getElementById('seek');
const bpmReadout = document.getElementById('bpm-readout');

const state = { t: 0, bpm: 128, playing: false };
const engine = new AudioEngine();

async function boot() {
  try {
    const res = await fetch('../../assets/tracks/beat_128bpm.wav');
    const buf = await res.arrayBuffer();
    const info = engine.loadWavBuffer(buf);
    bpmReadout.textContent = `BPM ${state.bpm} | beats ${info.beatCount}`;
  } catch (err) {
    bpmReadout.textContent = 'Audio load failed';
  }
  draw(state.t);
}

function draw(t) {
  ctx.fillStyle = '#050811';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(canvas.width / 2, canvas.height / 2, 80 + 20 * Math.sin(t * 13.4), 0, Math.PI * 2);
  ctx.stroke();
}

seek.addEventListener('input', () => {
  state.t = Number(seek.value);
  draw(state.t);
});

document.getElementById('play').addEventListener('click', () => {
  state.playing = !state.playing;
});

window.__starter = { state, draw };
boot();
