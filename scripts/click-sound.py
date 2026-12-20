#!/usr/bin/env python3
"""The mouse click at each join of a clip (src/lib/quote-video/fx.ts joinCues; owner chose ค, 2026-12-20,
https://claude.ai/artifact/TPrk3TBMhEfuq95AeFCFKe): made here from noise and sine waves, so it has no licence.
A press and, 75 ms on, its lighter release: each a 1 ms tick of noise over a few short plastic rings.
Mono 44.1 kHz, peak -3 dBFS; the noise is seeded, so a second run makes the same sound.

    python3 scripts/click-sound.py      writes remotion/sounds/click.mp3 (needs ffmpeg)
"""
import math
import pathlib
import random
import struct
import subprocess

SR = 44100
OUT = pathlib.Path(__file__).resolve().parent.parent / "remotion/sounds/click.mp3"


def tick(buf, at, amp, rings, noise_ms, bright, seed):
    """add one tick at `at` seconds; `rings` are (Hz, loudness, decay ms), `bright` how little the noise is dulled"""
    rnd = random.Random(seed)
    first, dull = int(at * SR), 0.0
    for i in range(int(0.06 * SR)):
        t = i / SR
        dull += bright * (rnd.uniform(-1, 1) - dull)
        v = 0.8 * dull * math.exp(-t / (noise_ms / 1000))
        for hz, loud, decay in rings:
            v += loud * math.sin(2 * math.pi * hz * t) * math.exp(-t / (decay / 1000))
        buf[first + i] += amp * min(1, t / 0.0004) * v


buf = [0.0] * int(0.22 * SR)
tick(buf, 0.002, 1, [(2800, 0.5, 2.4), (4600, 0.4, 1.6), (700, 0.2, 4)], 1.0, 0.9, 7)
tick(buf, 0.077, 0.65, [(3600, 0.5, 2), (5400, 0.35, 1.3)], 0.8, 0.9, 19)
gain = 10 ** (-3 / 20) / max(map(abs, buf))
pcm = b"".join(struct.pack("<h", int(32767 * gain * x)) for x in buf)
subprocess.run(
    ["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-", "-c:a", "libmp3lame", "-b:a", "128k",
     "-map_metadata", "-1", "-fflags", "+bitexact", "-flags:a", "+bitexact", str(OUT)],
    input=pcm, check=True)
