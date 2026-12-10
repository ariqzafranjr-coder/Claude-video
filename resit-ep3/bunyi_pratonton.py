#!/usr/bin/env python3
"""Bunyi SEMENTARA untuk pratonton Ep 3 (disintesis, tanpa kredit ElevenLabs), termasuk piano ringkas.

Guna: python3 resit-ep3/bunyi_pratonton.py resit-ep3/assets/audio/pratonton.wav
"""
import sys
from pathlib import Path

import numpy as np

AKAR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(AKAR / "tools"))
sys.path.insert(0, str(AKAR / "resit-ep1"))
from sfx import SR, chime, place, thump, tick, whoosh, write_wav  # noqa: E402
from bunyi_pratonton import band, db_peak, dengung, hon, hujan, letup, masa, norm, st  # noqa: E402

DUR = 46.5
rng = np.random.default_rng(11)


def bisik(s):
    t = masa(s)
    m = sum(band(rng.standard_normal(len(t)), lo, lo * 2.5) * (.5 + .5 * np.sin(2 * np.pi * f * t + p))
            for lo, f, p in ((700, 3.1, 0), (1100, 4.7, 1), (1600, 2.3, 2)))
    return st(norm(m), .018)


def piano(hz, s=3.0):             # nada piano kasar: harmonik dengan reput eksponen
    t = masa(s)
    m = sum(a * np.sin(2 * np.pi * hz * n * t) * np.exp(-t * (1.2 + n * .9)) for n, a in ((1, 1), (2, .45), (3, .2), (4, .08)))
    return st(norm(m * np.minimum(1, t / .004)), .008)


def kicau(s=.35):                 # kicauan burung: sapuan frekuensi pantas
    t = masa(s)
    f = 3200 + 1400 * np.sin(2 * np.pi * 14 * t) * np.exp(-t * 4)
    return st(norm(np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t / s) ** 2))


def main(out):
    trek = np.zeros((int(DUR * SR), 2))
    hj = hujan(31, 250, 7000, 8)
    hj *= np.clip((31 - np.arange(len(hj)) / SR) / 3, 0, 1)[:, None]       # hujan reda 28–31
    place(trek, hj, 0, -19)
    # 0–4: larian dalam lopak + bisikan + dengung dramatik naik
    for a in np.arange(0.05, 4.0, .27):
        place(trek, letup(.16, 150, 2500, 25), a, -11)
    place(trek, bisik(4.5), 0, -17)
    place(trek, dengung(15), 0, -15)
    # 4–15: jalan mati, detik setiap saat kiraan berubah
    place(trek, thump(.6), 4.0, -6)
    for i in range(1, 11):
        a = 5 + (28.5 - 5) * i / 10
        place(trek, tick(1500 if i < 8 else 2100), a, -16 + (i > 7) * 4)
    place(trek, bisik(11), 4, -21)
    # 15: rampasan
    place(trek, whoosh(.45, seed=7), 15.2, -8)
    # 18.5–20.6: kilas balik — hon + tayar, tenggelam
    place(trek, hon(1.6), 18.6, -18)
    place(trek, letup(1.2, 300, 1500, 2), 19.4, -16)
    place(trek, dengung(12), 16.4, -25)
    # 28.5: koyak + letupan cahaya
    place(trek, letup(.35, 1500, 9000, 10), 28.5, -6)
    place(trek, thump(1.6), 29.8, -2)
    place(trek, whoosh(1.2, seed=9), 29.5, -6)
    for hz, a in ((1046.5, 29.85), (1318.5, 29.95), (1567.98, 30.05)):
        place(trek, chime(hz, 3.0), a, -14)
    # 30–45: piano menyentuh hati (A minor → C → F → G → C)
    nada = [(220, 440, 523.25), (261.63, 523.25, 659.25), (174.61, 440, 523.25), (196, 493.88, 587.33), (261.63, 523.25, 659.25)]
    for b, (bas, n1, n2) in enumerate(nada):
        a0 = 30.6 + b * 2.9
        place(trek, piano(bas, 3.5), a0, -14)
        place(trek, piano(n1, 2.5), a0 + .7, -17)
        place(trek, piano(n2, 2.5), a0 + 1.45, -18)
    place(trek, piano(523.25, 4), 45.1, -15)
    # 38–45: pagi — kicauan burung + deruan kereta jauh
    for a in (38.4, 38.9, 39.8, 40.6, 41.9, 42.5, 43.7):
        place(trek, kicau(), a, -20)
    t = masa(7)
    place(trek, st(norm(band(rng.standard_normal(len(t)), 60, 400)) * np.sin(np.pi * t / 7)), 38, -28)
    n = int(44.4 * SR); m = int(45.6 * SR)                                     # fade out
    trek[n:m] *= np.linspace(1, .5, m - n)[:, None]
    trek *= db_peak(trek)
    write_wav(out, trek)


if __name__ == "__main__":
    main(sys.argv[1])
