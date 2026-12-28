// Starter audio helper skeleton (WAV parsing + placeholder onset hook). MIT License.

export class AudioEngine {
  constructor() {
    this.sampleRate = 44100;
    this.samples = new Float32Array(0);
    this.onsets = [];
  }

  loadWavBuffer(arrayBuffer) {
    const dv = new DataView(arrayBuffer);
    let offset = 12;
    let fmt = null;
    let dataOffset = 44, dataSize = 0;
    while (offset + 8 <= dv.byteLength) {
      const id = String.fromCharCode(dv.getUint8(offset), dv.getUint8(offset + 1), dv.getUint8(offset + 2), dv.getUint8(offset + 3));
      const size = dv.getUint32(offset + 4, true);
      if (id === 'fmt ') fmt = { channels: dv.getUint16(offset + 10, true), sampleRate: dv.getUint32(offset + 12, true), bits: dv.getUint16(offset + 22, true) };
      if (id === 'data') { dataOffset = offset + 8; dataSize = size; break; }
      offset += 8 + size + (size % 2);
    }
    if (!fmt || fmt.bits !== 16) throw new Error('Expected 16-bit PCM WAV');
    this.sampleRate = fmt.sampleRate;
    const count = Math.floor(dataSize / (2 * fmt.channels));
    this.samples = new Float32Array(count);
    for (let i = 0; i < count; i++) this.samples[i] = dv.getInt16(dataOffset + i * 2 * fmt.channels, true) / 32768;
    this.onsets = this.detectOnsets();
    return { sampleRate: this.sampleRate, beatCount: this.onsets.length };
  }

  // TODO(candidate): replace with local-mean*1.35 positive log-energy flux peak picking.
  detectOnsets() {
    const win = 1024, hop = 512, out = [];
    for (let p = 0; p + win < this.samples.length; p += hop) {
      let e = 0;
      for (let i = p; i < p + win; i++) e += this.samples[i] * this.samples[i];
      if (e / win > 0.05 && (!out.length || (p / this.sampleRate) - out[out.length - 1] > 0.25)) {
        out.push(p / this.sampleRate);
      }
    }
    return out;
  }
}

export default AudioEngine;
