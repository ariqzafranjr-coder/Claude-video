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

import numpy as np

FPS = 30
LEAD_IN = 0.15      # seconds kept before the voice starts
TAIL_OUT = 0.20     # seconds kept after the voice stops
MAX_JOIN_GAP = 1.2  # seconds; lead-in words closer than this to a line are kept with it
FILLERS = {"um", "uh", "erm", "hmm", "ah", "eh", "mm"}
MIN_LINE_SCORE = 0.55   # share of a script line that must be heard to count as that line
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
    text = text.lower().replace("’", "'").replace("%", " percent")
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


def match_clip(words, lines):
    """Script lines heard in one clip, as non-overlapping spans."""
    toks = [w["t"] for w in words]
    found = []
    for ln in lines:
        lt = norm_tokens(ln["text"])
        a = local_align(lt, toks) if toks else {"score": 0}
        if a["score"] >= MIN_LINE_SCORE and len(a["pairs"]) >= min(2, len(lt)):
            found.append((a["score"], ln["idx"], a))
    # longest match first, so a short line ("Yes, I agree.") cannot claim words
    # that belong to a longer line
    found.sort(key=lambda x: (-len(x[2]["pairs"]), -x[0], x[1]))
    taken, out = [], []
    for sc, idx, a in found:
        if any(not (a["w_end"] < t0 or a["w_start"] > t1) for t0, t1 in taken):
            continue
        taken.append((a["w_start"], a["w_end"]))
        out.append((sc, idx, a))
    return out


def align(script_path, transcript_path, edl_path, sources_path=None, overrides_path=None):
    lines = parse_script(script_path)
    trans = json.load(open(transcript_path))
    overrides = json.load(open(overrides_path)) if overrides_path else {}   # {"line": "text"}
    words_of = {clip: clip_words(segs) for clip, segs in trans.items()}
    first = {clip: match_clip(words_of[clip], lines) for clip in trans}

    # who is on each camera: the speaker of the confident, longer lines its clips match
    speaker_of = {}
    if sources_path:
        src = {c: v["src"] for c, v in json.load(open(sources_path)).items()}
        votes = {}
        for clip, found in first.items():
            for sc, idx, a in found:
                if sc >= 0.8 and len(norm_tokens(lines[idx]["text"])) >= 6:
                    votes.setdefault(src[clip], {}).setdefault(lines[idx]["speaker"], 0)
                    votes[src[clip]][lines[idx]["speaker"]] += 1
        cam = {s: max(v, key=v.get) for s, v in votes.items()}
        print("cameras:", {s: (cam[s], votes[s]) for s in sorted(cam)})
        speaker_of = {c: cam.get(src[c]) for c in trans}

    candidates, report = [], {"clips": {}}
    for clip, segs in trans.items():
        who = speaker_of.get(clip)
        own = [l for l in lines if who is None or l["speaker"] == who]
        found = match_clip(words_of[clip], own) if who else first[clip]
        for sc, idx, a in found:
            candidates.append((sc, idx, clip, a, words_of[clip]))
        report["clips"][clip] = {"speaker": who,
                                 "heard": " ".join(s["text"].strip() for s in segs),
                                 "matched_lines": sorted(i for _, i, _ in found)}

    # one take per script line: best score, then the cleanest take (fewest extra words),
    # then the later clip
    def rank(c):
        sc, idx, clip, a, words = c
        return (round(sc, 2), -a["spoken_extra"], clip)
    by_line = {}
    for c in candidates:
        cur = by_line.get(c[1])
        if cur is None or rank(c) > rank(cur):
            by_line[c[1]] = c

    durations = {c: probe_duration(c) for c in trans}
    # widen each span over words spoken straight into the line ("So, ...", "I see."),
    # so a cut never clips a word; stop at pauses, fillers, other kept lines and false
    # starts (a word that repeats the start / end of the line)
    for idx, (sc, _, clip, a, words) in by_line.items():
        used = set()
        for k, o in by_line.items():
            if k != idx and o[2] == clip:
                used.update(range(o[3]["w_start"], o[3]["w_end"] + 1))
        lt = norm_tokens(lines[idx]["text"])
        # only lead-ins are kept; words after the line's last scripted word are off-script
        # ("okay", a word to whoever is filming) and end up cut
        for step, edge, repeat in ((-1, "w_start", set(lt[:4])),):
            for _ in range(3):
                j = a[edge] + step
                if j < 0 or j >= len(words) or j in used:
                    break
                if words[j]["t"] in repeat or words[j]["t"] in FILLERS:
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
        # another kept line in the same clip: cut halfway between the two, never overlap
        others = [by_line[k][3] for k in by_line if k != idx and by_line[k][2] == clip]
        lo = max([(words[o["w_end"]]["end"] + ws["start"]) / 2
                  for o in others if o["w_end"] < a["w_start"]] or [0.0])
        hi = min([(we["end"] + words[o["w_start"]]["start"]) / 2
                  for o in others if o["w_start"] > a["w_end"]] or [durations[clip]])
        # cut on the voice itself: Whisper's word times are often a few tenths late
        on, off = speech_bounds(clip, ws, we)
        start = max(lo, on - LEAD_IN, 0.0)
        end = min(hi, off + TAIL_OUT, durations[clip])
        start = round(start * FPS) / FPS
        end = int(end * FPS) / FPS
        heard = join_split_words(dedupe([[w["start"], w["end"], w["raw"]]
                                         for w in words[a["w_start"]:a["w_end"] + 1]]))
        edl.append({"line": idx, "scene": ln["scene"], "speaker": ln["speaker"],
                    "script": ln["text"], "spoken": " ".join(w[2] for w in heard),
                    "score": round(sc, 3), "clip": clip, "start": start, "end": end,
                    "subtitle_words": (subtitle_words(heard, ln["text"]) if clean_audio(clip)
                                       else script_words(words, a, ln["text"])),
                    "subtitle_mode": "as spoken" if clean_audio(clip) else "script",
                    "subtitle_override": overrides.get(str(idx))})
    # consecutive lines from one clip with only a short gap: keep the footage continuous
    for cur, nxt in zip(edl, edl[1:]):
        if cur["clip"] == nxt["clip"] and 0 <= nxt["start"] - cur["end"] < 0.5:
            nxt["start"] = cur["end"]
    missing = [l for l in lines if l["idx"] not in by_line]
    unused = [c for c in trans if not any(e["clip"] == c for e in edl)]
    json.dump({"segments": edl, "missing_lines": missing, "unused_clips": unused,
               "clips": report["clips"]}, open(edl_path, "w"), indent=1)
    print(f"matched {len(edl)}/{len(lines)} script lines; unused clips: {unused}")
    for e in edl:
        print(f"  L{e['line']:02d} {e['speaker']:<7} {e['score']:.2f} {os.path.basename(e['clip'])} "
              f"{e['start']:.2f}-{e['end']:.2f}")
        print(f"      script : {e['script']}")
        print(f"      subtitle: {' '.join(w[2] for w in e['subtitle_words'])}")


NAMES = {"Ariq", "Danish", "Emma", "Nadiah"}


def join_split_words(heard):
    """Whisper sometimes splits 'short-term' into 'short' + '-term'; join them again."""
    out = []
    for w in heard:
        if out and w[2].startswith("-"):
            out[-1] = [out[-1][0], w[1], out[-1][2] + w[2]]
        else:
            out.append(list(w))
    return out


def clean_audio(clip):
    """Phone originals (1080p+) have clean audio and Whisper is reliable on them; clips
    re-sent through a messaging app are compressed and Whisper mishears many words."""
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                          "stream=width,height", "-of", "csv=p=0", clip],
                         capture_output=True, text=True).stdout.strip().split(",")
    return min(int(out[0]), int(out[1])) >= 1000


def script_words(words, a, script):
    """Subtitle words for a line on unreliable audio: the script's wording, timed by the
    words that were matched, plus any lead-in / tail words spoken around it ("Yeah, ...")."""
    sw = script.split()
    pairs = dict(a["pairs"])           # script token -> clip token
    times, k = [], 0
    for w in sw:
        n = len(norm_tokens(w))
        hit = [pairs[i] for i in range(k, k + n) if i in pairs]
        times.append([words[min(hit)]["start"], words[max(hit)]["end"]] if hit else None)
        k += n
    # interpolate words that were not recognised
    known = [i for i, t in enumerate(times) if t]
    for i, t in enumerate(times):
        if t is None:
            prev = max([j for j in known if j < i], default=None)
            nxt = min([j for j in known if j > i], default=None)
            t0 = times[prev][1] if prev is not None else words[a["w_start"]]["start"]
            t1 = times[nxt][0] if nxt is not None else words[a["w_end"]]["end"]
            gap_words = (nxt if nxt is not None else len(sw)) - (prev if prev is not None else -1) - 1
            pos = i - (prev if prev is not None else -1)
            step = (t1 - t0) / (gap_words + 1)
            times[i] = [t0 + (pos - 0.5) * step, t0 + (pos + 0.5) * step]
    first_tok = a["pairs"][0][1]
    last_tok = a["pairs"][-1][1]
    pre = dedupe([[w["start"], w["end"], w["raw"]] for w in words[a["w_start"]:first_tok]])
    post = dedupe([[w["start"], w["end"], w["raw"]] for w in words[last_tok + 1:a["w_end"] + 1]])
    # words heard just before / after the matched part, where the script also has words that
    # were not recognised, are those script words misheard ("taskbar" for "task board")
    lead_missing = a["pairs"][0][0]
    tail_missing = len(norm_tokens(script)) - 1 - a["pairs"][-1][0]
    pre = pre[:max(0, len(pre) - lead_missing)]
    post = post[min(len(post), tail_missing):]
    if pre and not re.match(r"(I\b|Emma|Nadiah|Danish|Ariq)", sw[0]):
        sw[0] = sw[0][:1].lower() + sw[0][1:]
    return [list(w) for w in pre] + [[t[0], t[1], w] for t, w in zip(times, sw)] + \
        [list(w) for w in post]


def word_key(w):
    return "".join(norm_tokens(w))


def strip_punct(w):
    return re.sub(r"^[^\w]+|[^\w]+$", "", w)


def trail_punct(w):
    m = re.search(r"[^\w%]+$", w)
    return m.group(0) if m else ""


def subtitle_words(heard, script):
    """Subtitle words follow what was said (so text never contradicts the audio),
    with the script's spelling: misheard names and numbers ("Dinesh", "1%") are replaced
    by the script word they stand for; ad-libs are kept; script words not heard are left out."""
    sw = script.split()
    sm = SequenceMatcher(None, [word_key(w[2]) for w in heard], [word_key(w) for w in sw],
                         autojunk=False)
    out = []
    for op, i1, i2, j1, j2 in sm.get_opcodes():
        if op == "equal":
            for k in range(i2 - i1):
                t0, t1, raw = heard[i1 + k]
                if re.search(r"\d", raw):   # "20" -> "twenty", as the script writes it
                    raw = strip_punct(sw[j1 + k]) + trail_punct(raw)
                out.append([t0, t1, raw])
        elif op == "delete":   # said but not in the script (ad-lib): keep it
            out += [list(w) for w in heard[i1:i2]]
        elif op == "replace":
            said = " ".join(w[2] for w in heard[i1:i2])
            if not re.search(r"\d", said):
                # pair words one by one: a close script word fixes the spelling
                # ("Dinesh" -> "Danish"); anything else was really said and stays
                if i2 - i1 == j2 - j1 and any(strip_punct(w) in NAMES for w in sw[j1:j2]):
                    # same number of words and the script names someone: a misheard name
                    for (t0, t1, raw), w in zip(heard[i1:i2], sw[j1:j2]):
                        out.append([t0, t1, strip_punct(w) + trail_punct(raw)
                                    if strip_punct(w) in NAMES else raw])
                    continue
                j = j1
                for t0, t1, raw in heard[i1:i2]:
                    best = max(range(j, j2), default=None, key=lambda k: SequenceMatcher(
                        None, word_key(raw), word_key(sw[k])).ratio())
                    if best is not None and SequenceMatcher(
                            None, word_key(raw), word_key(sw[best])).ratio() >= 0.5:
                        merged = [strip_punct(x) for x in sw[j:best]] if best - j <= 1 else []
                        w = " ".join(merged + [strip_punct(sw[best])]) + trail_punct(raw)
                        if raw[:1].isupper():
                            w = w[:1].upper() + w[1:]
                        out.append([t0, t1, w])
                        j = best + 1
                    else:
                        out.append([t0, t1, raw])
                continue
            # misheard numbers ("1%" for "one person"): use the script words
            t0, t1 = heard[i1][0], heard[i2 - 1][1]
            words = [strip_punct(w) for w in sw[j1:j2]]
            words[-1] += trail_punct(heard[i2 - 1][2])
            if heard[i1][2][:1].isupper():
                words[0] = words[0][:1].upper() + words[0][1:]
            step = (t1 - t0) / len(words)
            out += [[t0 + k * step, t0 + (k + 1) * step, w] for k, w in enumerate(words)]
    return out


_ENV = {}


def clip_envelope(clip):
    """Speech-band loudness of a clip every 10 ms (dB), with its noise floor and threshold."""
    if clip not in _ENV:
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", clip, "-vn", "-ac", "1", "-ar", "16000",
                              "-af", "highpass=f=100,lowpass=f=4000", "-f", "f32le", "-"],
                             capture_output=True).stdout
        x = np.frombuffer(raw, np.float32)
        n = len(x) // 160
        env = 20 * np.log10(np.sqrt((x[:n * 160].reshape(n, 160) ** 2).mean(1)) + 1e-9)
        floor = float(np.percentile(env, 10))
        thr = max(floor + 12, float(np.percentile(env, 98)) - 35)
        _ENV[clip] = (env, thr)
    return _ENV[clip]


def speech_bounds(clip, ws, we):
    """Where the voice really starts and stops: follow the continuous stretch of voice that
    holds the first (last) word outwards, bridging gaps of up to 50 ms, and fall back to the
    word timing when the clip's background noise never drops below the speech level."""
    env, thr = clip_envelope(clip)
    hop, gap = 0.01, 5
    loud = env > thr
    n = len(env)
    # onset
    strong = env > thr + 6   # clearly voiced, so a click or rustle is not taken for speech
    a, b = max(0, int((ws["start"] - 0.1) / hop)), min(n, int(ws["end"] / hop) + 1)
    hits = [i for i in range(a, b) if strong[i]]
    on = ws["start"] - 0.05
    if hits:
        i, limit = hits[0], max(0, int((ws["start"] - 0.4) / hop))
        while i > limit and loud[max(limit, i - gap):i].any():
            i = max(limit, i - gap) + int(np.argmax(loud[max(limit, i - gap):i]))
        on = i * hop if i > limit else ws["start"] - 0.05
    # offset
    a, b = int(we["start"] / hop), min(n, int((we["end"] + 0.1) / hop) + 1)
    hits = [i for i in range(a, b) if strong[i]]
    off = we["end"] + 0.05
    if hits:
        i, limit = hits[-1], min(n - 1, int((we["end"] + 0.5) / hop))
        while i < limit and loud[i + 1:min(limit, i + gap) + 1].any():
            seg = loud[i + 1:min(limit, i + gap) + 1]
            i = i + 1 + int(len(seg) - 1 - np.argmax(seg[::-1]))
        off = (i + 1) * hop if i < limit else we["end"] + 0.05
    # Whisper sometimes stretches a first word back to 0.00 ("I" lasting a second): when the
    # word is implausibly long, the voice onset is the better start; otherwise only allow a
    # small correction so a soft first syllable is never clipped
    if ws["end"] - ws["start"] > 0.5:
        on = min(on, ws["end"] - 0.15)
    else:
        on = min(on, ws["start"] + 0.1)
    return on, max(off, we["start"] + 0.2)


def probe_duration(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                          "-of", "default=nw=1:nk=1", path], capture_output=True, text=True)
    return float(out.stdout.strip())


# ---------------------------------------------------------------- subtitles
CONJ = {"and", "but", "or", "so", "because", "without", "if", "instead", "when", "which",
        "before", "after", "then", "unless", "while"}


def break_cost(words, k):
    """Cost of breaking before words[k]: prefer the middle, after punctuation,
    or before a conjunction."""
    left = len(" ".join(words[:k]))
    total = len(" ".join(words))
    cost = abs(left - total / 2)
    if re.search(r"[,.;:?!]$", words[k - 1]):
        cost -= 12
    elif strip_punct(words[k]).lower() in CONJ:
        cost -= 6
    return cost


def wrap2(text, width=42):
    words = text.split()
    if len(text) <= width or len(words) < 2:
        return text
    k = min(range(1, len(words)), key=lambda k: break_cost(words, k))
    return " ".join(words[:k]) + "\\N" + " ".join(words[k:])


def dedupe(word_times):
    """word_times is per token; a word like 'nine-thirty' appears twice. Keep one."""
    out = []
    for w in word_times:
        if not out or tuple(out[-1]) != tuple(w):
            out.append(w)
    return out


def seg_events(seg, offset):
    """Subtitle events for one segment, on the output timeline."""
    words = seg["subtitle_words"]
    if seg.get("subtitle_override"):
        # hand-corrected text: keep the timing of every word that is unchanged
        ov = seg["subtitle_override"].split()
        sm = SequenceMatcher(None, [word_key(w[2]) for w in words], [word_key(w) for w in ov],
                             autojunk=False)
        timed = [None] * len(ov)
        for blk in sm.get_matching_blocks():
            for k in range(blk.size):
                timed[blk.b + k] = words[blk.a + k][:2]
        for k in range(len(ov)):
            if timed[k] is None:
                prev = next((timed[j][1] for j in range(k - 1, -1, -1) if timed[j]), words[0][0])
                nxt = next((timed[j][0] for j in range(k + 1, len(ov)) if timed[j]), words[-1][1])
                timed[k] = [prev, max(prev, nxt)]
        words = [[t[0], t[1], w] for t, w in zip(timed, ov)]
    chunks, cur = [], []
    for w in words:
        text = " ".join(x[2] for x in cur + [w])
        if cur and len(text) > MAX_CHARS:
            # break where it reads naturally (comma, conjunction), keeping both parts sensible
            ws = [x[2] for x in cur]
            ks = [k for k in range(1, len(ws)) if len(" ".join(ws[:k])) >= 20]

            def quality(k):   # after punctuation, else before a conjunction, else anywhere
                if re.search(r"[,.;:?!]$", ws[k - 1]):
                    return 0
                return 1 if strip_punct(ws[k]).lower() in CONJ else 2
            k = min(ks, key=lambda k: (quality(k), -k), default=len(ws))
            chunks.append(cur[:k])
            cur = cur[k:]
        cur.append(w)
        if re.search(r"[.?!]$", w[2]) and len(" ".join(x[2] for x in cur)) >= 20:
            chunks.append(cur)
            cur = []
    if cur:
        if chunks and len(" ".join(x[2] for x in chunks[-1] + cur)) <= MAX_CHARS \
                and len(" ".join(x[2] for x in cur)) < 15:
            chunks[-1] += cur
        else:
            chunks.append(cur)
    rel = lambda t: offset + min(max(0.0, t - seg["start"]), seg["end"] - seg["start"])
    seg_end = offset + (seg["end"] - seg["start"])
    out = []
    for k, c in enumerate(chunks):
        s = rel(c[0][0] - 0.1) if k else offset + 0.05
        if k + 1 < len(chunks):
            e = rel(chunks[k + 1][0][0] - 0.1)
            e = min(e, rel(c[-1][1] + 0.8))   # don't hold a line through a long pause
        else:
            e = seg_end - 0.05
        e = max(e, min(s + 1.0, seg_end - 0.05))
        out.append((s, e, " ".join(x[2] for x in c)))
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
Style: Sub,Inter,50,&H00FFFFFF,&H00FFFFFF,&H5A000000,&H5A000000,-1,0,0,0,100,100,0,0,3,9,0,2,120,120,60,1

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
        align(*sys.argv[2:7])
    elif sys.argv[1] == "render":
        render(*sys.argv[2:4])
    else:
        sys.exit(__doc__)
