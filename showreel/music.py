#!/usr/bin/env python3
"""Synthesised action-trailer soundtrack: 120 BPM, every hit placed on the cuts in src/timeline.json.

Usage: python3 music.py public/music.wav
"""
import functools
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "tools"))
from sfx import SR, db, one_pole_lowpass, place, whoosh, write_wav  # noqa: E402

TL = json.load(open(os.path.join(HERE, "src", "timeline.json")))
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

# --- instruments ---------------------------------------------------------------

@functools.cache
def braam(root, seconds=2.0, open_s=0.5):
    """Trailer brass blast: power chord of saws, low-pass opening then closing, driven hard."""
    t = t_(seconds)
    cutoff = np.where(t < open_s, 120 + 2600 * (t / open_s) ** 1.5, 2720 * np.exp(-(t - open_s) * 1.4) + 300)
    env = np.minimum(1, t / 0.03) * np.minimum(1, (seconds - t) / 0.4).clip(0)
    chans = []
    for dt in ((-0.12, 0.05), (-0.05, 0.13)):
        x = sum(saw(f, t, dt, 8) for f in (root, root * 1.5, root * 2, root * 3))
        x = one_pole_lowpass(one_pole_lowpass(x, cutoff), cutoff)
        chans.append(np.tanh(3 * norm(x)) * env + 0.6 * np.sin(np.pi * root * t) * env)
    return norm(np.stack(chans, 1))


@functools.cache
def taiko(f0=55.0, seconds=1.2):
    t = t_(seconds)
    f = f0 * (1 + 1.4 * np.exp(-t * 28))
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 4.5)
    n = rng.standard_normal(len(t))
    skin = one_pole_lowpass(n, np.full(len(t), 1400.0)) * np.exp(-t * 35)
    return st(norm(np.tanh(1.8 * (body + 0.9 * norm(skin)))))


@functools.cache
def snare_hit():
    """Big trailer snare: noise crack with a short tonal body (reverb does the rest)."""
    t = t_(0.5)
    n = rng.standard_normal(len(t))
    crack = (n - one_pole_lowpass(n, np.full(len(t), 1200.0))) * np.exp(-t * 14)
    body = np.sin(2 * np.pi * 170 * t) * np.exp(-t * 18)
    return wide(norm(crack + body), 8)


@functools.cache
def metal(f0=330.0, seconds=2.5):
    """Anvil / metal impact: inharmonic partials with their own decays plus a noise strike."""
    t = t_(seconds)
    x = np.zeros(len(t))
    for ratio, amp, dec in ((1, 1, 1.6), (2.32, 0.7, 2.2), (3.91, 0.5, 3.0), (5.43, 0.35, 4.0), (6.8, 0.25, 5.5), (8.95, 0.18, 7.0)):
        x += amp * np.sin(2 * np.pi * f0 * ratio * t) * np.exp(-dec * t)
    n = rng.standard_normal(len(t))
    x = norm(x) + 0.6 * (n - one_pole_lowpass(n, np.full(len(t), 2500.0))) * np.exp(-t * 60)
    return wide(norm(x), 15)


@functools.cache
def string_stac(f):
    """Staccato string section note for the ostinato."""
    t = t_(0.16)
    env = np.minimum(1, t / 0.006) * np.exp(-t * 16)
    return np.stack([norm(saw(f, t, (-0.1, 0, 0.11), 7)) * env, norm(saw(f, t, (-0.07, 0.04, 0.13), 7)) * env], 1)


@functools.cache
def horn(f, beats):
    """Heroic synth-brass line: slow attack, vibrato, an octave below for weight."""
    seconds = beats * BEAT
    t = t_(seconds)
    vib = 1 + 0.005 * np.sin(2 * np.pi * 5 * t) * np.clip((t - 0.2) / 0.3, 0, 1)
    env = np.minimum(1, t / 0.08) * np.minimum(1, (seconds - t) / 0.12).clip(0)
    x = saw(f, t * vib, (-0.08, 0.07), 5) + 0.5 * saw(f / 2, t * vib, (0.0,), 4)
    return wide(norm(x) * env, 18)


@functools.cache
def clock(hi):
    t = t_(0.05)
    n = rng.standard_normal(len(t))
    x = (n - one_pole_lowpass(n, np.full(len(t), 3000.0))) * np.exp(-t * 250) + np.sin(2 * np.pi * (2300 if hi else 1700) * t) * np.exp(-t * 140)
    return st(norm(x))


def drone(seconds):
    t = t_(seconds)
    x = np.sin(2 * np.pi * 43.65 * t) + 0.5 * np.sin(2 * np.pi * 65.41 * t) + 0.25 * saw(87.31, t, (0.0,), 2)
    return st(norm(x) * np.minimum(1, t / 1.5) * np.minimum(1, (seconds - t) / 0.3).clip(0))


def riser(seconds):
    t = t_(seconds)
    u = t / seconds
    n = rng.standard_normal(len(t))
    noise = one_pole_lowpass(n, 200 + 9000 * u ** 2)
    tone = sum(np.sin(2 * np.pi * np.cumsum(f * 2 ** (2 * u ** 1.5)) / SR) for f in (220, 330, 440)) * 0.2
    return wide(norm(noise + tone) * u ** 2.4, 15)


@functools.cache
def crash(seconds=3.0):
    t = t_(seconds)
    n = rng.standard_normal((len(t), 2))
    hp = n - np.stack([one_pole_lowpass(n[:, c], np.full(len(t), 3500.0)) for c in (0, 1)], 1)
    return norm(hp * np.exp(-t * 1.5)[:, None])


@functools.cache
def sub_boom(seconds=2.5):
    t = t_(seconds)
    f = 28 + 60 * np.exp(-t * 4)
    return st(norm(np.tanh(2.0 * np.sin(2 * np.pi * np.cumsum(f) / SR)) * np.exp(-t * 1.2)))


def reverb(x, seconds=2.8, mix=0.3):
    ir_t = t_(seconds)
    ir = rng.standard_normal((len(ir_t), 2)) * np.exp(-ir_t * 2.6)[:, None]
    ir[: int(0.015 * SR)] = 0
    size = 1 << (len(x) + len(ir) - 1).bit_length()
    wet = np.stack([np.fft.irfft(np.fft.rfft(x[:, c], size) * np.fft.rfft(ir[:, c], size), size)[: len(x)] for c in (0, 1)], 1)
    return x + norm(wet) * np.abs(x).max() * mix


# F minor: i - VI - III - VII
F4, G4, Ab4, Bb4, C5, Eb5 = 349.23, 392.00, 415.30, 466.16, 523.25, 622.25
ROOTS = [87.31, 69.30, 103.83, 77.78]  # F2 Db2 Ab2 Eb2, for braams
OSTI = [(174.61, 207.65, 261.63, 349.23), (138.59, 174.61, 207.65, 277.18),
        (207.65, 261.63, 311.13, 415.30), (155.56, 196.00, 233.08, 311.13)]
OSTI_STEPS = [0, 0, 2, 0, 0, 0, 2, 0, 0, 0, 2, 0, 3, 2, 1, 2]
MELODY = [
    [(0, C5, 2), (2, Ab4, 1.5), (3.5, G4, 0.5)],
    [(0, F4, 3), (3, Ab4, 1)],
    [(0, Eb5, 2), (2, C5, 2)],
    [(0, Bb4, 2.5), (2.5, G4, 0.5), (3, Bb4, 1)],
]


def build():
    n = int(END * SR)
    drums, hits, strings, brass, fx = (np.zeros((n, 2)) for _ in range(5))
    at = lambda beat: beat * BEAT  # noqa: E731

    def impact(beat, size=1.0):
        place(hits, taiko(48), at(beat), -1 - 4 * (1 - size))
        place(hits, sub_boom(), at(beat), -3 - 6 * (1 - size))
        place(hits, metal(300), at(beat), -9 - 6 * (1 - size))
        place(fx, crash(), at(beat), -14 - 6 * (1 - size))

    def ostinato(start, stop, gain=-12, origin=SC["shapes"]):
        for k, s16 in enumerate(np.arange(start, stop, 0.25)):
            bar = int((s16 - origin) // 4) % 4
            step = int(round((s16 - origin) * 4)) % 16
            place(strings, string_stac(OSTI[bar][OSTI_STEPS[step]]), at(s16), gain + (0 if step % 4 == 0 else -4))

    def drum_bars(start, stop):
        for bar0 in np.arange(start, stop, 4.0):
            for off, f0, g in ((0, 50, -2), (0.75, 90, -10), (2, 55, -4), (2.5, 75, -8), (3.5, 95, -9)):
                if bar0 + off < stop:
                    place(drums, taiko(f0), at(bar0 + off), g)
            for off in (1, 3):
                if bar0 + off < stop:
                    place(drums, snare_hit(), at(bar0 + off), -7)

    def melody(start, stop, origin):
        for bar0 in np.arange(start, stop, 4.0):
            bar = int((bar0 - origin) // 4) % 4
            for off, note, ln in MELODY[bar]:
                if bar0 + off + ln <= stop:
                    place(brass, horn(note, ln), at(bar0 + off), -9)

    place(fx, drone(at(SC["finale"]) - 0.12), 0, -14)

    # --- hook: three impacts on ARE / YOU / READY, then half-beat hits into GO!
    place(fx, metal(330)[::-1][-int(at(1) * SR):], 0, -12)
    for w in (1, 2, 3):
        impact(w)
        place(brass, braam(ROOTS[0], 0.9, 0.12), at(w), -6)
    place(hits, metal(520), at(3.5), -8)
    place(hits, taiko(80), at(3.5), -4)
    for i, w in enumerate(np.arange(4, 7, 0.5)):  # UMAT LEGACY TALENT RESILIENCE ASPIRATION 2026
        place(drums, taiko(62 + 6 * i), at(w), -3)
        place(hits, metal(440 + 70 * i, 1.2), at(w), -15)
    ostinato(4, 7, -16, origin=4)
    place(fx, riser(at(7) - at(4)), at(4), -9)
    impact(7)
    place(brass, braam(ROOTS[0], 1.2, 0.2), at(7), -3)
    place(fx, whoosh(BEAT * 1.4, seed=3), at(7), -6)

    # --- main section: ostinato + epic drums + braams
    impact(SC["shapes"])
    ostinato(SC["shapes"], SC["count"])
    drum_bars(SC["shapes"], SC["tunnel"] + 4)
    for bar0 in np.arange(SC["shapes"], SC["tunnel"], 8.0):
        place(brass, braam(ROOTS[int((bar0 - SC["shapes"]) // 4) % 4], 1.6, 0.3), at(bar0), -9)
    for i, w in enumerate(np.arange(SC["shapes"] + 4.5, SC["shapes"] + 7, 0.5)):  # U L T R A
        place(hits, metal(500 + 90 * i, 1.5), at(w), -11)
    place(fx, whoosh(0.7, seed=4), at(SC["type"] - 0.6), -9)
    melody(SC["type"], SC["geo"], SC["shapes"])
    for w in (22, 22.5, 23, 23.5, 24):  # acronym words open
        place(hits, metal(700, 1.0), at(w), -16)
        place(drums, taiko(85), at(w), -9)
    place(fx, whoosh(0.7, seed=5), at(SC["geo"] - 0.5), -9)
    impact(SC["geo"], 0.7)
    for i, w in enumerate((SC["geo"] + 3, SC["geo"] + 4, SC["geo"] + 5)):  # 4 . 5 . 6
        impact(w, 0.8)
        place(brass, braam(ROOTS[i % 4] * (1, 1.19, 1.5)[i], 0.9, 0.12), at(w), -8)
    place(fx, whoosh(0.7, seed=6), at(SC["tunnel"] - 0.4), -9)

    # --- tunnel: the clock ticks, drums roll faster, everything rises
    for k, s8 in enumerate(np.arange(SC["tunnel"], SC["count"] + 3, 0.5)):
        place(fx, clock(k % 2 == 0), at(s8), -10)
    b0 = SC["tunnel"] + 4
    roll = list(np.arange(b0, b0 + 2, 0.5)) + list(np.arange(b0 + 2, b0 + 3, 0.25)) + list(np.arange(b0 + 3, b0 + 4, 0.125))
    for k, r in enumerate(roll):
        place(drums, taiko(70), at(r), -12 + 10 * k / len(roll))
        place(drums, snare_hit(), at(r), -20 + 12 * k / len(roll))
    place(fx, riser(at(SC["count"] + 3.75) - at(SC["tunnel"])), at(SC["tunnel"]), -5)

    # --- countdown: three braams climbing, an inhale, silence
    for i, root in enumerate((87.31, 103.83, 130.81)):
        impact(SC["count"] + i)
        place(brass, braam(root, 0.95, 0.1), at(SC["count"] + i), -3)
    for k, r in enumerate(np.arange(SC["count"] + 3, SC["count"] + 3.75, 0.0625)):
        place(drums, taiko(90), at(r), -14 + k)
    place(fx, crash(1.4)[::-1], at(SC["finale"]) - 1.4 - 0.12, -9)

    # --- the drop: ULTRA 2.0
    d = SC["finale"]
    impact(d)
    place(brass, braam(ROOTS[0], 3.0, 0.6), at(d), -1)
    place(fx, whoosh(1.0, seed=8), at(d) - 0.3, -10)
    place(fx, drone(END - at(d)), at(d), -14)
    last = d + 14
    ostinato(d + 2, last, -11, origin=d)
    drum_bars(d + 2, last)
    melody(d + 2, last, d + 2)
    place(brass, braam(ROOTS[2], 1.6, 0.3), at(d + 6), -9)
    place(hits, metal(900, 1.2), at(d + 10), -12)  # logo glitch
    place(fx, riser(at(last) - at(last - 2)), at(last - 2), -12)
    impact(last)
    place(brass, braam(ROOTS[0], END - at(last), 0.3), at(last), -1)

    mix = reverb(drums, 2.8, 0.3) + reverb(hits, 3.2, 0.35) + reverb(strings, 2.0, 0.22) + reverb(brass, 2.6, 0.3) + reverb(fx, 2.0, 0.2)
    t = np.arange(n) / SR
    mix *= np.minimum(1, (END - t) / 0.5)[:, None].clip(0)
    # a true breath of silence before the drop, reverb tails included
    g0, g1 = at(SC["count"] + 3.8), at(SC["finale"]) - 0.004
    mix *= np.clip(np.maximum((g0 - t) / 0.02, (t - g1) / 0.004), 0, 1)[:, None]
    mix = np.tanh(1.5 * mix / (np.abs(mix).max() + 1e-9))
    return norm(mix) * db(-1)

if __name__ == "__main__":
    out = build()
    assert abs(len(out) / SR - END) < 0.01, "track length must match the video"
    write_wav(sys.argv[1], out)
    print(f"{sys.argv[1]}: {len(out) / SR:.2f}s")
