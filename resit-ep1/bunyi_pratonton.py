#!/usr/bin/env python3
"""Bunyi SEMENTARA untuk pratonton Ep 1 (disintesis, tanpa kredit ElevenLabs).

Hujan, printer resit, degupan jantung, whoosh, koyak, loceng pintu, dengung suspen, detik jam,
tapak kaki, hon lori dan tayar menjerit. Diganti dengan kesan bunyi ElevenLabs bila suara dijana.

Guna: python3 resit-ep1/bunyi_pratonton.py resit-ep1/assets/audio/pratonton.wav
"""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "tools"))
from sfx import SR, chime, place, thump, tick, whoosh, write_wav  # noqa: E402

DUR, HITAM = 35.0, 33.4
rng = np.random.default_rng(3)


def band(x, lo, hi):
    """Penapis jalur FFT (cepat untuk klip panjang)."""
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    X[(f < lo) | (f > hi)] = 0
    return np.fft.irfft(X, len(x))


def norm(x):
    return x / (np.abs(x).max() + 1e-9)


def st(mono, lebar=0.0):
    d = int(lebar * SR)
    kanan = np.concatenate([np.zeros(d), mono[:len(mono) - d]]) if d else mono
    return np.stack([mono, kanan], 1)


def masa(s):
    return np.arange(int(s * SR)) / SR


def hujan(s, lo, hi, seed):
    r = np.random.default_rng(seed)
    a = norm(band(r.standard_normal(int(s * SR)), lo, hi))
    b = norm(band(r.standard_normal(int(s * SR)), lo, hi))
    return np.stack([a, b], 1)


def buzz(s=0.18):
    t = masa(s)
    sq = np.sign(np.sin(2 * np.pi * 140 * t)) * 0.5 + band(rng.standard_normal(len(t)), 2000, 7000)
    return st(norm(sq * np.minimum(1, t / .005) * np.minimum(1, (s - t) / .01)))


def letup(s, lo, hi, kadar):
    t = masa(s)
    return st(norm(band(rng.standard_normal(len(t)), lo, hi) * np.exp(-t * kadar)))


def dengung(s):
    t = masa(s)
    naik = np.clip(t / s, 0, 1) ** 1.5
    m = (np.sin(2 * np.pi * 55 * t) + .7 * np.sin(2 * np.pi * 82.6 * t) + .5 * np.sin(2 * np.pi * 110.4 * t)
         + .25 * np.sin(2 * np.pi * (440 + 3 * np.sin(2 * np.pi * 5 * t)) * t) * naik)
    m *= (0.35 + 0.65 * naik) * np.minimum(1, t / 2) * (1 + .15 * np.sin(2 * np.pi * .7 * t))
    return st(norm(m), .012)


def hon(s):
    t = masa(s)
    f = 1 + 0.03 * (t / s)
    saw = lambda hz: 2 * ((hz * f * t) % 1) - 1  # noqa: E731
    m = band(saw(311) + saw(370), 80, 3000) * np.clip(t / s * 1.6, .25, 1) ** 2
    return st(norm(m))


def jerit(s):
    t = masa(s)
    nada = np.sin(2 * np.pi * np.cumsum(2400 + 500 * np.sin(2 * np.pi * 9 * t) + 400 * t / s) / SR)
    m = 0.6 * nada + band(rng.standard_normal(len(t)), 1500, 5000)
    return st(norm(m * np.clip(t / .15, 0, 1)))


def main(out):
    trek = np.zeros((int(DUR * SR), 2))
    # hujan: di balik kaca → di luar
    place(trek, hujan(24.6, 300, 4000, 1), 0, -30)
    place(trek, hujan(3.4, 300, 6000, 2), 24.6, -25)
    place(trek, hujan(HITAM - 28, 200, 8000, 4), 28, -17)
    # printer zzt-zzt + krek, degupan, whoosh, koyak
    for k in range(7):
        place(trek, buzz(), k * 2.1 / 7, -16)
    place(trek, letup(.22, 1500, 9000, 18), 2.12, -9)
    for a in (2.35, 2.85, 3.3, 18.6, 19.1, 20.2, 20.7, 21.2):
        place(trek, thump(.4), a, -4)
        place(trek, thump(.35), a + .17, -10)
    place(trek, whoosh(.5, seed=4), 3.38, -9)
    place(trek, letup(.28, 2500, 10000, 12), 4.5, -14)
    # loceng pintu ding-dong
    place(trek, chime(1318.5, 1.6), 8.85, -10)
    place(trek, chime(1046.5, 2.0), 9.2, -10)
    # dengung suspen + barang diletak
    place(trek, dengung(28 - 10.4), 10.4, -16)
    place(trek, thump(.3), 11.45, -22)
    place(trek, thump(.3), 12.65, -22)
    for a in (16.2, 17.3):
        place(trek, chime(1567.98, 1.2), a, -24)
    # detik jam, semakin kuat
    for i, a in enumerate(np.arange(23.0, 24.6, 1 / 3)):
        place(trek, tick(1800), a, -18 + i * 1.5)
    # tapak kaki berlari dalam lopak
    for a in np.arange(28.0, 29.2, .26):
        place(trek, letup(.16, 150, 2500, 25), a, -12)
    # hon lori + tayar menjerit
    place(trek, hon(HITAM - 30.6), 30.6, -6)
    place(trek, jerit(HITAM - 31.8), 31.8, -9)
    # skrin hitam: semua senyap serta-merta, satu dentum rendah + dering telinga
    trek[int(HITAM * SR):] = 0
    place(trek, thump(1.2), HITAM, -3)
    t = masa(DUR - HITAM - .3)
    place(trek, st(np.sin(2 * np.pi * 3100 * t) * np.exp(-t * 1.2)), HITAM + .3, -34)
    trek *= db_peak(trek)
    write_wav(out, trek)


def db_peak(x, sasaran=-1.0):
    return 10 ** (sasaran / 20) / (np.abs(x).max() + 1e-9)


if __name__ == "__main__":
    main(sys.argv[1])
