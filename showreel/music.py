#!/usr/bin/env python3
"""Synthesised soundtrack for the showreel: 120 BPM, every hit placed on the cuts in src/timeline.json.

Usage: python3 music.py public/music.wav
"""
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tools"))
from sfx import SR, db, one_pole_lowpass, place, thump, whoosh, write_wav  # noqa: E402

TL = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "src", "timeline.json")))
SC = TL["scenes"]
BEAT = 60 / TL["bpm"]
END = SC["end"] * BEAT
rng = np.random.default_rng(7)


def t_(seconds):
    return np.arange(int(seconds * SR)) / SR


def st(mono):
    return np.stack([mono, mono], 1)


def norm(x):
    return x / (np.abs(x).max() + 1e-9)


def kick():
    t = t_(0.5)
    f = 48 + 110 * np.exp(-t * 30)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7)
    click = rng.standard_normal(len(t)) * np.exp(-t * 300) * 0.3
    return st(norm(np.tanh(2.2 * (body + click))))


def clap():
    t = t_(0.35)
    n = rng.standard_normal(len(t))
    env = sum(np.exp(-np.clip(t - d, 0, None) * 60) * (t >= d) for d in (0, 0.011, 0.023)) + 0.4 * np.exp(-t * 12)
    hp = n - one_pole_lowpass(n, np.full(len(t), 900.0))
    band = one_pole_lowpass(hp, np.full(len(t), 5000.0))
    return st(norm(band * env))


def hat(open_=False):
    t = t_(0.3 if open_ else 0.06)
    n = rng.standard_normal(len(t))
    hp = n - one_pole_lowpass(n, np.full(len(t), 7000.0))
    return st(norm(hp * np.exp(-t * (14 if open_ else 80))))


def saw(f, t, detune=(0.0, -0.11, 0.12), bright=14):
    out = np.zeros(len(t))
    for d in detune:
        fd = f * 2 ** (d / 12)
        for n in range(1, int(min(9000, 400 * bright) // fd) + 1):
            out += np.sin(2 * np.pi * fd * n * t + n * d * 10) / n * np.exp(-n / bright)
    return out


def stab(freqs, seconds=0.45, bright=10):
    t = t_(seconds)
    env = np.minimum(1, t / 0.004) * np.exp(-t * 7)
    mono = sum(saw(f, t, bright=bright) for f in freqs) * env
    m = norm(mono)
    d = int(0.012 * SR)
    return np.stack([m, np.concatenate([np.zeros(d), m[:-d]])], 1)


def bass(f, seconds=0.22):
    t = t_(seconds)
    env = np.minimum(1, t / 0.003) * np.exp(-t * 9)
    return st(norm(np.tanh(2.5 * (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(4 * np.pi * f * t))) * env))


def pluck(f):
    t = t_(0.2)
    tri = sum(((-1) ** k) * np.sin(2 * np.pi * f * (2 * k + 1) * t) / (2 * k + 1) ** 2 for k in range(6))
    return st(norm(tri * np.exp(-t * 22)))


def blip(f):
    t = t_(0.05)
    return st(np.sign(np.sin(2 * np.pi * f * t)) * np.exp(-t * 40))


def riser(seconds):
    t = t_(seconds)
    u = t / seconds
    n = rng.standard_normal(len(t))
    noise = one_pole_lowpass(n, 300 + 9000 * u ** 2)
    tone = np.sin(2 * np.pi * np.cumsum(200 + 900 * u ** 2) / SR) * 0.25
    return st(norm(noise + tone) * u ** 2.2)


def crash(seconds=3.0):
    t = t_(seconds)
    n = rng.standard_normal((len(t), 2))
    hp = n - np.stack([one_pole_lowpass(n[:, c], np.full(len(t), 3000.0)) for c in (0, 1)], 1)
    return norm(hp * np.exp(-t * 1.6)[:, None])


def sub_boom(seconds=2.5):
    t = t_(seconds)
    f = 32 + 60 * np.exp(-t * 6)
    return st(norm(np.tanh(1.8 * np.sin(2 * np.pi * np.cumsum(f) / SR)) * np.exp(-t * 1.4)))


def pad(freqs, seconds):
    t = t_(seconds)
    env = np.minimum(1, t / 0.6) * np.minimum(1, (seconds - t) / 1.5).clip(0)
    l = sum(saw(f, t, (0, 0.08), bright=5) for f in freqs)
    r = sum(saw(f, t, (0, -0.09), bright=5) for f in freqs)
    return np.stack([norm(l), norm(r)], 1) * env[:, None]


def power_off(seconds=0.45):
    t = t_(seconds)
    f = 900 * np.exp(-t * 9) + 40
    return st(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 4))


def reverb(x, seconds=1.4, mix=0.25):
    ir_t = t_(seconds)
    ir = rng.standard_normal((len(ir_t), 2)) * np.exp(-ir_t * 4.5)[:, None]
    ir[: int(0.01 * SR)] = 0
    n = len(x) + len(ir)
    size = 1 << (n - 1).bit_length()
    wet = np.stack([np.fft.irfft(np.fft.rfft(x[:, c], size) * np.fft.rfft(ir[:, c], size), size)[: len(x)] for c in (0, 1)], 1)
    return x + norm(wet) * np.abs(x).max() * mix


# chords per bar: Fm  Db  Ab  Eb
CHORDS = [(349.23, 415.30, 523.25), (277.18, 349.23, 415.30), (261.63, 311.13, 415.30), (311.13, 392.00, 466.16)]
ROOTS = [87.31, 69.30, 103.83, 77.78]


def build():
    n = int(END * SR)
    drums, synth, fx = (np.zeros((n, 2)) for _ in range(3))
    K, CL, HC, HO = kick(), clap(), hat(), hat(True)
    at = lambda beat: beat * BEAT  # noqa: E731
    kicks = []

    # hook: swell into the first word, then a hit per word
    place(fx, riser(BEAT) * 0.8, 0, -10)
    words = [1, 2, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7]
    for i, w in enumerate(words):
        place(drums, K, at(w), -3)
        kicks.append(w)
        place(drums, CL, at(w), -10 if w % 1 else -6)
        place(fx, thump(), at(w), -10)
        place(fx, blip(300 + 90 * i), at(w), -24)
        if w <= 3:
            place(synth, stab(CHORDS[0], 0.6, bright=12), at(w), -12)
    place(fx, whoosh(BEAT * 1.1, seed=3), at(7), -6)

    # groove from the shapes scene to the countdown
    for beat in np.arange(SC["shapes"], SC["count"], 1.0):
        bar = int((beat - SC["shapes"]) // 4) % 4
        place(drums, K, at(beat), -3)
        kicks.append(beat)
        if int(beat) % 2 == 1:
            place(drums, CL, at(beat), -7)
        place(drums, HO, at(beat + 0.5), -17)
        place(synth, bass(ROOTS[bar]), at(beat + 0.5), -8)
        for s in (0, 0.25, 0.75):
            place(drums, HC, at(beat + s), -22 if s else -19)
    for bar_start in np.arange(SC["shapes"], SC["count"], 4.0):
        bar = int((bar_start - SC["shapes"]) // 4) % 4
        for off in (0, 1.5, 3):
            place(synth, stab(CHORDS[bar]), at(bar_start + off), -13)
        if SC["type"] <= bar_start < SC["count"]:
            notes = list(CHORDS[bar]) + [CHORDS[bar][0] * 2]
            for s in range(16):
                place(synth, pluck(notes[(s * 3) % 4] * 2), at(bar_start + s / 4), -24)

    # transitions
    for beat, seed in ((SC["type"] - 0.6, 4), (SC["geo"] - 0.5, 5), (SC["tunnel"] - 0.4, 6)):
        place(fx, whoosh(0.7, seed=seed), at(beat), -9)
    place(fx, riser(at(SC["count"] + 3.75) - at(SC["tunnel"])), at(SC["tunnel"]), -11)

    # countdown: three hits, a roll, an inhale, silence
    for i, f0 in enumerate((174.6, 207.6, 261.6)):
        beat = SC["count"] + i
        place(drums, K, at(beat), -1)
        place(fx, thump(), at(beat), -6)
        place(synth, stab((f0, f0 * 1.5, f0 * 2), 0.5, bright=16), at(beat), -9)
    roll = []
    s = SC["count"] + 3
    for step in (0.25, 0.25, 0.125, 0.125, 0.125, 0.125, 0.0625, 0.0625, 0.0625, 0.0625):
        roll.append(s)
        s += step
    for i, r in enumerate(roll):
        place(drums, CL, at(r), -16 + i)
    rev = whoosh(0.6, seed=9)[::-1]
    place(fx, rev, at(SC["count"] + 3), -8)

    # the drop: ULTRA 2.0
    d = at(SC["finale"])
    place(drums, K, d, 0)
    place(fx, sub_boom(), d, -2)
    place(fx, thump(0.8), d, -4)
    place(fx, crash(), d, -9)
    place(synth, stab((174.6, 349.23, 415.30, 523.25), 1.2, bright=16), d, -7)
    place(synth, pad((174.61, 207.65, 261.63, 311.13, 392.0), END - d), d, -12)
    for beat in np.arange(SC["finale"] + 2, SC["end"] - 4, 1.0):
        place(drums, K, at(beat), -7)
        kicks.append(beat)
        place(drums, HO, at(beat + 0.5), -20)
        place(drums, HC, at(beat + 0.25), -25)
        place(drums, HC, at(beat + 0.75), -25)
    place(fx, blip(180), at(SC["finale"] + 10), -14)
    place(fx, blip(1200), at(SC["finale"] + 10.06), -16)
    place(fx, power_off(), END - 12 / 30, -8)

    # sidechain: synths duck under every kick
    t = np.arange(n) / SR
    duck = np.ones(n)
    for kb in kicks:
        i = int(at(kb) * SR)
        j = min(n, i + int(0.3 * SR))
        duck[i:j] = np.minimum(duck[i:j], 1 - 0.65 * np.exp(-(t[i:j] - t[i]) / 0.09))
    mix = drums + reverb(synth, mix=0.3) * duck[:, None] + reverb(fx, 1.0, 0.15)
    mix *= np.minimum(1, (END - t) / 0.05)[:, None].clip(0)
    mix = np.tanh(1.3 * mix / (np.abs(mix).max() + 1e-9)) * db(-1)
    return norm(mix) * db(-1)


if __name__ == "__main__":
    out = build()
    assert abs(len(out) / SR - END) < 0.01, "track length must match the video"
    write_wav(sys.argv[1], out)
    print(f"{sys.argv[1]}: {len(out) / SR:.2f}s")
