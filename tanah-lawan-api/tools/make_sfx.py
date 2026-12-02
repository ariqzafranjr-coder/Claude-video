#!/usr/bin/env python3
"""Synthesise the film's sound (ambience and action effects only, no music, no voice)
and place every clip in index.html between the sfx markers.

  python3 tools/make_sfx.py          # writes assets/sfx/*.mp3 and the <audio> clips

Every sound is built from noise, filters and damped resonances with fixed seeds, so the
files come out the same on every run. Needs numpy, scipy and ffmpeg.
"""
import json
import os
import re
import subprocess
import tempfile
import wave

import numpy as np
from scipy import signal

SR = 48000
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "sfx")
FPS = 30


# ---------------------------------------------------------------- helpers
def rng(seed):
    return np.random.default_rng(seed)


def n_(sec):
    return int(round(sec * SR))


def t_(n):
    return np.arange(n) / SR


def sos(kind, f, order=2):
    if kind == "bp":
        return signal.butter(order, [f[0] / (SR / 2), f[1] / (SR / 2)], "bandpass", output="sos")
    return signal.butter(order, f / (SR / 2), "lowpass" if kind == "lp" else "highpass", output="sos")


def filt(x, kind, f, order=2):
    return signal.sosfilt(sos(kind, f, order), x, axis=0)


def smooth_noise(n, rate, seed, lo=0.0, hi=1.0):
    """slow random curve: control points every 1/rate s, cosine-interpolated"""
    r = rng(seed)
    k = int(n / SR * rate) + 3
    pts = r.random(k)
    x = np.arange(n) / SR * rate
    i = np.floor(x).astype(int)
    f = x - i
    f = (1 - np.cos(np.pi * f)) / 2
    v = pts[i] * (1 - f) + pts[i + 1] * f
    return lo + (hi - lo) * v


def env_ad(n, a, d, shape=1.0):
    t = t_(n)
    e = np.where(t < a, (t / max(a, 1e-4)) ** 0.8, np.exp(-(t - a) / max(d, 1e-4) * shape))
    return e


def pan(mono, p):
    p = np.clip(p, -1, 1)
    ang = (p + 1) * np.pi / 4
    return np.stack([mono * np.cos(ang), mono * np.sin(ang)], 1)


def stereo(x, width=0.0, seed=0):
    if x.ndim == 2:
        return x
    if width <= 0:
        return np.stack([x, x], 1) * 0.7071
    d = int(SR * 0.0007 * width)
    l = x
    r = np.concatenate([np.zeros(d), x[:-d]]) if d > 0 else x
    return np.stack([l, r], 1) * 0.7071


def grains(n, times, freqs, amps, decays, pans, seed, noise_mix=0.35):
    """many tiny resonant impacts: pebbles, grit, crackles"""
    out = np.zeros((n, 2))
    r = rng(seed)
    for t0, f, a, d, p in zip(times, freqs, amps, decays, pans):
        i0 = int(t0 * SR)
        L = int(d * 6 * SR) + 8
        if i0 >= n:
            continue
        L = min(L, n - i0)
        tt = np.arange(L) / SR
        e = np.exp(-tt / d)
        g = np.sin(2 * np.pi * f * tt + r.random() * 6.28) * (1 - noise_mix) + r.standard_normal(L) * noise_mix
        g *= e * a
        out[i0:i0 + L] += pan(g, p)
    return out


def norm(x, peak_db=-1.0):
    m = np.abs(x).max() + 1e-9
    return x / m * (10 ** (peak_db / 20))


def fade(x, fi=0.003, fo=0.02):
    n = len(x)
    a, b = n_(fi), n_(fo)
    w = np.ones(n)
    if a:
        w[:a] = np.linspace(0, 1, a)
    if b:
        w[-b:] = np.minimum(w[-b:], np.linspace(1, 0, b))
    return x * (w[:, None] if x.ndim == 2 else w)


def write_mp3(name, x):
    x = fade(x if x.ndim == 2 else stereo(x))
    x = np.clip(x, -1, 1)
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        path = tf.name
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((x * 32767).astype("<i2").tobytes())
    dst = os.path.join(OUT, name + ".mp3")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", path, "-c:a", "libmp3lame", "-b:a", "192k", dst], check=True)
    os.unlink(path)
    return dst


# ---------------------------------------------------------------- sounds
def wind_bed(sec=60.0):
    n = n_(sec)
    t = t_(n)
    out = np.zeros((n, 2))
    for ch in range(2):
        r = rng(10 + ch)
        w = r.standard_normal(n)
        gust = smooth_noise(n, 0.35, 20 + ch, 0.25, 1.0) ** 1.6 * smooth_noise(n, 0.11, 30, 0.6, 1.0)
        low = filt(w, "bp", (70, 260)) * (0.5 + 0.5 * gust)
        mid = filt(w, "bp", (260, 950)) * gust * 0.9
        hiss = filt(r.standard_normal(n), "bp", (2800, 7500)) * (gust ** 2) * 0.12
        # a thin whistle that drifts with the gusts
        f0 = 1250 + 380 * smooth_noise(n, 0.2, 40 + ch)
        ph = 2 * np.pi * np.cumsum(f0) / SR
        whistle = np.sin(ph) * (gust ** 3) * 0.018 * smooth_noise(n, 0.5, 50 + ch, 0.2, 1.0)
        out[:, ch] = low * 1.1 + mid + hiss + whistle
    # the film's envelope: present throughout, louder in the slow shot, dying as the scarf falls
    film = np.interp(t, [0, 5, 6, 23.5, 24.4, 29.6, 30.4, 37, 45, 54, 55.2, 56.8, 60],
                        [0.85, 0.85, 0.6, 0.6, 1.0, 1.0, 0.65, 0.6, 0.55, 0.65, 0.65, 0.42, 0.4])
    out *= film[:, None]
    return norm(out, -3)


def rattle(sec=1.35, seed=7):
    """pebbles shivering on stone, building, then lifting off (the sign)"""
    n = n_(sec)
    r = rng(seed)
    times, f, a, d, p = [], [], [], [], []
    tcur = 0.0
    while tcur < sec - 0.05:
        prog = tcur / sec
        dens = 35 + 170 * min(1, prog / 0.75) ** 1.4 if prog < 0.85 else 205 * (1 - (prog - 0.85) / 0.15) + 10
        tcur += r.exponential(1 / dens)
        times.append(tcur)
        f.append(r.uniform(2300, 6800))
        amp = (0.25 + 0.75 * min(1, prog / 0.75)) * r.uniform(0.35, 1.0)
        if prog > 0.85:
            amp *= max(0.1, 1 - (prog - 0.85) / 0.15)
        a.append(amp)
        d.append(r.uniform(0.0012, 0.0035))
        p.append(r.uniform(-0.45, 0.45))
    g = grains(n, times, f, a, d, p, seed + 1, 0.4)
    # the stone hums under them
    t = t_(n)
    hum = filt(r.standard_normal(n), "bp", (45, 140)) * np.interp(t, [0, 0.9, 1.15, sec], [0.1, 0.6, 0.2, 0.0])
    tick = filt(r.standard_normal(n), "bp", (900, 2400)) * np.interp(t, [0, 0.9, 1.1, sec], [0.0, 0.10, 0.02, 0]) * (np.sin(2 * np.pi * 31 * t) > 0.6)
    out = g + stereo(hum * 0.9 + tick, 0.5)
    return norm(out, -1)


def clinks(sec=1.8, seed=3):
    n = n_(sec)
    r = rng(seed)
    k = 14
    times = np.sort(r.uniform(0.02, sec - 0.3, k))
    g = grains(n, times, r.uniform(3200, 7600, k), r.uniform(0.3, 1.0, k), r.uniform(0.003, 0.009, k), r.uniform(-0.6, 0.6, k), seed + 1, 0.2)
    t = t_(n)
    air = filt(r.standard_normal(n), "bp", (500, 2500)) * np.interp(t, [0, 0.4, sec], [0, 0.05, 0])
    return norm(g + stereo(air, 0.5), -3)


def rock_burst(sec=2.4, seed=11, pitch=1.0, grind=0.7):
    n = n_(sec)
    r = rng(seed)
    t = t_(n)
    # the crack of the floor giving way
    crack = filt(r.standard_normal(n), "hp", 900) * env_ad(n, 0.001, 0.018)
    # the boom
    f0 = (92 * pitch) * np.exp(-t * 4.5) + 34 * pitch
    boom = np.sin(2 * np.pi * np.cumsum(f0) / SR) * env_ad(n, 0.004, 0.42)
    sub = filt(r.standard_normal(n), "lp", 180) * env_ad(n, 0.01, 0.5) * 2.5
    # stone grinding as the column rises
    rough = smooth_noise(n, 45, seed + 2, 0.2, 1.0) ** 2
    gr = filt(r.standard_normal(n), "bp", (140 * pitch, 1300 * pitch)) * rough * np.interp(t, [0, 0.03, grind, grind + 0.5, sec], [0, 1, 0.55, 0.0, 0]) * 0.9
    # debris rain
    k = 90
    times = 0.06 + r.gamma(1.6, 0.22, k)
    g = grains(n, times, r.uniform(900, 3400, k), r.uniform(0.2, 0.9, k) * np.exp(-times * 1.2), r.uniform(0.004, 0.012, k), r.uniform(-0.7, 0.7, k), seed + 3, 0.5)
    out = stereo(crack * 0.9 + boom * 1.2 + sub + gr, 0.8) + g * 0.55
    return norm(out, -1)


def grind(sec=1.3, seed=21, swell=False):
    n = n_(sec)
    r = rng(seed)
    t = t_(n)
    rough = smooth_noise(n, 38, seed + 1, 0.15, 1.0) ** 2
    body = filt(r.standard_normal(n), "bp", (90, 650)) * rough
    rum = filt(r.standard_normal(n), "lp", 110) * 1.8
    e = np.interp(t, [0, 0.12, sec - 0.3, sec], [0, 1, 1, 0]) if not swell else np.interp(t, [0, 0.4, sec * 0.7, sec - 0.15, sec], [0, 0.35, 0.6, 1.0, 0.3])
    k = int(25 * sec)
    times = r.uniform(0, sec, k)
    g = grains(n, times, r.uniform(700, 2600, k), r.uniform(0.1, 0.5, k), r.uniform(0.004, 0.01, k), r.uniform(-0.6, 0.6, k), seed + 2, 0.5)
    out = stereo((body + rum) * e, 0.7) + g * e[:, None] * 0.6
    return norm(out, -1)


def thud(sec=0.9, seed=31, f=70, heavy=1.0, grit=0.5):
    n = n_(sec)
    r = rng(seed)
    t = t_(n)
    f0 = f * (1 + 0.6 * np.exp(-t * 30))
    body = np.sin(2 * np.pi * np.cumsum(f0) / SR) * env_ad(n, 0.002, 0.11 * heavy)
    slap = filt(r.standard_normal(n), "bp", (300, 2600)) * env_ad(n, 0.001, 0.035)
    sand = filt(r.standard_normal(n), "bp", (1500, 7000)) * env_ad(n, 0.004, 0.09) * smooth_noise(n, 60, seed + 4, 0.2, 1) * grit
    k = int(18 * grit) + 2
    times = 0.01 + r.gamma(1.4, 0.05, k)
    g = grains(n, times, r.uniform(1200, 4200, k), r.uniform(0.2, 0.8, k), r.uniform(0.002, 0.006, k), r.uniform(-0.5, 0.5, k), seed + 5, 0.4)
    out = stereo(body * 1.4 + slap * 0.7 + sand, 0.4) + g * 0.3 * grit
    return norm(out, -1)


def step_light(seed):
    n = n_(0.22)
    r = rng(seed)
    tap = filt(r.standard_normal(n), "bp", (900, 4200)) * env_ad(n, 0.0008, 0.012)
    t = t_(n)
    low = np.sin(2 * np.pi * 130 * t) * env_ad(n, 0.001, 0.02)
    sand = filt(r.standard_normal(n), "bp", (2500, 8000)) * env_ad(n, 0.003, 0.03) * 0.4
    return norm(stereo(tap + low * 0.6 + sand, 0.3), -2)


def skid(sec=0.6, seed=41):
    n = n_(sec)
    r = rng(seed)
    t = t_(n)
    scrape = filt(r.standard_normal(n), "bp", (600, 5200)) * smooth_noise(n, 70, seed + 1, 0.3, 1.0) * np.interp(t, [0, 0.03, sec * 0.6, sec], [0, 1, 0.5, 0])
    return norm(stereo(scrape, 0.6), -2)


def whoosh(sec=0.7, seed=51, lo=250, hi=2600, peak=0.4):
    n = n_(sec)
    r = rng(seed)
    t = t_(n)
    w = r.standard_normal(n)
    # sweep by crossfading three bands
    k = np.clip(t / sec, 0, 1)
    pos = np.where(k < peak, k / peak, 1 - (k - peak) / (1 - peak))
    b1 = filt(w, "bp", (lo, lo * 2.2)) * (1 - pos)
    b2 = filt(w, "bp", (lo * 2.2, hi * 0.6)) * pos
    b3 = filt(w, "bp", (hi * 0.6, hi)) * pos ** 2
    e = np.where(k < peak, (k / peak) ** 2, np.exp(-(k - peak) / (1 - peak) * 4))
    mono = (b1 + b2 + b3 * 0.6) * e
    return norm(pan(mono, np.linspace(0.35, -0.35, n)), -2)


def fire_core(n, seed, lo=180, hi=1800, turb=14):
    r = rng(seed)
    w = r.standard_normal(n)
    am = 0.55 + 0.45 * smooth_noise(n, turb, seed + 1) * smooth_noise(n, turb * 0.37, seed + 2)
    roar = filt(w, "bp", (lo, hi)) * am
    rum = filt(r.standard_normal(n), "lp", 140) * am * 0.9
    return roar + rum


def crackles(n, rate, seed, lo=1500, hi=6500, amp=1.0):
    r = rng(seed)
    sec = n / SR
    k = int(rate * sec)
    times = np.sort(r.uniform(0, sec, k))
    return grains(n, times, r.uniform(lo, hi, k), r.uniform(0.15, 1.0, k) * amp, r.uniform(0.0008, 0.003, k), r.uniform(-0.6, 0.6, k), seed + 7, 0.6)


def ignite(sec=1.1, seed=61):
    n = n_(sec)
    t = t_(n)
    r = rng(seed)
    w = r.standard_normal(n)
    k = t / 0.45
    sweep = filt(w, "bp", (220, 900)) * np.clip(1 - k, 0, 1) + filt(w, "bp", (900, 3200)) * np.clip(1 - abs(k - 0.35) * 2.2, 0, 1)
    whoomp = sweep * env_ad(n, 0.02, 0.22)
    thump = np.sin(2 * np.pi * 58 * t) * env_ad(n, 0.004, 0.09)
    roar = fire_core(n, seed + 3) * np.interp(t, [0, 0.08, 0.35, sec], [0, 0.6, 0.35, 0.05])
    c = crackles(n, 40, seed + 5)
    out = stereo(whoomp * 1.2 + thump * 0.8 + roar, 0.8) + c * np.interp(t, [0, 0.1, sec], [0, 0.5, 0.1])[:, None]
    return norm(out, -1)


def roar(sec, seed, attack, release, crack=60, jet=0.0, lo=180, hi=1800):
    n = n_(sec)
    t = t_(n)
    r = rng(seed)
    e = np.interp(t, [0, attack, sec - release, sec], [0, 1, 0.85, 0])
    core = fire_core(n, seed, lo, hi) * e
    hiss = filt(r.standard_normal(n), "bp", (2500, 9000)) * e * jet
    c = crackles(n, crack, seed + 9) * e[:, None] * 0.5
    return norm(stereo(core + hiss, 0.9) + c, -1)


def fire_bed(sec, seed=71):
    n = n_(sec)
    t = t_(n)
    core = fire_core(n, seed, 250, 1400, turb=9) * 0.35
    c = crackles(n, 9, seed + 2, 1800, 6000, 0.6)
    out = stereo(core, 0.9) + c * 0.6
    e = np.interp(t, [0, 0.4, sec - 0.6, sec], [0, 1, 1, 0])
    return norm(out * e[:, None], -6)


def finger_flame(sec=3.2, seed=81):
    n = n_(sec)
    t = t_(n)
    r = rng(seed)
    flutter = filt(r.standard_normal(n), "bp", (300, 1600)) * (0.5 + 0.5 * np.sin(2 * np.pi * 7.3 * t) ** 2) * smooth_noise(n, 6, seed + 1, 0.5, 1)
    c = crackles(n, 14, seed + 3, 2500, 7000, 0.5)
    e = np.interp(t, [0, 0.25, sec - 0.5, sec], [0, 1, 0.9, 0.0])
    return norm((stereo(flutter * 0.6, 0.5) + c) * e[:, None], -4)


def crumble(sec=3.6, seed=91):
    n = n_(sec)
    t = t_(n)
    r = rng(seed)
    rum = filt(r.standard_normal(n), "lp", 120) * 2.0 * np.interp(t, [0, 0.3, 2.5, sec], [0, 1, 0.7, 0])
    gr = filt(r.standard_normal(n), "bp", (120, 900)) * smooth_noise(n, 30, seed + 1, 0.2, 1) ** 2 * np.interp(t, [0, 0.2, 2.6, sec], [0, 1, 0.5, 0])
    k = 260
    times = r.uniform(0.05, sec - 0.4, k)
    g = grains(n, times, r.uniform(600, 3000, k), r.uniform(0.2, 1.0, k), r.uniform(0.004, 0.014, k), r.uniform(-0.8, 0.8, k), seed + 2, 0.5)
    hits = np.zeros(n)
    for i, t0 in enumerate([0.25, 0.7, 1.3, 1.9]):
        i0 = int(t0 * SR)
        L = n - i0
        tt = np.arange(L) / SR
        hits[i0:] += np.sin(2 * np.pi * (60 - i * 6) * tt) * np.exp(-tt / 0.12)
    return norm(stereo(rum + gr + hits * 0.8, 0.8) + g * 0.45, -1)


def cloth(sec=0.9, seed=101):
    n = n_(sec)
    t = t_(n)
    r = rng(seed)
    f = filt(r.standard_normal(n), "bp", (200, 1500)) * (0.4 + 0.6 * (np.sin(2 * np.pi * 21 * t) > 0)) * np.interp(t, [0, 0.1, 0.6, sec], [0, 1, 0.5, 0])
    return norm(stereo(f, 0.5), -6)


def thunder(sec, seed, near=1.0):
    """a lightning crack (bright, ragged, a few aftershocks) and the long rumble behind it"""
    n = n_(sec)
    t = t_(n)
    r = rng(seed)
    w = r.standard_normal(n)
    crack = filt(w, "hp", 1400) * env_ad(n, 0.0005, 0.03 + 0.03 * near)
    k = int(40 * near) + 6
    times = np.sort(r.gamma(1.3, 0.05, k))
    after = grains(n, times, r.uniform(1800, 7000, k), r.uniform(0.3, 1.0, k) * np.exp(-times * 6), r.uniform(0.001, 0.004, k), r.uniform(-0.8, 0.8, k), seed + 1, 0.7)
    body = filt(r.standard_normal(n), "bp", (120, 900)) * env_ad(n, 0.004, 0.18)
    rum = filt(r.standard_normal(n), "lp", 160 if near > 0.5 else 110) * smooth_noise(n, 5, seed + 2, 0.35, 1.0)
    rum *= np.interp(t, [0, 0.06, 0.5, sec * 0.7, sec], [0, 1, 0.75, 0.35, 0]) * 2.6
    out = stereo(crack * 1.3 * near + body * 0.9 + rum, 0.9) + after * 0.6 * near
    return norm(out, -1)


def zap(sec, seed, hum=100.0, rate=55, sweep=None):
    """electric crackle: buzzing hum gated at random plus sharp ticks"""
    n = n_(sec)
    t = t_(n)
    r = rng(seed)
    ph = 2 * np.pi * np.cumsum(hum * (1 + 0.04 * smooth_noise(n, 9, seed + 1, -1, 1))) / SR
    buzz = np.sign(np.sin(ph)) * 0.5 + np.sin(ph * 3) * 0.3
    gate = (smooth_noise(n, 22, seed + 2) > 0.55).astype(float)
    gate = filt(gate, "lp", 120)
    buzz = filt(buzz, "bp", (250, 3800)) * gate
    if sweep:
        f = np.interp(t, [0, sec], sweep)
        hiss = filt(r.standard_normal(n), "bp", (1500, 8000)) * (0.5 + 0.5 * np.sin(2 * np.pi * np.cumsum(f) / SR))
    else:
        hiss = filt(r.standard_normal(n), "bp", (2500, 9000)) * gate * 0.5
    ticks = crackles(n, rate, seed + 3, 2500, 9000, 1.0)
    e = np.interp(t, [0, 0.03, sec - 0.15, sec], [0, 1, 0.9, 0])
    return norm((stereo(buzz * 0.7 + hiss * 0.35, 0.7) + ticks * 0.8) * e[:, None], -2)


# ---------------------------------------------------------------- the cue sheet
# (name, film time of the picture event, seconds from file start to its hit, volume)
def build():
    os.makedirs(OUT, exist_ok=True)
    files = {}

    def make(name, fn):
        if name not in files:
            x = fn()
            files[name] = (write_mp3(name, x), len(x) / SR)
        return name

    make("wind-bed", lambda: wind_bed(60.0))
    make("fire-bed", lambda: fire_bed(53.9))
    make("pebble-rattle", rattle)
    make("pebble-clinks", clinks)
    make("rock-burst-a", lambda: rock_burst(2.4, 11, 1.0, 0.5))
    make("rock-burst-b", lambda: rock_burst(2.4, 12, 0.85, 0.35))
    make("rock-burst-c", lambda: rock_burst(2.6, 13, 1.15, 0.6))
    make("rock-rocket", lambda: rock_burst(2.6, 14, 0.75, 1.3))
    make("rock-grind-swell", lambda: grind(5.3, 21, swell=True))
    make("rock-grind", lambda: grind(1.3, 22))
    make("rock-stop", lambda: thud(1.0, 32, 52, 1.6, 0.9))
    make("palm-slam", lambda: thud(0.8, 31, 68, 1.2, 0.8))
    make("heavy-step-1", lambda: thud(0.5, 33, 62, 0.8, 0.5))
    make("heavy-step-2", lambda: thud(0.5, 34, 58, 0.8, 0.6))
    make("heavy-land", lambda: thud(1.1, 35, 50, 1.8, 1.0))
    make("body-sit", lambda: thud(0.7, 36, 64, 0.9, 0.6))
    for i in range(4):
        make("light-step-%d" % (i + 1), lambda i=i: step_light(300 + i))
    make("light-land", lambda: thud(0.45, 37, 110, 0.5, 0.6))
    make("sand-skid", skid)
    make("whoosh-hop", lambda: whoosh(0.55, 51, 300, 2400, 0.45))
    make("whoosh-jump", lambda: whoosh(0.8, 52, 220, 2200, 0.4))
    make("whoosh-flip", lambda: whoosh(1.5, 53, 180, 2000, 0.5))
    make("whoosh-heavy", lambda: whoosh(0.8, 54, 140, 1500, 0.45))
    make("fire-ignite", ignite)
    make("fire-run", lambda: roar(1.0, 62, 0.5, 0.12, 50, 0.2))
    make("fire-burst", lambda: roar(1.5, 63, 0.02, 1.0, 120, 0.25, 160, 2200))
    make("fire-flare", lambda: ignite(0.6, 64))
    make("fire-wave", lambda: roar(1.35, 65, 0.12, 0.25, 90, 0.5, 140, 2400))
    make("ground-fire", lambda: roar(3.4, 66, 0.15, 1.2, 110, 0.05, 220, 1600))
    make("finger-flame", finger_flame)
    make("pillars-crumble", crumble)
    make("pebbles-fall", lambda: rock_burst(1.2, 92, 1.6, 0.05))
    make("scarf-slip", cloth)
    make("fire-splat", lambda: roar(0.9, 69, 0.008, 0.75, 150, 0.35, 160, 2600))
    make("stone-lift", lambda: grind(0.7, 24))
    make("rock-whizz", lambda: whoosh(0.32, 55, 700, 5200, 0.7))
    make("rock-smash", lambda: rock_burst(1.0, 93, 1.9, 0.04))
    make("thunder-far", lambda: thunder(2.0, 201, 0.45))
    make("thunder-near", lambda: thunder(1.75, 202, 1.0))
    make("electric-crackle", lambda: zap(1.7, 211))
    make("eye-zing", lambda: zap(0.45, 212, 140, 90, (40, 9)))

    F = 1.0 / FPS
    cues = []

    def cue(name, at, hit=0.0, vol=1.0, dur=None):
        start = max(0.0, at - hit + F)
        length = files[name][1]
        if dur is not None:
            length = min(length, dur)
        cues.append({"name": name, "start": round(start, 3), "dur": round(min(length, 60 - start), 3), "vol": vol})

    cue("wind-bed", 0.0 - F, 0, 0.95)
    cue("fire-bed", 2.75, 0.0, 0.34)
    cue("pebble-clinks", 0.8, 0.0, 0.32)
    cue("fire-ignite", 2.72, 0.02, 0.85)
    # S2
    for i, tt in enumerate([5.03, 5.3, 5.57]):
        cue("light-step-%d" % (i % 4 + 1), tt, 0.0, 0.45)
    cue("palm-slam", 5.4, 0.004, 0.95)
    cue("pebble-rattle", 5.6, 0.0, 1.0)            # the sign, first time
    cue("whoosh-jump", 6.45, 0.25, 0.4)
    cue("rock-burst-a", 6.6, 0.004, 1.0)
    cue("light-land", 7.35, 0.002, 0.45)
    cue("light-step-2", 8.25, 0.0, 0.3)
    cue("rock-grind", 9.5, 0.1, 0.5)
    # S3
    for i, tt in enumerate([11.6, 11.9, 12.2]):
        cue("light-step-%d" % ((i + 2) % 4 + 1), tt, 0.0, 0.45)
    cue("fire-run", 11.45, 0.0, 0.5)
    cue("rock-burst-b", 11.95, 0.004, 0.85)
    cue("fire-burst", 12.3, 0.02, 1.0)
    cue("rock-stop", 12.3, 0.004, 0.55)
    cue("whoosh-jump", 12.38, 0.25, 0.32)
    cue("sand-skid", 12.95, 0.0, 0.5)
    cue("light-step-3", 14.45, 0.0, 0.3)
    # Api's fireball jabs splash on the wall
    for tl, th in [(14.88, 15.08), (15.12, 15.32)]:
        cue("fire-flare", tl, 0.02, 0.5)
        cue("whoosh-hop", th, 0.25, 0.3)
        cue("fire-splat", th, 0.01, 0.85)
    cue("rock-grind", 15.4, 0.1, 0.5)
    # Tanah's two stones: one swatted in a burst of fire, one ducked
    cue("stone-lift", 15.6, 0.05, 0.45)
    cue("whoosh-heavy", 16.06, 0.3, 0.35)
    cue("rock-whizz", 16.28, 0.22, 0.55)
    cue("rock-smash", 16.28, 0.004, 0.75)
    cue("fire-flare", 16.28, 0.02, 0.5)
    cue("whoosh-heavy", 16.2, 0.3, 0.3)
    cue("rock-whizz", 16.42, 0.22, 0.6)
    cue("light-step-1", 16.36, 0.0, 0.3)
    cue("light-step-2", 16.8, 0.0, 0.25)
    # S4
    for (tp, tl, b) in [(17.5, 17.9, "rock-burst-c"), (19.3, 19.7, "rock-burst-a"), (21.1, 21.55, "rock-burst-b")]:
        cue("whoosh-hop", tp - 0.1, 0.25, 0.28)
        cue(b, tp, 0.004, 0.9)
        cue("light-land", tl, 0.002, 0.4)
    cue("light-step-4", 21.95, 0.0, 0.2)
    # S5 - the sign again: the same rattle
    cue("rock-grind", 24.35, 0.05, 0.18)
    cue("pebble-rattle", 24.55, 0.0, 1.0)
    cue("fire-flare", 28.55, 0.02, 0.55)
    # S6
    cue("heavy-step-1", 30.7, 0.003, 0.5)
    cue("light-step-1", 31.02, 0.0, 0.35)
    cue("whoosh-heavy", 31.8, 0.3, 0.35)
    cue("rock-grind-swell", 32.0, 0.0, 0.75)
    # S7
    cue("rock-rocket", 37.0, 0.004, 1.0)
    cue("rock-stop", 38.32, 0.004, 0.8)
    cue("whoosh-flip", 38.6, 0.5, 0.5)
    for i, tt in enumerate([42.42, 43.02, 43.72, 44.32]):
        cue("heavy-step-%d" % (i % 2 + 1), tt, 0.003, 0.4)
    # S8
    cue("fire-wave", 45.36, 0.1, 1.0)
    cue("ground-fire", 45.6, 0.1, 0.7)
    cue("whoosh-heavy", 46.4, 0.3, 0.45)
    cue("heavy-land", 47.3, 0.004, 1.0)
    cue("light-land", 47.61, 0.002, 0.5)
    cue("pebbles-fall", 48.15, 0.05, 0.4)
    cue("pillars-crumble", 49.2, 0.2, 0.55)
    cue("heavy-step-2", 53.1, 0.003, 0.3)
    # S9
    cue("body-sit", 55.3, 0.003, 0.5)
    cue("scarf-slip", 55.35, 0.05, 0.6)
    cue("finger-flame", 57.0, 0.1, 0.55)
    # the next challenger: a far strike, then the one that brings him
    cue("thunder-far", 58.0, 0.0, 0.75)
    cue("thunder-near", 58.3, 0.0, 1.0)
    cue("electric-crackle", 58.32, 0.0, 0.5)
    cue("eye-zing", 59.38, 0.0, 0.55)

    # lanes: wind on 1, fire bed on 2, effects packed from 3 so overlapping clips never share a lane
    lanes = []
    for c in sorted(cues, key=lambda c: c["start"]):
        if c["name"] == "wind-bed":
            c["lane"] = 1
            continue
        if c["name"] == "fire-bed":
            c["lane"] = 2
            continue
        for li, end in enumerate(lanes):
            if c["start"] >= end:
                lanes[li] = c["start"] + c["dur"]
                c["lane"] = 3 + li
                break
        else:
            lanes.append(c["start"] + c["dur"])
            c["lane"] = 3 + len(lanes) - 1
    cues.sort(key=lambda c: (c["start"], c["lane"]))

    # write the clips into index.html
    idx = os.path.join(ROOT, "index.html")
    html = open(idx).read()
    lines = []
    count = {}
    for c in cues:
        count[c["name"]] = count.get(c["name"], 0) + 1
        cid = "sfx-%s-%d" % (c["name"], count[c["name"]])
        lines.append(
            '      <audio id="%s" class="clip" src="assets/sfx/%s.mp3" data-start="%.3f" data-duration="%.3f" '
            'data-track-index="%d" data-volume="%.2f"></audio>' % (cid, c["name"], c["start"], c["dur"], c["lane"], c["vol"])
        )
    block = "<!-- sfx:begin -->\n" + "\n".join(lines) + "\n      <!-- sfx:end -->"
    html = re.sub(r"<!-- sfx:begin -->.*?<!-- sfx:end -->", lambda m: block, html, flags=re.S)
    open(idx, "w").write(html)
    json.dump(cues, open(os.path.join(OUT, "cues.json"), "w"), indent=1)
    print("%d files, %d clips, %d effect lanes" % (len(files), len(cues), len(lanes)))


if __name__ == "__main__":
    build()
