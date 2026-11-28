#!/usr/bin/env python3
"""Check a rendered roleplay video line by line against the source clips.

For every line it measures, comparing the final video with the source clip:
  - audio offset (ms): cross-correlation of the two soundtracks
  - picture offset (frames): cross-correlation of the motion in the frame
  - frozen picture: the longest run of repeated frames, in the final video and in the source
A line is in sync when both offsets are about zero. Freezes that exist only in the final
video point at the edit; freezes that also exist in the source are in the recording.

Usage: python3 tools/verify_sync.py final.mp4 edl.json timeline.json
(timeline.json is written by render_full.py next to overlay.ass)
"""
import json
import subprocess
import sys

import numpy as np

FPS, SR = 30, 8000


def audio(path, start, dur):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{start:.6f}", "-t", f"{dur:.6f}", "-i", path,
                          "-vn", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
                         capture_output=True).stdout
    return np.frombuffer(raw, np.float32)


def frames(path, start, dur, crop):
    """Grey 96x54 frames at 30 fps; crop = (x, y, w, h) as fractions of the picture."""
    x, y, w, h = crop
    vf = (f"fps={FPS},crop=iw*{w}:ih*{h}:iw*{x}:ih*{y},scale=96:54,format=gray")
    # seek half a frame in, so millisecond rounding can never pick the neighbouring frame
    start += 0.5 / FPS
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{start:.6f}", "-t", f"{dur - 1 / FPS:.6f}", "-i", path,
                          "-vf", vf, "-f", "rawvideo", "-"], capture_output=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, 54, 96).astype(np.float32)


def best_lag(a, b, max_lag):
    """Lag (in samples) that best aligns b to a; positive = b is late."""
    n = min(len(a), len(b))
    a, b = a[:n] - a[:n].mean(), b[:n] - b[:n].mean()
    if n < 4 or not a.any() or not b.any():
        return 0, 0.0
    best, score = 0, -1e9
    for lag in range(-max_lag, max_lag + 1):
        if lag >= 0:
            x, y = a[:n - lag], b[lag:]
        else:
            x, y = a[-lag:], b[:n + lag]
        c = float(np.dot(x, y) / (np.linalg.norm(x) * np.linalg.norm(y) + 1e-9))
        if c > score:
            best, score = lag, c
    return best, score


def envelope(x, hop):
    n = len(x) // hop
    return np.sqrt((x[:n * hop].reshape(n, hop) ** 2).mean(1))


def longest_freeze(fr):
    if len(fr) < 2:
        return 0
    diff = np.abs(np.diff(fr, axis=0)).mean((1, 2))
    run = best = 0
    for v in diff:
        run = run + 1 if v < 0.15 else 0
        best = max(best, run)
    return best


def main(final, edl_path, timeline_path):
    segs = {s["line"]: s for s in json.load(open(edl_path))["segments"]}
    timeline = json.load(open(timeline_path))
    bad = 0
    print(f"{'line':>4} {'speaker':8} {'audio ms':>8} {'video fr':>8} {'freeze out/src':>14}")
    for item in timeline:
        if item["kind"] != "seg":
            continue
        s = segs[item["line"]]
        t0, d = item["start"], item["dur"]
        # audio: soundtrack envelopes at 1 ms resolution, +-300 ms
        a_out, a_src = audio(final, t0, d), audio(s["clip"], s["start"], d)
        lag_a, _ = best_lag(envelope(a_src, SR // 1000), envelope(a_out, SR // 1000), 300)
        # picture: motion energy in the middle of the frame (no subtitles / chips), +-10 frames
        mid = (0.25, 0.15, 0.5, 0.6)
        f_out, f_src = frames(final, t0, d, mid), frames(s["clip"], s["start"], d, mid)
        m_out = np.abs(np.diff(f_out, axis=0)).mean((1, 2))
        m_src = np.abs(np.diff(f_src, axis=0)).mean((1, 2))
        lag_v, score = best_lag(m_src, m_out, 10)
        fz_out, fz_src = longest_freeze(f_out), longest_freeze(f_src)
        flag = abs(lag_a) > 20 or (abs(lag_v) > 1 and score > 0.3) or fz_out > max(fz_src, 2) + 2
        bad += flag
        print(f"L{s['line']:02d}  {s['speaker']:8} {lag_a:8d} {lag_v:8d} {fz_out:6d}/{fz_src:<6d}"
              f"{'  <-- check' if flag else ''}", flush=True)
    print(f"lines flagged: {bad}")


if __name__ == "__main__":
    main(*sys.argv[1:4])
