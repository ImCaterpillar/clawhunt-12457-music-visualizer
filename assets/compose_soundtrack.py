#!/usr/bin/env python3
"""Deterministic 128 BPM 20s soundtrack synthesizer (stdlib only, MIT).
Outputs byte-identical assets/tracks/beat_128bpm.wav and beats_expected.json.
"""
import json, math, random, struct, wave
from pathlib import Path

SR, DURATION, BPM = 44100, 20.0, 128
BEAT_SEC = 60.0 / BPM  # 0.46875 s
N = int(SR * DURATION)
TRACKS = Path(__file__).resolve().parent / "tracks"
# 42 beats from 0.0s to 19.6875s (0, 1, ..., 40 grid slots plus the 42-slot endpoint 19.6875s).
BEAT_TIMES = [round(i * BEAT_SEC, 6) for i in range(41)] + [19.6875]
ANCHORS = [0.0, 1.875, 4.0, 7.5, 8.0, 9.375, 11.0, 12.1875, 14.0, 15.5, 16.0, 17.0, 18.0, 19.0, 19.6875, 19.95]
PALETTES = [
    {"act": 1, "name": "ice_blue", "start": 0.0, "end": 8.0, "primary": "#38bdf8", "accent": "#7dd3fc"},
    {"act": 2, "name": "magenta", "start": 8.0, "end": 16.0, "primary": "#f43f5e", "accent": "#fb7185"},
    {"act": 3, "name": "amber_gold", "start": 16.0, "end": 20.0, "primary": "#f59e0b", "accent": "#fbbf24"},
]


def act_amp(t):
    if t < 8.0:
        return 0.7
    if t < 16.0:
        return 1.0
    return max(0.25, 1.0 - (t - 16.0) * 0.16)


def energy_envelope(t):
    prev = 0.0
    for b in BEAT_TIMES:
        if b <= t + 1e-9:
            prev = b
        else:
            break
    return round(act_amp(t) * math.exp(-max(0.0, t - prev) / 0.15), 6)


def synth():
    buf = [0.0] * N
    rng = random.Random(2026128)
    noise = [rng.uniform(-1.0, 1.0) for _ in range(SR)]
    two_pi, exp, sin = 2.0 * math.pi, math.exp, math.sin
    # Smooth continuous harmonic pad (slow attack, steady floor, no sharp transients).
    for n in range(N):
        t = n / SR
        fade = min(1.0, t / 1.2)
        buf[n] = 0.015 * fade * (sin(two_pi * 130.81 * t) + 0.5 * sin(two_pi * 196.0 * t))
    arp_notes = [261.63, 329.63, 392.00, 493.88, 440.00, 523.25, 659.25, 523.25]
    bass_notes = [65.41, 65.41, 73.42, 82.41, 65.41, 98.00, 87.31, 73.42]
    for idx, bt in enumerate(BEAT_TIMES):
        s0 = int(round(bt * SR))
        kamp = 0.66 if bt < 8.0 else (1.0 if bt < 16.0 else 0.86 * (1.0 - 0.58 * (bt - 16.0) / 4.0))
        # Kick: sharp 0.8 ms attack, pitch sweep 160->46 Hz, fast decay -> dominant broadband flux.
        klen, phase = int(0.20 * SR), 0.0
        for i in range(klen):
            if s0 + i >= N:
                break
            t = i / SR
            f = 46.0 + 120.0 * exp(-t * 48.0)
            phase += two_pi * f / SR
            buf[s0 + i] += kamp * 0.95 * sin(phase) * exp(-t * 24.0) * min(1.0, t / 0.0008)
        # Act 1 quarter-note arpeggio (gentle 30 ms attack so flux stays below kick threshold).
        if bt < 8.0:
            freq, plen = arp_notes[idx % len(arp_notes)], int(0.28 * SR)
            for i in range(plen):
                if s0 + i >= N:
                    break
                t = i / SR
                atk = min(1.0, t / 0.03)
                buf[s0 + i] += 0.09 * sin(two_pi * freq * t) * exp(-t * 12.0) * atk * atk
        # Act 2 chorus: strong kick (amp 1.0) + snare noise pulse (low-passed, soft 12 ms attack) + bass line.
        if 8.0 <= bt < 16.0:
            slen, lp = int(0.13 * SR), 0.0
            for i in range(slen):
                if s0 + i >= N:
                    break
                t = i / SR
                nv = noise[(s0 * 7 + i) % SR]
                lp = 0.55 * lp + 0.45 * nv
                atk = min(1.0, t / 0.012)
                buf[s0 + i] += 0.20 * lp * exp(-t * 30.0) * atk
            bfreq, blen = bass_notes[(idx // 2) % len(bass_notes)], int(0.40 * SR)
            for i in range(blen):
                if s0 + i >= N:
                    break
                t = i / SR
                atk = min(1.0, t / 0.04)
                buf[s0 + i] += 0.15 * sin(two_pi * bfreq * t) * exp(-t * 8.0) * atk * atk
    pcm = bytearray()
    for v in buf:
        pcm += struct.pack("<h", int(round(math.tanh(v * 1.1) * 0.92 * 32767)))
    TRACKS.mkdir(parents=True, exist_ok=True)
    with wave.open(str(TRACKS / "beat_128bpm.wav"), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(bytes(pcm))
    anchors = []
    for t in ANCHORS:
        pal = PALETTES[0] if t < 8.0 else (PALETTES[1] if t < 16.0 else PALETTES[2])
        anchors.append({"t": t, "act": pal["act"], "hex": pal["primary"],
                        "energy": energy_envelope(t), "nonblack_range": [0.25, 1.0]})
    meta = {"bpm": BPM, "duration": DURATION, "sample_rate": SR, "channels": 1,
            "beat_interval_sec": BEAT_SEC, "beat_count": len(BEAT_TIMES),
            "beat_times": BEAT_TIMES, "palettes": PALETTES, "anchors": anchors}
    (TRACKS / "beats_expected.json").write_text(
        json.dumps(meta, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
    print(f"OK wrote {TRACKS / 'beat_128bpm.wav'} ({len(pcm)} PCM bytes), beats={len(BEAT_TIMES)}")


if __name__ == "__main__":
    synth()
