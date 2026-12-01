#!/usr/bin/env python3
"""Synthesised festival-style soundtrack: 120 BPM, every hit placed on the cuts in src/timeline.json.

Usage: python3 music.py public/music.wav
"""
import functools
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "tools"))
from sfx import SR, db, one_pole_lowpass, place, thump, whoosh, write_wav  # noqa: E402

TL = json.load(open(os.path.join(HERE, "src", "timeline.json")))
SC = TL["scenes"]
BEAT = 60 / TL["bpm"]
END = SC["end"] * BEAT
rng = np.random.default_rng(7)

# F minor
F4, G4, Ab4, Bb4, C5, Db5, Eb5, F5, G5, Ab5, Bb5, C6 = (
    349.23, 392.00, 415.30, 466.16, 523.25, 554.37, 622.25, 698.46, 783.99, 830.61, 932.33, 1046.50)
CHORDS = [(F4, Ab4, C5), (F4 * 0.794, F4, Ab4), (C5 / 2 * 1.0, Eb5 / 2, Ab4), (Eb5 / 2, G4, Bb4)]  # Fm Db Ab Eb
ROOTS = [87.31, 69.30, 103.83, 77.78]
# lead riff, one bar per chord: (beat in bar, note, length in beats)
RIFF = [
    [(0, F5, .5), (.75, C5, .25), (1, Ab5, .5), (1.5, G5, .5), (2, F5, .5), (2.75, C5, .25), (3, Eb5, .5), (3.5, F5, .5)],
    [(0, F5, .5), (.75, C5, .25), (1, Ab5, .5), (1.5, G5, .5), (2, F5, .5), (2.75, Db5, .25), (3, Ab5, .5), (3.5, Bb5, .5)],
    [(0, C6, .5), (.75, Ab5, .25), (1, Eb5, .5), (1.5, C5, .5), (2, Ab5, .5), (2.75, G5, .25), (3, Eb5, .5), (3.5, C5, .5)],
    [(0, Bb5, .5), (.75, G5, .25), (1, Eb5, .5), (1.5, G5, .5), (2, Bb5, .5), (2.75, C6, .25), (3, Bb5, .5), (3.5, G5, .5)],
]


def t_(seconds):
    return np.arange(int(seconds * SR)) / SR


def st(mono):
    return np.stack([mono, mono], 1)


def norm(x):
    return x / (np.abs(x).max() + 1e-9)


def wide(m, ms=12):
    d = int(ms / 1000 * SR)
    return np.stack([m, np.concatenate([np.zeros(d), m[:-d]])], 1)


def saw(f, t, detune=(0.0,), bright=14):
    out = np.zeros(len(t))
    for d in detune:
        fd = f * 2 ** (d / 12)
        for n in range(1, int(min(9000, 400 * bright) // fd) + 1):
            out += np.sin(2 * np.pi * fd * n * t + n * (d + 1) * 7) / n * np.exp(-n / bright)
    return out


@functools.cache
def kick():
    t = t_(0.5)
    f = 46 + 130 * np.exp(-t * 32)
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 6.5)
    click = rng.standard_normal(len(t)) * np.exp(-t * 320) * 0.35
    return st(norm(np.tanh(2.6 * (body + click))))


@functools.cache
def clap():
    t = t_(0.4)
    n = rng.standard_normal(len(t))
    env = sum(np.exp(-np.clip(t - d, 0, None) * 60) * (t >= d) for d in (0, 0.011, 0.023)) + 0.45 * np.exp(-t * 10)
    hp = n - one_pole_lowpass(n, np.full(len(t), 900.0))
    return wide(norm(one_pole_lowpass(hp, np.full(len(t), 6000.0)) * env), 9)


@functools.cache
def snare():
    t = t_(0.25)
    n = rng.standard_normal(len(t))
    noise = (n - one_pole_lowpass(n, np.full(len(t), 1500.0))) * np.exp(-t * 22)
    body = np.sin(2 * np.pi * 190 * t) * np.exp(-t * 30)
    return st(norm(noise + 0.8 * body))


@functools.cache
def hat(open_=False):
    t = t_(0.3 if open_ else 0.06)
    n = rng.standard_normal(len(t))
    hp = n - one_pole_lowpass(n, np.full(len(t), 7000.0))
    return st(norm(hp * np.exp(-t * (13 if open_ else 80))))


@functools.cache
def supersaw(freqs, seconds=0.22, bright=10, decay=9.0):
    t = t_(seconds)
    env = np.minimum(1, t / 0.003) * np.exp(-t * decay)
    l = sum(saw(f, t, (-0.18, -0.06, 0.1), bright) for f in freqs) * env
    r = sum(saw(f, t, (-0.1, 0.06, 0.19), bright) for f in freqs) * env
    return np.stack([norm(l), norm(r)], 1)


@functools.cache
def lead(f, beats):
    seconds = beats * BEAT * 0.92
    t = t_(seconds)
    vib = 1 + 0.004 * np.sin(2 * np.pi * 5.5 * t) * np.minimum(1, t / 0.15)
    env = np.minimum(1, t / 0.004) * (0.75 + 0.25 * np.exp(-t * 12)) * np.minimum(1, (seconds - t) / 0.02).clip(0)
    l = saw(f, t * vib, (-0.12, 0.0, 0.13), 12) * env
    r = saw(f, t * vib, (-0.08, 0.05, 0.16), 12) * env
    return np.stack([norm(l), norm(r)], 1)


@functools.cache
def reese(f, seconds=0.24):
    t = t_(seconds)
    env = np.minimum(1, t / 0.004) * np.exp(-t * 6) * np.minimum(1, (seconds - t) / 0.01).clip(0)
    body = saw(f, t, (-0.2, 0.2), 6) + 1.2 * np.sin(2 * np.pi * f / 2 * t)
    return st(norm(np.tanh(2.2 * norm(body))) * env)


@functools.cache
def zap(f0=3000.0, f1=120.0, seconds=0.18):
    t = t_(seconds)
    f = f1 + (f0 - f1) * np.exp(-t * 28)
    return wide(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 14), 7)


@functools.cache
def tom(f0):
    t = t_(0.5)
    f = f0 * (0.6 + 0.4 * np.exp(-t * 14))
    return st(np.tanh(1.5 * np.sin(2 * np.pi * np.cumsum(f) / SR)) * np.exp(-t * 7))


def riser(seconds):
    t = t_(seconds)
    u = t / seconds
    n = rng.standard_normal(len(t))
    noise = one_pole_lowpass(n, 300 + 11000 * u ** 2)
    tone = np.sin(2 * np.pi * np.cumsum(150 + 1400 * u ** 2.5) / SR) * 0.3
    return wide(norm(noise + tone) * u ** 2.2, 15)


@functools.cache
def crash(seconds=3.0):
    t = t_(seconds)
    n = rng.standard_normal((len(t), 2))
    hp = n - np.stack([one_pole_lowpass(n[:, c], np.full(len(t), 3500.0)) for c in (0, 1)], 1)
    return norm(hp * np.exp(-t * 1.5)[:, None])


@functools.cache
def sub_boom(seconds=2.0):
    t = t_(seconds)
    f = 30 + 70 * np.exp(-t * 6)
    return st(norm(np.tanh(2.0 * np.sin(2 * np.pi * np.cumsum(f) / SR)) * np.exp(-t * 1.6)))


def blip(f):
    t = t_(0.05)
    return st(np.sign(np.sin(2 * np.pi * f * t)) * np.exp(-t * 40))


def echo(x, beats=0.75, fb=0.38, taps=4):
    out = x.copy()
    d = int(beats * BEAT * SR)
    for k in range(1, taps + 1):
        sh = np.zeros_like(x)
        sh[d * k:] = x[: len(x) - d * k]
        out += sh * fb ** k * (np.array([1, 0.6]) if k % 2 else np.array([0.6, 1]))
    return out


def reverb(x, seconds=1.6, mix=0.25):
    ir_t = t_(seconds)
    ir = rng.standard_normal((len(ir_t), 2)) * np.exp(-ir_t * 4)[:, None]
    ir[: int(0.01 * SR)] = 0
    size = 1 << (len(x) + len(ir) - 1).bit_length()
    wet = np.stack([np.fft.irfft(np.fft.rfft(x[:, c], size) * np.fft.rfft(ir[:, c], size), size)[: len(x)] for c in (0, 1)], 1)
    return x + norm(wet) * np.abs(x).max() * mix


def build():
    n = int(END * SR)
    drums, bass_bus, chords, leads, fx = (np.zeros((n, 2)) for _ in range(5))
    at = lambda beat: beat * BEAT  # noqa: E731
    kicks = []

    def groove(start, stop, chord_bar0):
        for beat in np.arange(start, stop, 1.0):
            bar = int((beat - chord_bar0) // 4) % 4
            place(drums, kick(), at(beat), -2)
            kicks.append(beat)
            if int(beat - chord_bar0) % 2 == 1:
                place(drums, clap(), at(beat), -6)
                place(drums, snare(), at(beat), -14)
            place(drums, hat(True), at(beat + 0.5), -16)
            for s in (0.25, 0.75):
                place(drums, hat(), at(beat + s), -21)
            place(bass_bus, reese(ROOTS[bar]), at(beat + 0.5), -6)
            place(bass_bus, reese(ROOTS[bar], 0.11), at(beat + 0.75), -12)
            place(chords, supersaw(CHORDS[bar]), at(beat + 0.5), -11)

    # --- hook: swell, three slams, then a rising run of half-beat hits into GO!
    place(fx, riser(BEAT), 0, -8)
    place(fx, crash(at(1))[::-1], 0, -14)
    for w in (1, 2, 3, 3.5):
        place(drums, kick(), at(w), -1)
        place(drums, clap(), at(w), -5)
        place(fx, thump(), at(w), -8)
        place(fx, zap(), at(w), -14)
        place(chords, supersaw(CHORDS[0], 0.7, 13, 4.0), at(w), -10)
        kicks.append(w)
    run = [F4, G4, Ab4, Bb4, C5, Db5]
    for i, w in enumerate(np.arange(4, 7, 0.5)):
        place(drums, kick(), at(w), -3)
        kicks.append(w)
        place(chords, supersaw((run[i], run[i] * 2), 0.35, 12, 6.0), at(w), -10)
        place(fx, zap(2400 + 300 * i, 200, 0.12), at(w), -18)
    for k, s in enumerate(np.arange(4, 7, 0.25)):
        place(drums, snare(), at(s), -24 + k)
    place(fx, riser(at(7) - at(4)), at(4), -10)
    place(drums, kick(), at(7), 0)
    place(fx, thump(0.6), at(7), -4)
    place(fx, whoosh(BEAT * 1.4, seed=3), at(7), -5)
    place(fx, zap(5000, 60, 0.6), at(7), -10)

    # --- drop 1: shapes -> countdown
    place(fx, crash(), at(SC["shapes"]), -10)
    place(fx, sub_boom(1.2), at(SC["shapes"]), -6)
    groove(SC["shapes"], SC["tunnel"] + 4, SC["shapes"])
    for i, w in enumerate(np.arange(SC["shapes"] + 4.5, SC["shapes"] + 7, 0.5)):   # U L T R A in the circle
        place(fx, zap(1800 + 400 * i, 300, 0.14), at(w), -13)
        place(leads, lead([F5, Ab5, C6, Eb5 * 2, F5 * 2][i], 0.5), at(w), -14)
    place(fx, whoosh(0.7, seed=4), at(SC["type"] - 0.6), -8)
    # type: the riff arrives
    for beat in np.arange(SC["type"], SC["geo"], 1.0):
        bar = int((beat - SC["shapes"]) // 4) % 4
        pos = int(beat - SC["shapes"]) % 4
        for off, note, ln in RIFF[bar]:
            if pos <= off < pos + 1:
                place(leads, lead(note, ln), at(beat + off - pos), -9)
    for i, w in enumerate((22, 22.5, 23, 23.5, 24)):  # acronym words open
        place(fx, zap(2600, 160, 0.16), at(w), -15)
        place(fx, thump(0.3), at(w), -16)
    place(fx, whoosh(0.7, seed=5), at(SC["geo"] - 0.5), -8)
    place(fx, crash(2.0), at(SC["geo"]), -14)
    # date: toms on 4 . 5 . 6
    for i, w in enumerate((SC["geo"] + 3, SC["geo"] + 4, SC["geo"] + 5)):
        place(fx, tom(140 - 22 * i), at(w), -6)
    place(fx, whoosh(0.7, seed=6), at(SC["tunnel"] - 0.4), -8)

    # --- build: tunnel accelerates, snare roll doubles every beat
    for i, w in enumerate((SC["tunnel"], SC["tunnel"] + 2, SC["tunnel"] + 4, SC["tunnel"] + 6)):
        place(fx, zap(4000, 100, 0.3), at(w), -12)
    b0 = SC["tunnel"] + 4
    roll = list(np.arange(b0, b0 + 1, 0.5)) + list(np.arange(b0 + 1, b0 + 2, 0.25)) + list(np.arange(b0 + 2, b0 + 4, 0.125))
    for k, r in enumerate(roll):
        u = k / len(roll)
        place(drums, snare(), at(r), -14 + 12 * u)
        if r < b0 + 3:
            place(drums, kick(), at(r), -8 + 6 * u)
            kicks.append(r)
    for i, beat in enumerate(np.arange(b0, b0 + 4, 0.5)):  # stabs climb a semitone each step
        place(chords, supersaw((F4 * 2 ** (i / 12), Ab4 * 2 ** (i / 12), C5 * 2 ** (i / 12)), 0.25, 8 + i, 8.0), at(beat), -12 + i * 0.7)
    place(fx, riser(at(SC["count"] + 3.75) - at(SC["tunnel"])), at(SC["tunnel"]), -3)

    # --- countdown 3 2 1, inhale, silence
    for i, f0 in enumerate((F4, Ab4, C5)):
        w = SC["count"] + i
        place(drums, kick(), at(w), 0)
        kicks.append(w)
        place(fx, thump(0.6), at(w), -4)
        place(fx, crash(1.0), at(w), -16)
        place(chords, supersaw((f0 / 2, f0, f0 * 1.5), 0.6, 14, 4.0), at(w), -7)
    for k, r in enumerate(np.arange(SC["count"] + 3, SC["count"] + 3.75, 0.0625)):
        place(drums, snare(), at(r), -20 + k * 0.8)
    place(fx, crash(1.4)[::-1], at(SC["finale"]) - 1.4 - 0.12, -10)

    # --- drop 2: ULTRA 2.0, full power until the last hit
    d = SC["finale"]
    place(drums, kick(), at(d), 1)
    place(fx, sub_boom(), at(d), -2)
    place(fx, thump(0.8), at(d), -3)
    place(fx, crash(), at(d), -7)
    place(fx, zap(6000, 50, 0.8), at(d), -10)
    place(chords, supersaw((F4 / 2, F4, Ab4, C5), 1.2, 16, 2.5), at(d), -6)
    last = d + 14
    groove(d + 1, last, d)
    for beat in np.arange(d, last, 1.0):
        bar = int((beat - d) // 4) % 4
        pos = int(beat - d) % 4
        for off, note, ln in RIFF[bar]:
            if pos <= off < pos + 1:
                place(leads, lead(note, ln), at(beat + off - pos), -8)
    place(fx, blip(180), at(d + 10), -12)
    place(fx, blip(1200), at(d + 10.06), -14)
    place(fx, riser(at(last) - at(last - 2)), at(last - 2), -14)
    # last hit and ring-out
    place(drums, kick(), at(last), 1)
    kicks.append(last)
    place(fx, sub_boom(), at(last), -3)
    place(fx, crash(), at(last), -8)
    place(chords, supersaw((F4 / 2, F4, Ab4, C5, Eb5), 1.0, 14, 1.2), at(last), -6)

    # sidechain: everything melodic pumps under the kick
    t = np.arange(n) / SR
    duck = np.ones(n)
    for kb in kicks:
        i = int(at(kb) * SR)
        j = min(n, i + int(0.3 * SR))
        duck[i:j] = np.minimum(duck[i:j], 1 - 0.7 * np.exp(-(t[i:j] - t[i]) / 0.1))
    melodic = reverb(chords, mix=0.3) + reverb(echo(leads), mix=0.25) + bass_bus
    mix = drums + melodic * duck[:, None] + reverb(fx, 1.2, 0.18)
    mix *= np.minimum(1, (END - t) / 0.4)[:, None].clip(0)
    mix = np.tanh(1.6 * mix / (np.abs(mix).max() + 1e-9))
    return norm(mix) * db(-1)


if __name__ == "__main__":
    out = build()
    assert abs(len(out) / SR - END) < 0.01, "track length must match the video"
    write_wav(sys.argv[1], out)
    print(f"{sys.argv[1]}: {len(out) / SR:.2f}s")
