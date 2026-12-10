#!/usr/bin/env python3
"""Bunyi SEMENTARA untuk pratonton Ep 2 (disintesis, tanpa kredit ElevenLabs).

Guna: python3 resit-ep2/bunyi_pratonton.py resit-ep2/assets/audio/pratonton.wav
"""
import sys
from pathlib import Path

import numpy as np

AKAR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(AKAR / "tools"))
sys.path.insert(0, str(AKAR / "resit-ep1"))
from sfx import SR, chime, place, thump, tick, whoosh, write_wav  # noqa: E402
from bunyi_pratonton import band, db_peak, dengung, hon, hujan, letup, masa, norm, st  # noqa: E402

DUR, HITAM = 41.0, 39.5
rng = np.random.default_rng(7)


def deru(s):                      # lori meluncur: bunyi rendah yang naik lalu jatuh (Doppler kasar)
    t = masa(s)
    sampul = np.exp(-((t - s * .45) / (s * .22)) ** 2)
    m = band(rng.standard_normal(len(t)), 40, 900) + .6 * np.sin(2 * np.pi * np.cumsum(90 - 40 * t / s) / SR)
    return st(norm(m * sampul), .02)


def nafas(s, kadar=1.4):          # tercungap-cungap: hembusan desir berulang
    t = masa(s)
    m = band(rng.standard_normal(len(t)), 300, 2500) * np.clip(np.sin(np.pi * t * kadar), 0, 1) ** 3
    return st(norm(m))


def bisik(s):                     # bisikan ghaib: desir bersuara yang berdenyut, makin kuat
    t = masa(s)
    m = sum(band(rng.standard_normal(len(t)), lo, lo * 2.5) * (.5 + .5 * np.sin(2 * np.pi * f * t + p))
            for lo, f, p in ((700, 3.1, 0), (1100, 4.7, 1), (1600, 2.3, 2), (2200, 5.9, 3)))
    return st(norm(m * (t / s) ** 1.5), .018)


def main(out):
    trek = np.zeros((int(DUR * SR), 2))
    # 0–4: masa terhenti — BOOM + detik jam perlahan, tiada hujan
    place(trek, thump(1.4), .05, -2)
    for a in (.9, 2.1, 3.3):
        place(trek, tick(900), a, -14)
    # 4: masa bergerak semula
    place(trek, whoosh(.7, seed=2), 3.75, -6)
    place(trek, hujan(HITAM - 4, 250, 7000, 5), 4, -19)
    place(trek, deru(1.8), 4.6, -3)
    place(trek, hon(1.0), 4.9, -10)
    place(trek, letup(.9, 200, 6000, 4), 5.6, -7)          # percikan air
    place(trek, thump(.4), 5.3, -8)                         # jatuh ke tepi jalan
    # 8–12: nafas tercungap
    place(trek, nafas(4.0), 8.0, -15)
    # 12–22: kertas terbakar tanpa api + chime bila "Baki Masa" muncul + detik lembut
    t = masa(5.0)
    place(trek, st(norm(band(rng.standard_normal(len(t)), 3000, 11000) * (rng.random(len(t)) > .995) * 6
                        + .15 * band(rng.standard_normal(len(t)), 1500, 6000))), 12.8, -20)
    place(trek, chime(1567.98, 2.2), 16.4, -12)
    place(trek, chime(783.99, 2.6), 16.45, -16)
    for a in np.arange(18.0, 22.0, 1.0):
        place(trek, tick(1500), a, -22)
    # 22–32: dengung suspen di bawah dialog
    place(trek, dengung(10), 22, -24)
    # 32–39.5: lampu padam (klik elektrik), bisikan ghaib naik
    for a in (32.6, 33.3, 34.0, 34.7):
        place(trek, letup(.12, 60, 3000, 30), a, -10)
    place(trek, dengung(HITAM - 32), 32, -20)
    place(trek, bisik(HITAM - 34), 34, -14)
    # potong ke hitam: senyap + satu dentum
    trek[int(HITAM * SR):] = 0
    place(trek, thump(1.2), HITAM, -3)
    trek *= db_peak(trek)
    write_wav(out, trek)


if __name__ == "__main__":
    main(sys.argv[1])
