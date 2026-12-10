#!/usr/bin/env python3
"""Kesan bunyi 45 s untuk promo Omega-3, guna semula tools/sfx.py dari sesi lepas.

Jalankan: python3 omega3/sfx_plan.py  ->  omega3/assets/audio/sfx.wav
Masa = permulaan babak (index.html) + masa dalam babak (compositions/sN.html).
"""
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "tools"))
from sfx import NOTES, SR, chime, place, thump, tick, whoosh, write_wav  # noqa: E402

D = 45.0
S = {1: 0, 2: 6.3, 3: 12.7, 4: 19.7, 5: 27.3, 6: 32.0, 7: 38.5}
track = np.zeros((int(D * SR), 2))

# Gelombang tanah liat di setiap pertukaran babak (mula 0.5 s sebelum potongan)
for i, cut in enumerate([S[k] for k in range(2, 8)]):
    place(track, whoosh(0.9, seed=20 + i), cut - 0.55, -14)

# Teks dan cip masuk: tick lembut
for t in [S[1] + 0.0, S[1] + 3.5, S[2] + 4.9, S[3] + 4.4, S[3] + 5.4, S[4] + 3.5,
          S[5] + 2.2, S[5] + 3.4, S[6] + 4.0, S[6] + 5.2, S[7] + 2.3]:
    place(track, tick(1300), t + 0.08, -24)

# Hentakan tanah liat
place(track, thump(), S[1] + 2.62, -12)          # titisan emas mendarat
place(track, thump(), S[2] + 2.05, -13)          # pin Peru
place(track, thump(), S[6] + 1.15, -9)           # botol mendarat
for t in (2.3, 2.55, 2.8):                       # kapsul
    place(track, thump(0.3), S[6] + t + 0.5, -18)

# Degupan jantung (babak 4), sangat perlahan
t = 1.2
while t < 7.6 - 0.3:
    place(track, thump(0.3), S[4] + t, -20)
    place(track, thump(0.25), S[4] + t + 0.22, -26)
    t += 0.86

# Loceng: Omega-3, DHA, produk, penutup
place(track, chime(NOTES[0], 2.0), S[1] + 0.3, -20)
place(track, chime(NOTES[2], 1.6), S[5] + 0.35, -21)
place(track, chime(NOTES[4], 2.2), S[6] + 1.2, -17)
place(track, chime(NOTES[3], 2.4), S[7] + 1.4, -18)
place(track, chime(NOTES[5], 2.6), S[7] + 1.55, -22)

# Ekor gema ringkas, kemudian pudar di hujung
tail = track.copy()
for delay, g in ((0.12, -16), (0.25, -22)):
    place(track, tail, delay, g)
track *= np.clip((D - np.arange(len(track)) / SR) / 1.0, 0, 1)[:, None]
track /= max(1.0, np.abs(track).max() / 0.89)   # elak klip

assert track.shape == (int(D * SR), 2) and np.abs(track).max() <= 0.9
out = os.path.join(HERE, "assets", "audio", "sfx.wav")
os.makedirs(os.path.dirname(out), exist_ok=True)
write_wav(out, track)
print(out, f"{D:.0f}s peak={np.abs(track).max():.2f}")
