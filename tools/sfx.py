#!/usr/bin/env python3
"""Synthesised sound effects for the scene introductions (no sample library needed).

  whoosh  - band-limited noise sweeping up and down, panned left to right
  thump   - a short low hit with a falling pitch
  chime   - a soft bell; its note rises one step per scene (C5 D5 E5 G5 A5 C6)

Usage: python3 tools/sfx.py OUT.wav SCENE_NUMBER SECONDS
"""
import sys
import wave

import numpy as np

SR = 48000
NOTES = [523.25, 587.33, 659.25, 783.99, 880.00, 1046.50, 1174.66]


def db(x):
    return 10 ** (x / 20)


def one_pole_lowpass(x, cutoff):
    """Time-varying one-pole low-pass; cutoff is an array (Hz) as long as x."""
    y = np.zeros_like(x)
    a = np.exp(-2 * np.pi * cutoff / SR)
    acc = 0.0
    for i in range(len(x)):
        acc = (1 - a[i]) * x[i] + a[i] * acc
        y[i] = acc
    return y


def whoosh(seconds=0.75, seed=0):
    n = int(seconds * SR)
    t = np.arange(n) / SR
    rng = np.random.default_rng(seed)
    noise = rng.standard_normal(n)
    # cutoff sweeps 300 Hz -> 5 kHz -> 700 Hz
    peak = 0.42 * seconds
    after = (t - peak).clip(0) / (seconds - peak)
    cutoff = np.where(t < peak, 300 + 4700 * (t / peak) ** 1.5, 5000 - 4300 * after ** 0.7)
    low = one_pole_lowpass(noise, cutoff)
    high = low - one_pole_lowpass(low, np.full(n, 180.0))     # take away the rumble
    env = np.where(t < peak, (t / peak) ** 2, np.exp(-5 * after))
    mono = high * env
    mono /= np.abs(mono).max() + 1e-9
    pan = np.clip(t / seconds, 0, 1)                           # left to right
    return np.stack([mono * np.cos(pan * np.pi / 2), mono * np.sin(pan * np.pi / 2)], 1)


def thump(seconds=0.45):
    n = int(seconds * SR)
    t = np.arange(n) / SR
    freq = 45 + 45 * np.exp(-t * 18)                           # 90 Hz falling to 45 Hz
    phase = 2 * np.pi * np.cumsum(freq) / SR
    body = np.sin(phase) * np.exp(-t * 9)
    click = one_pole_lowpass(np.random.default_rng(1).standard_normal(n), np.full(n, 2500.0))
    click *= np.exp(-t * 90)
    mono = body + 0.25 * click
    mono /= np.abs(mono).max() + 1e-9
    return np.stack([mono, mono], 1)


def chime(f0, seconds=1.8):
    n = int(seconds * SR)
    t = np.arange(n) / SR
    mono = np.zeros(n)
    # bell-like partials with their own decays
    for ratio, amp, decay in ((1.0, 1.0, 2.2), (2.0, 0.35, 3.0), (2.76, 0.22, 4.5), (5.4, 0.08, 7.0)):
        mono += amp * np.sin(2 * np.pi * f0 * ratio * t) * np.exp(-decay * t)
    mono *= np.minimum(1, t / 0.004)                           # soften the attack
    mono /= np.abs(mono).max() + 1e-9
    # a touch of width: right channel 7 ms later
    d = int(0.007 * SR)
    right = np.concatenate([np.zeros(d), mono[:-d]])
    return np.stack([mono, right], 1)


def place(track, clip, at, gain_db):
    i = int(at * SR)
    j = min(len(track), i + len(clip))
    track[i:j] += clip[:j - i] * db(gain_db)


def scene_intro(scene, seconds):
    track = np.zeros((int(seconds * SR), 2))
    place(track, whoosh(0.75, seed=scene), 0.05, -6)
    place(track, thump(), 0.62, -8)
    place(track, chime(NOTES[(scene - 1) % len(NOTES)]), 0.64, -12)
    # gentle reverb-ish tail: two quiet echoes
    tail = track.copy()
    for delay, g in ((0.11, -16), (0.23, -22)):
        place(track, tail, delay, g)
    track *= np.minimum(1, (seconds - np.arange(len(track)) / SR) / 0.3)[:, None].clip(0, 1)
    return track


def tick(f0=1400.0, seconds=0.12):
    n = int(seconds * SR)
    t = np.arange(n) / SR
    mono = np.sin(2 * np.pi * f0 * t) * np.exp(-t * 45) + 0.4 * np.sin(2 * np.pi * f0 * 2 * t) * np.exp(-t * 70)
    mono /= np.abs(mono).max() + 1e-9
    return np.stack([mono, mono], 1)


def board(seconds, row_times):
    """Soft whoosh as the board appears, then a light tick as each task lands."""
    track = np.zeros((int(seconds * SR), 2))
    place(track, whoosh(0.6, seed=11), 0.0, -12)
    for i, rt in enumerate(row_times):
        place(track, tick(1250 + 60 * i), rt + 0.1, -20)
    place(track, chime(NOTES[3], 1.4), row_times[-1] + 0.55, -20)
    track *= np.minimum(1, (seconds - np.arange(len(track)) / SR) / 0.3)[:, None].clip(0, 1)
    return track


def write_wav(path, stereo):
    pcm = (np.clip(stereo, -1, 1) * 32767).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


if __name__ == "__main__":
    out, scene, seconds = sys.argv[1], int(sys.argv[2]), float(sys.argv[3])
    write_wav(out, scene_intro(scene, seconds))
