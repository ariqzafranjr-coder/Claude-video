#!/usr/bin/env python3
"""Bring a render's mix to the social loudness target and copy the picture untouched.

  python3 tools/master.py renders/raw-delivery.mp4 renders/elemental-wars-ep01.mp4

A 4x-oversampled peak limiter first trims the few hardest transients (thunder, rock bursts) so
the two-pass ffmpeg loudnorm can stay linear (one gain for the whole film): -16 LUFS integrated,
under -1.5 dBTP. Prints the measured result of the output file, not the target.
"""
import json
import re
import subprocess
import sys

I, TP, LRA = -16.0, -1.5, 11.0
PRE = "aresample=192000,alimiter=limit=0.68:attack=2:release=80:level=0,aresample=48000"


def loudnorm(path, pre=None):
    af = (pre + "," if pre else "") + "loudnorm=I=%g:TP=%g:LRA=%g:print_format=json" % (I, TP, LRA)
    err = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-af", af, "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    return json.loads(re.findall(r"\{[^{}]*\}", err)[-1])


def main(src, dst):
    m = loudnorm(src, PRE)
    print("in : %s LUFS, %s dBTP, LRA %s (after the limiter)" % (m["input_i"], m["input_tp"], m["input_lra"]))
    af = PRE + (",loudnorm=I=%g:TP=%g:LRA=%g:measured_I=%s:measured_TP=%s:measured_LRA=%s:measured_thresh=%s:offset=%s:linear=true"
                % (I, TP, LRA, m["input_i"], m["input_tp"], m["input_lra"], m["input_thresh"], m["target_offset"]))
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src, "-map", "0:v", "-map", "0:a", "-c:v", "copy",
                    "-af", af, "-ar", "48000", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", dst], check=True)
    o = loudnorm(dst)
    print("out: %s LUFS, %s dBTP, LRA %s" % (o["input_i"], o["input_tp"], o["input_lra"]))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
