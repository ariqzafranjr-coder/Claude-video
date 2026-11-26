import sys, json, subprocess
import numpy as np
from faster_whisper import WhisperModel
def load(f):
    raw = subprocess.run(["ffmpeg","-v","error","-i",f,"-vn","-ac","1","-ar","16000","-f","f32le","-"],capture_output=True,check=True).stdout
    return np.frombuffer(raw, np.float32)
m = WhisperModel(sys.argv[1], device="cpu", compute_type="int8")
out = {}
for f in sys.argv[2:]:
    segs, info = m.transcribe(load(f), language="en", word_timestamps=True, vad_filter=False)
    res = []
    for s in segs:
        res.append({"start": s.start, "end": s.end, "text": s.text,
                    "words": [[w.start, w.end, w.word] for w in s.words]})
    out[f] = res
    print("==", f, file=sys.stderr)
    for s in res: print(f"  [{s['start']:.2f}-{s['end']:.2f}] {s['text']}", file=sys.stderr)
json.dump(out, sys.stdout, indent=1)
