#!/usr/bin/env python3
"""Assemble a roleplay video from separately recorded clips, following a script.

Steps:
  1. parse   - read the dialogue lines (**Name:** text) from the script markdown
  2. align   - match each clip's Whisper transcript (word timestamps) to script lines
  3. render  - cut the matched spans, put them in script order, burn subtitles

Usage:
  python3 tools/transcribe.py small.en clips/*.MOV > transcript.json
  python3 tools/roleplay_edit.py align  script.md transcript.json edl.json
  python3 tools/roleplay_edit.py render edl.json out.mp4      # also writes out.srt / out.ass
"""
import json
import os
import re
import subprocess
import sys
from difflib import SequenceMatcher

FPS = 30
PAD_BEFORE = 0.25   # seconds kept before the first word of a line
PAD_AFTER = 0.45    # seconds kept after the last word of a line
MAX_JOIN_GAP = 0.6    # seconds; extra words closer than this to a line are kept with it
FILLERS = {"um", "uh", "erm", "hmm", "ah", "eh", "mm"}
MIN_LINE_SCORE = 0.55   # share of a script line that must be heard to count as that line
SCRIPT_TEXT_SCORE = 0.80  # above this, subtitles use the script's wording
MAX_CHARS = 84      # per subtitle event (two lines of ~42)


# ---------------------------------------------------------------- parsing
def parse_script(path):
    lines, scene = [], None
    for raw in open(path, encoding="utf-8"):
        raw = raw.rstrip("\n")
        m = re.match(r"^##\s+(Scene\s+\d+.*)$", raw)
        if m:
            scene = re.sub(r"\\(.)", r"\1", m.group(1)).strip()
            continue
        m = re.match(r"^\*\*([^*:]+):\*\*\s*(.+)$", raw)
        if m and scene:
            text = re.sub(r"\\(.)", r"\1", m.group(2)).strip()
            lines.append({"idx": len(lines), "scene": scene,
                          "speaker": m.group(1).strip(), "text": text})
    return lines


NUM = {"0": "zero", "1": "one", "2": "two", "3": "three", "4": "four", "5": "five",
       "6": "six", "7": "seven", "8": "eight", "9": "nine", "10": "ten",
       "11": "eleven", "12": "twelve", "15": "fifteen", "20": "twenty", "30": "thirty"}


def norm_tokens(text):
    text = text.lower().replace("’", "'")
    text = re.sub(r"(\d+):00", r"\1", text)
    toks = re.findall(r"[a-z0-9']+", text)
    out = []
    for t in toks:
        t = NUM.get(t, t).strip("'")
        if t:
            out.append(t)
    return out


def tok_eq(a, b):
    if a == b:
        return True
    if min(len(a), len(b)) >= 4 and SequenceMatcher(None, a, b).ratio() >= 0.8:
        return True
    return False


# ---------------------------------------------------------------- alignment
def local_align(line_toks, words):
    """Smith-Waterman of script tokens against transcript tokens.
    Returns (score, w_start, w_end, pairs) for the best window; pairs map
    script token index -> transcript word index."""
    n, m = len(line_toks), len(words)
    MATCH, MISM, GAP = 2, -1, -1
    H = [[0] * (m + 1) for _ in range(n + 1)]
    P = [[None] * (m + 1) for _ in range(n + 1)]
    best = (0, 0, 0)
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            d = H[i - 1][j - 1] + (MATCH if tok_eq(line_toks[i - 1], words[j - 1]) else MISM)
            u = H[i - 1][j] + GAP
            l = H[i][j - 1] + GAP
            v = max(0, d, u, l)
            H[i][j] = v
            P[i][j] = None if v == 0 else ("d" if v == d else "u" if v == u else "l")
            if v > best[0] or (v == best[0] and v > 0):  # prefer later (retakes)
                best = (v, i, j)
    score, i, j = best
    pairs, j_end = [], j
    while i > 0 and j > 0 and P[i][j]:
        p = P[i][j]
        if p == "d":
            if tok_eq(line_toks[i - 1], words[j - 1]):
                pairs.append((i - 1, j - 1))
            i, j = i - 1, j - 1
        elif p == "u":
            i -= 1
        else:
            j -= 1
    pairs.reverse()
    matched = len(pairs)
    return {"score": matched / max(1, n), "w_start": pairs[0][1] if pairs else 0,
            "w_end": pairs[-1][1] if pairs else 0, "pairs": pairs,
            "spoken_extra": (pairs[-1][1] - pairs[0][1] + 1 - matched) if pairs else 0}


def clip_words(segments):
    words = []
    for s in segments:
        for ws, we, w in s["words"]:
            for t in norm_tokens(w):
                words.append({"t": t, "start": ws, "end": we, "raw": w.strip()})
    return words


def align(script_path, transcript_path, edl_path):
    lines = parse_script(script_path)
    trans = json.load(open(transcript_path))
    candidates = []   # (score, line_idx, clip, info)
    report = {"clips": {}, "lines": []}
    for clip, segs in trans.items():
        words = clip_words(segs)
        toks = [w["t"] for w in words]
        found = []
        for ln in lines:
            lt = norm_tokens(ln["text"])
            a = local_align(lt, toks) if toks else {"score": 0}
            if a["score"] >= MIN_LINE_SCORE and len(a["pairs"]) >= min(2, len(lt)):
                found.append((a["score"], ln["idx"], a))
        # keep non-overlapping matches inside this clip; longest match first, so a short
        # line ("Yes, I agree.") cannot claim words that belong to a longer line
        found.sort(key=lambda x: (-len(x[2]["pairs"]), -x[0], x[1]))
        taken = []
        for sc, idx, a in found:
            if any(not (a["w_end"] < t0 or a["w_start"] > t1) for t0, t1 in taken):
                continue
            taken.append((a["w_start"], a["w_end"]))
            candidates.append((sc, idx, clip, a, words))
        report["clips"][clip] = {
            "heard": " ".join(s["text"].strip() for s in segs),
            "matched_lines": sorted(i for _, i, c, _, _ in candidates if c == clip)}

    # one take per script line: best score, later clip on ties (assume retakes come later)
    by_line = {}
    for sc, idx, clip, a, words in candidates:
        cur = by_line.get(idx)
        if cur is None or (sc, clip) > (cur[0], cur[2]):
            by_line[idx] = (sc, idx, clip, a, words)

    durations = {c: probe_duration(c) for c in trans}
    # widen each span over extra words spoken straight into the line (e.g. "So, ..."),
    # so a cut never clips a word; stop at pauses and at other kept lines
    for idx, (sc, _, clip, a, words) in by_line.items():
        used = set()
        for k, o in by_line.items():
            if k != idx and o[2] == clip:
                used.update(range(o[3]["w_start"], o[3]["w_end"] + 1))
        line_toks = set(norm_tokens(lines[idx]["text"]))
        for step, edge in ((-1, "w_start"), (1, "w_end")):
            for _ in range(3):
                j = a[edge] + step
                if j < 0 or j >= len(words) or j in used:
                    break
                # a repeated script word means a false start / retake; fillers are cut
                if words[j]["t"] in line_toks or words[j]["t"] in FILLERS:
                    break
                gap = (words[a[edge]]["start"] - words[j]["end"]) if step < 0 \
                    else (words[j]["start"] - words[a[edge]]["end"])
                if gap > MAX_JOIN_GAP:
                    break
                a[edge] = j
    edl = []
    for idx in sorted(by_line):
        sc, _, clip, a, words = by_line[idx]
        ln = lines[idx]
        ws, we = words[a["w_start"]], words[a["w_end"]]
        # neighbours in the same clip that belong to other kept lines bound the padding
        others = [by_line[k] for k in by_line if k != idx and by_line[k][2] == clip]
        lo = max([words[o[3]["w_end"]]["end"] for o in others if o[3]["w_end"] < a["w_start"]] or [0.0])
        hi = min([words[o[3]["w_start"]]["start"] for o in others if o[3]["w_start"] > a["w_end"]]
                 or [durations[clip]])
        start = max(lo, ws["start"] - PAD_BEFORE, 0.0)
        end = min(hi, we["end"] + PAD_AFTER, durations[clip])
        start = round(start * FPS) / FPS
        end = round(end * FPS) / FPS
        spoken = " ".join(w[2] for w in dedupe(
            [[w["start"], w["end"], w["raw"]] for w in words[a["w_start"]:a["w_end"] + 1]]))
        edl.append({"line": idx, "scene": ln["scene"], "speaker": ln["speaker"],
                    "script": ln["text"], "spoken": spoken, "score": round(sc, 3),
                    "clip": clip, "start": start, "end": end,
                    "subtitle_source": "script" if sc >= SCRIPT_TEXT_SCORE else "spoken",
                    "word_times": [[w["start"], w["end"], w["raw"]]
                                   for w in words[a["w_start"]:a["w_end"] + 1]],
                    "pairs": a["pairs"], "w_start": a["w_start"]})
    missing = [l for l in lines if l["idx"] not in by_line]
    unused = [c for c in trans if not any(e["clip"] == c for e in edl)]
    json.dump({"segments": edl, "missing_lines": missing, "unused_clips": unused,
               "clips": report["clips"]}, open(edl_path, "w"), indent=1)
    print(f"matched {len(edl)}/{len(lines)} script lines; unused clips: {unused}")
    for e in edl:
        print(f"  L{e['line']:02d} {e['speaker']:<7} {e['score']:.2f} {os.path.basename(e['clip'])} "
              f"{e['start']:.2f}-{e['end']:.2f}  {e['script'][:60]}")


def probe_duration(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                          "-of", "default=nw=1:nk=1", path], capture_output=True, text=True)
    return float(out.stdout.strip())


# ---------------------------------------------------------------- subtitles
def chunk_text(text, max_chars=MAX_CHARS):
    """Split at sentence ends first, then at commas/words, so each event fits two lines."""
    sentences = re.findall(r"[^.!?]+[.!?]*[\"”’]?\s*", text)
    chunks = []
    for s in (x.strip() for x in sentences if x.strip()):
        while len(s) > max_chars:
            cut = s.rfind(", ", 0, max_chars)
            if cut < max_chars * 0.4:
                cut = s.rfind(" ", 0, max_chars)
            else:
                cut += 1
            chunks.append(s[:cut].strip())
            s = s[cut:].strip()
        if chunks and len(chunks[-1]) + len(s) + 1 <= 42:
            chunks[-1] += " " + s   # merge very short sentences
        else:
            chunks.append(s)
    return chunks


def wrap2(text, width=42):
    if len(text) <= width:
        return text
    mid = len(text) // 2
    spaces = [i for i, c in enumerate(text) if c == " "]
    cut = min(spaces, key=lambda i: abs(i - mid))
    return text[:cut] + "\\N" + text[cut + 1:]


def dedupe(word_times):
    """word_times is per token; a word like 'nine-thirty' appears twice. Keep one."""
    out = []
    for w in word_times:
        if not out or tuple(out[-1]) != tuple(w):
            out.append(w)
    return out


def seg_events(seg, offset):
    """Subtitle events for one segment, on the output timeline."""
    wt = seg["word_times"]
    rel = lambda t: offset + max(0.0, t - seg["start"])
    seg_end = offset + (seg["end"] - seg["start"])
    if seg["subtitle_source"] == "script":
        w0 = seg["w_start"]
        first_w, last_w = seg["pairs"][0][1], seg["pairs"][-1][1]
        # words spoken straight before/after the line ("So, ...") are shown too,
        # so the subtitle never contradicts the audio
        pre = dedupe(wt[:first_w - w0])
        post = dedupe(wt[last_w - w0 + 1:])
        script = seg["script"]
        if pre and not re.match(r"(I\b|Emma|Nadiah|Danish|Ariq)", script):
            script = script[0].lower() + script[1:]
        text = " ".join([w[2] for w in pre] + [script] + [w[2] for w in post])
        n_pre = len(norm_tokens(" ".join(w[2] for w in pre)))
        n_script = len(norm_tokens(seg["script"]))
        pairs = {i: first_w - w0 - n_pre + i + w0 for i in range(n_pre)}
        pairs.update({i + n_pre: j for i, j in seg["pairs"]})
        for k in range(len(norm_tokens(" ".join(w[2] for w in post)))):
            pairs[n_pre + n_script + k] = last_w + 1 + k
        toks_per_chunk = []
        chunks = chunk_text(text)
        # map each chunk to script-token range, then to heard words via alignment pairs
        pos = 0
        for c in chunks:
            n = len(norm_tokens(c))
            toks_per_chunk.append((pos, pos + n - 1))
            pos += n
        events = []
        for c, (a, b) in zip(chunks, toks_per_chunk):
            hit = [pairs[i] - w0 for i in range(a, b + 1) if i in pairs]
            if hit:
                t0, t1 = wt[min(hit)][0], wt[max(hit)][1]
            else:
                t0 = t1 = None
            events.append([t0, t1, c])
        # fill chunks with no heard words by interpolation
        for k, ev in enumerate(events):
            if ev[0] is None:
                prev_end = events[k - 1][1] if k else wt[0][0]
                nxt = next((e[0] for e in events[k + 1:] if e[0] is not None), wt[-1][1])
                ev[0], ev[1] = prev_end, nxt
    else:
        words = dedupe(wt)
        events, cur = [], []
        for w in words:
            cur.append(w)
            txt = " ".join(x[2] for x in cur)
            if len(txt) >= MAX_CHARS - 10 or txt.endswith((".", "?", "!")):
                events.append([cur[0][0], cur[-1][1], txt])
                cur = []
        if cur:
            events.append([cur[0][0], cur[-1][1], " ".join(x[2] for x in cur)])
    out = []
    for k, (t0, t1, txt) in enumerate(events):
        s = rel(t0) if k else offset + 0.05
        e = rel(events[k + 1][0]) if k + 1 < len(events) else seg_end - 0.05
        e = max(e, min(s + 1.0, seg_end - 0.05))
        out.append((s, e, txt))
    return out


def ts_ass(t):
    cs = int(round(t * 100))
    return f"{cs // 360000}:{cs // 6000 % 60:02d}:{cs // 100 % 60:02d}.{cs % 100:02d}"


def ts_srt(t):
    ms = int(round(t * 1000))
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


ASS_HEADER = """[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Sub,Inter,52,&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,3.2,1.2,2,120,120,64,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""


# ---------------------------------------------------------------- render
def render(edl_path, out_path):
    edl = json.load(open(edl_path))["segments"]
    if not edl:
        sys.exit("nothing to render: no clip matched a script line")
    base = os.path.splitext(out_path)[0]
    events, offset = [], 0.0
    for seg in edl:
        events += seg_events(seg, offset)
        offset += seg["end"] - seg["start"]
    with open(base + ".ass", "w", encoding="utf-8") as f:
        f.write(ASS_HEADER)
        for s, e, t in events:
            f.write(f"Dialogue: 0,{ts_ass(s)},{ts_ass(e)},Sub,,0,0,0,,{wrap2(t)}\n")
    with open(base + ".srt", "w", encoding="utf-8") as f:
        for k, (s, e, t) in enumerate(events, 1):
            f.write(f"{k}\n{ts_srt(s)} --> {ts_srt(e)}\n{wrap2(t).replace(chr(92) + 'N', chr(10))}\n\n")

    cmd = ["ffmpeg", "-v", "error", "-stats", "-y"]
    fc = []
    for i, seg in enumerate(edl):
        cmd += ["-ss", f"{seg['start']:.4f}", "-t", f"{seg['end'] - seg['start']:.4f}", "-i", seg["clip"]]
        d = seg["end"] - seg["start"]
        fc.append(f"[{i}:v:0]scale=1920:1080:force_original_aspect_ratio=decrease,"
                  f"pad=1920:1080:(ow-iw)/2:(oh-ih)/2,setsar=1,fps={FPS},"
                  f"trim=duration={d:.4f},setpts=PTS-STARTPTS[v{i}]")
        fc.append(f"[{i}:a:0]aformat=sample_rates=48000:channel_layouts=stereo,"
                  f"atrim=duration={d:.4f},asetpts=PTS-STARTPTS,"
                  f"afade=t=in:d=0.04,afade=t=out:st={max(0, d - 0.06):.4f}:d=0.06[a{i}]")
    fc.append("".join(f"[v{i}][a{i}]" for i in range(len(edl))) +
              f"concat=n={len(edl)}:v=1:a=1[vc][ac]")
    ass = (base + ".ass").replace("\\", "/").replace(":", "\\:").replace("'", "\\'")
    fc.append(f"[vc]ass='{ass}'[vout]")
    fc.append("[ac]loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[aout]")
    cmd += ["-filter_complex", ";".join(fc), "-map", "[vout]", "-map", "[aout]",
            "-c:v", "libx264", "-preset", "medium", "-crf", "21", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", out_path]
    subprocess.run(cmd, check=True)
    print(f"wrote {out_path} ({offset:.1f}s, {len(events)} subtitle events)")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    if sys.argv[1] == "parse":
        for l in parse_script(sys.argv[2]):
            print(f"L{l['idx']:02d} [{l['scene'][:8]}] {l['speaker']}: {l['text']}")
    elif sys.argv[1] == "align":
        align(*sys.argv[2:5])
    elif sys.argv[1] == "render":
        render(*sys.argv[2:4])
    else:
        sys.exit(__doc__)
