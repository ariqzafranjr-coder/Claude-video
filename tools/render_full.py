#!/usr/bin/env python3
"""Render the finished roleplay video from edl.json (see roleplay_edit.py align).

Adds what the script's bracketed directions ask for: a title card, a card per scene,
the on-screen props (Nadiah's message, the task board, the action plan), the
"One week later" card and the end card; plus a name-and-role chip for whoever is
speaking, a scene chip, the strategy labels as banners, and subtitles.
Every clip is brought to 1920x1080 30 fps SDR: HDR phone footage is tone-mapped,
small clips are denoised, upscaled with Lanczos and lightly sharpened, and each
line's loudness is matched.

Usage: python3 tools/render_full.py edl.json cards_dir work_dir out.mp4 [intro.mp4]
"""
import json
import os
import re
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import roleplay_edit as rx  # noqa: E402
from PIL import ImageFont  # noqa: E402

FPS, W, H = 30, 1920, 1080
TARGET_LUFS = -16.0
# near-lossless intermediates; SPS/PPS repeated in-band so the pieces join cleanly
INTERMEDIATE = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "14",
                "-x264-params", "repeat-headers=1", "-c:a", "pcm_s16le"]
FONT_DIR = "/usr/share/fonts/opentype/inter"
SPEAKERS = {"Ariq": ("HR Manager", "14B8A6"), "Danish": ("Department Manager", "3B82F6"),
            "Emma": ("Employee A", "A855F7"), "Nadiah": ("Employee B", "F97316")}
SCENE_NAMES = {1: "The disagreement begins", 2: "HR sets the ground rules",
               3: "Positions, interests and facts", 4: "Strategy 1 — Compromising",
               5: "Strategy 2 — Collaborating", 6: "Agreement and follow-up"}
# on-screen labels from the script: text, colour, seconds from the start of the scene
BANNERS = {3: ("What do you want? Why does it matter?", "CA8A04", 14.0),
           4: ("Strategy 1 — Compromising: each side gives up part of its preferred outcome.",
               "2563EB", 10.0),
           5: ("Strategy 2 — Collaborating: solve the causes so everyone's main needs are met.",
               "16A34A", 10.0)}
CARD_SECONDS = {"title": 6.0, "scene": 3.5, "message": 7.0, "board": 5.0, "plan": 12.0,
                "week": 3.5, "end": 6.0}


def run(cmd):
    subprocess.run(cmd, check=True)


def probe(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                          "stream=width,height,color_transfer:stream_side_data=rotation",
                          "-of", "json", path], capture_output=True, text=True).stdout
    st = json.loads(out)["streams"][0]
    w, h = st["width"], st["height"]
    rot = 0
    for sd in st.get("side_data_list", []):
        rot = int(sd.get("rotation", 0))
    if abs(rot) == 90:
        w, h = h, w
    return w, h, st.get("color_transfer", "")


def loudness(path, start, dur):
    p = subprocess.run(["ffmpeg", "-hide_banner", "-ss", f"{start:.3f}", "-t", f"{dur:.3f}", "-i", path,
                        "-vn", "-af", "ebur128=framelog=quiet", "-f", "null", "-"],
                       capture_output=True, text=True)
    m = re.findall(r"I:\s+(-?[\d.]+) LUFS", p.stderr)
    return float(m[-1]) if m else None


def video_chain(w, h, transfer):
    chain = []
    if transfer in ("arib-std-b67", "smpte2084"):   # HDR phone footage -> SDR BT.709
        chain.append("zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,"
                     "tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p")
    small = min(w, h) < 1000
    if small:
        # spatial only: temporal denoise blends neighbouring frames and makes lips trail the voice
        chain.append("hqdn3d=1.5:1.5:0:0")
    ar = w / h
    sharpen = ",unsharp=5:5:0.6:3:3:0" if small else ""
    if abs(ar - W / H) < 0.02:
        chain.append(f"scale={W}:{H}:flags=lanczos{sharpen}")
    elif ar > W / H:
        chain.append(f"scale=-2:{H}:flags=lanczos,crop={W}:{H}{sharpen}")
    elif ar >= 1.65:
        chain.append(f"scale={W}:-2:flags=lanczos,crop={W}:{H}{sharpen}")
    else:   # narrower picture: fill the sides with a blurred copy instead of black bars
        return (",".join(chain + ["split[p][q]"]) +
                f";[p]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},"
                f"gblur=sigma=40,eq=brightness=-0.08:saturation=0.85[bg]"
                f";[q]scale=-2:{H}:flags=lanczos{sharpen}[fg];[bg][fg]overlay=(W-w)/2:0")
    return ",".join(chain)


def source_fps(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                          "stream=avg_frame_rate", "-of", "csv=p=0", path],
                         capture_output=True, text=True).stdout.strip().split(",")[0]
    a, b = out.split("/")
    return float(a) / float(b) if float(b) else 0.0


def segment_vf(clip):
    w, h, transfer = probe(clip)
    if source_fps(clip) < FPS - 2:
        # uneven ~20 fps recordings: repeating frames to reach 30 fps makes motion judder,
        # so build the in-between frames with motion-compensated interpolation instead
        head = f"minterpolate=fps={FPS}:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1,"
    else:
        head = f"fps={FPS},"
    return head + video_chain(w, h, transfer) + ",setsar=1,format=yuv420p"


def render_segment(seg, out):
    d = seg["end"] - seg["start"]
    frames = round(d * FPS)
    lufs = loudness(seg["clip"], seg["start"], d)
    gain = 0.0 if lufs is None else max(-10.0, min(15.0, TARGET_LUFS - lufs))
    vf = segment_vf(seg["clip"])
    af = (f"aformat=channel_layouts=stereo,aresample=48000,highpass=f=80,volume={gain:.2f}dB,"
          f"afade=t=in:d=0.03,afade=t=out:st={max(0, d - 0.05):.3f}:d=0.05,"
          f"apad,atrim=duration={frames / FPS:.4f}")
    run(["ffmpeg", "-v", "error", "-y", "-ss", f"{seg['start']:.4f}", "-t", f"{d + 0.2:.4f}",
         "-i", seg["clip"], "-filter_complex", f"[0:v:0]{vf}[v];[0:a:0]{af}[a]",
         "-map", "[v]", "-map", "[a]", "-frames:v", str(frames),
         *INTERMEDIATE, out])
    return frames / FPS


def media_seconds(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                          "-of", "csv=p=0", path], capture_output=True, text=True).stdout
    return int(float(out) * FPS) / FPS


def render_intro(path, out):
    """An intro video played as it is: brought to 1080p30, faded out into the title card."""
    d = media_seconds(path)
    w, h, transfer = probe(path)
    vf = (f"fps={FPS}," + video_chain(w, h, transfer) +
          f",fade=t=out:st={d - 0.5:.3f}:d=0.5,setsar=1,format=yuv420p")
    af = (f"aformat=channel_layouts=stereo,aresample=48000,"
          f"afade=t=out:st={d - 0.5:.3f}:d=0.5,apad,atrim=duration={d:.4f}")
    run(["ffmpeg", "-v", "error", "-y", "-i", path, "-filter_complex",
         f"[0:v:0]{vf}[v];[0:a:0]{af}[a]", "-map", "[v]", "-map", "[a]",
         "-frames:v", str(round(d * FPS)), *INTERMEDIATE, out])
    return d


def render_anim(frames_dir, out):
    """A PNG sequence (0000.png ...) played at 30 fps with silence."""
    n = len([f for f in os.listdir(frames_dir) if f.endswith(".png")])
    wav = os.path.join(frames_dir, "sfx.wav")
    audio_in = ["-i", wav] if os.path.exists(wav) else ["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo"]
    run(["ffmpeg", "-v", "error", "-y", "-framerate", str(FPS), "-i", os.path.join(frames_dir, "%04d.png"),
         *audio_in,
         "-filter_complex", f"[0:v]format=yuv420p[v];[1:a]aformat=sample_rates=48000:channel_layouts=stereo,"
                            f"apad,atrim=duration={n / FPS:.4f}[a]",
         "-map", "[v]", "-map", "[a]", "-frames:v", str(n), *INTERMEDIATE, out])
    return n / FPS


def render_card(png, seconds, out):
    frames = round(seconds * FPS)
    d = frames / FPS
    run(["ffmpeg", "-v", "error", "-y", "-loop", "1", "-framerate", str(FPS), "-i", png,
         "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo",
         "-filter_complex", f"[0:v]fade=t=in:d=0.4,fade=t=out:st={d - 0.4:.3f}:d=0.4,"
                            f"format=yuv420p[v];[1:a]atrim=duration={d:.4f}[a]",
         "-map", "[v]", "-map", "[a]", "-frames:v", str(frames),
         *INTERMEDIATE, out])
    return d


# ------------------------------------------------------------------ overlays (ASS)
def ass_color(hex_rgb, alpha="00"):
    r, g, b = hex_rgb[0:2], hex_rgb[2:4], hex_rgb[4:6]
    return f"&H{alpha}{b}{g}{r}&"


def text_w(text, weight, size):
    f = ImageFont.truetype(os.path.join(FONT_DIR, {"semi": "Inter-SemiBold.otf",
                                                   "regular": "Inter-Regular.otf",
                                                   "bold": "Inter-Bold.otf",
                                                   "medium": "Inter-Medium.otf"}[weight]), size)
    return f.getlength(text)


def rrect(w, h, r):
    return (f"m {r} 0 l {w - r} 0 b {w} 0 {w} 0 {w} {r} l {w} {h - r} b {w} {h} {w} {h} {w - r} {h} "
            f"l {r} {h} b 0 {h} 0 {h} 0 {h - r} l 0 {r} b 0 0 0 0 {r} 0")


def ts(t):
    cs = max(0, int(round(t * 100)))
    return f"{cs // 360000}:{cs // 6000 % 60:02d}:{cs // 100 % 60:02d}.{cs % 100:02d}"


ASS_HEAD = """[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Sub,Inter,50,&H00FFFFFF,&H00FFFFFF,&H4D000000,&H4D000000,-1,0,0,0,100,100,0,0,3,10,0,2,140,140,56,1
Style: Shape,Inter,20,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1
Style: Chip,Inter SemiBold,34,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1
Style: Small,Inter Medium,26,&H00E1D5CB,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1
Style: Banner,Inter SemiBold,36,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,8,0,0,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""


def chip_events(t0, t1, speaker, fade_in):
    role, color = SPEAKERS[speaker]
    x, y, hgt = 48, 40, 68
    name_w, role_w = text_w(speaker, "semi", 34), text_w(role, "medium", 26)
    w = int(28 + 12 + name_w + 18 + role_w + 28)
    fad = r"{\fad(180,0)}" if fade_in else ""
    ev = [
        (0, t0, t1, "Shape", fad + rf"{{\pos({x},{y})\p1\1c&H2A170F&\1a&H33&}}" + rrect(w, hgt, 18)),
        (1, t0, t1, "Shape", fad + rf"{{\pos({x + 18},{y + 16})\p1\1c{ass_color(color)}}}" + rrect(10, hgt - 32, 5)),
        (2, t0, t1, "Chip", fad + rf"{{\pos({x + 40},{y + 13})}}" + speaker),
        (2, t0, t1, "Small", fad + rf"{{\pos({int(x + 40 + name_w + 18)},{y + 21})}}" + role),
    ]
    return ev


def scene_chip_events(t0, t1, num):
    label = f"SCENE {num}  ·  {SCENE_NAMES[num]}"
    w = int(text_w(label, "medium", 26) + 48)
    x, y = W - 48 - w, 48
    return [(0, t0, t1, "Shape", rf"{{\fad(300,300)\pos({x},{y})\p1\1c&H2A170F&\1a&H55&}}" + rrect(w, 52, 16)),
            (1, t0, t1, "Small", rf"{{\fad(300,300)\pos({x + 24},{y + 11})}}" + label)]


def banner_events(t0, t1, text, color):
    w = int(text_w(text, "semi", 36) + 64)
    x, y = (W - w) // 2, 132
    return [(0, t0, t1, "Shape", rf"{{\fad(350,350)\pos({x},{y})\p1\1c{ass_color(color)}\1a&H10&}}" + rrect(w, 70, 20)),
            (1, t0, t1, "Banner", rf"{{\fad(350,350)\pos({W // 2},{y + 14})}}" + text)]


# ------------------------------------------------------------------ timeline
def scene_num(seg):
    return int(re.match(r"Scene\s+(\d+)", seg["scene"]).group(1))


def make_items(edl, cards, intro=None):
    """The running order: intro, title, each scene's card and lines with the props
    inserted where the script asks for them, the end card and the closing animation."""
    def find(pattern):
        hits = [s["line"] for s in edl if re.search(pattern, s["script"])]
        return hits[0] if hits else None
    after = {find(r"show us your message"): "message", find(r"accurate record\?"): "plan"}
    before = {find(r"^Last week, we agreed"): "week"}

    items = ([("intro", intro)] if intro else []) + [("card", "title")]
    for n in range(1, 7):
        segs = [s for s in edl if scene_num(s) == n]
        if not segs:
            continue
        anim = os.path.join(cards, f"scene{n}_anim")
        items.append(("anim", anim) if os.path.isdir(anim) else ("card", f"scene{n}"))
        if n == 5:
            anim = os.path.join(cards, "board_anim")
            items.append(("anim", anim) if os.path.isdir(anim) else ("card", "board"))
        for s in segs:
            if s["line"] in before:
                anim = os.path.join(cards, f"{before[s['line']]}_anim")
                items.append(("anim", anim) if os.path.isdir(anim) else ("card", before[s["line"]]))
            items.append(("seg", s))
            if s["line"] in after:
                items.append(("card", after[s["line"]]))
    items.append(("card", "end"))
    if os.path.isdir(os.path.join(cards, "the_end")):
        items.append(("anim", os.path.join(cards, "the_end")))
    return items


def item_seconds(kind, it):
    """Durations are fixed by the cut points, so the timeline is known before rendering."""
    if kind == "intro":
        return media_seconds(it)
    if kind == "anim":
        return len([f for f in os.listdir(it) if f.endswith(".png")]) / FPS
    if kind == "card":
        return round(CARD_SECONDS["scene" if it.startswith("scene") else it] * FPS) / FPS
    return round((it["end"] - it["start"]) * FPS) / FPS


def write_timeline(items, path):
    out, t = [], 0.0
    for kind, it in items:
        d = item_seconds(kind, it)
        entry = {"kind": kind, "start": round(t, 4), "dur": round(d, 4)}
        if kind == "seg":
            entry["line"] = it["line"]
        else:
            entry["name"] = os.path.basename(str(it))
        out.append(entry)
        t += d
    json.dump(out, open(path, "w"), indent=1)


def build(edl_path, cards, work, out_path, intro=None):
    edl = json.load(open(edl_path))["segments"]
    os.makedirs(work, exist_ok=True)

    items = make_items(edl, cards, intro)
    seconds = item_seconds

    # durations are fixed by the cut points, so the timeline is known before rendering
    jobs, concat = [], []
    for kind, it in items:
        if kind == "intro":
            key = f"intro_{os.path.basename(it)}_{os.path.getsize(it)}"
        elif kind == "anim":
            newest = max(os.path.getmtime(os.path.join(it, f)) for f in os.listdir(it))
            key = f"anim_{os.path.basename(it)}_{int(newest)}"
        elif kind == "card":
            key = f"card_{it}_{seconds(kind, it):.3f}"
        else:
            import hashlib
            chain = hashlib.md5(segment_vf(it["clip"]).encode()).hexdigest()[:8]
            key = f"seg_{os.path.basename(it['clip'])}_{it['start']:.3f}_{it['end']:.3f}_{chain}"
        path = os.path.join(work, re.sub(r"[^\w.-]", "_", key) + ".mkv")
        concat.append(path)
        if not os.path.exists(path):
            jobs.append((kind, it, path))
    print(f"rendering {len(jobs)} of {len(items)} pieces", flush=True)

    def job(j):
        kind, it, path = j
        tmp = path + ".part.mkv"
        if kind == "intro":
            render_intro(it, tmp)
        elif kind == "anim":
            render_anim(it, tmp)
        elif kind == "card":
            render_card(os.path.join(cards, f"{it}.png"), seconds(kind, it), tmp)
        else:
            render_segment(it, tmp)
        os.replace(tmp, path)
        return path
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(3) as ex:
        for k, _ in enumerate(ex.map(job, jobs), 1):
            if k % 10 == 0 or k == len(jobs):
                print(f"  rendered {k}/{len(jobs)}", flush=True)

    events, t = [], 0.0
    prev_speaker, scene_spans, runs = None, {}, []   # runs: unbroken stretches of one scene
    for kind, it in items:
        d = seconds(kind, it)
        if kind in ("card", "intro", "anim"):
            prev_speaker = None
            runs.append(None)
        else:
            n = scene_num(it)
            scene_spans.setdefault(n, [t, t + d])[1] = t + d
            if runs and runs[-1] and runs[-1][0] == n:
                runs[-1][2] = t + d
            else:
                runs.append([n, t, t + d])
            for s0, s1, txt in rx.seg_events(it, t):
                events.append((3, s0, s1, "Sub", rx.wrap2(txt)))
            events += chip_events(t, t + d, it["speaker"], it["speaker"] != prev_speaker)
            prev_speaker = it["speaker"]
        t += d
    print(f"timeline: {t / 60:.2f} min", flush=True)

    for r in runs:
        if r:
            events += scene_chip_events(r[1], r[2], r[0])
    for n, (s0, s1) in scene_spans.items():
        if n in BANNERS:
            text, color, secs = BANNERS[n]
            events += banner_events(s0 + 0.2, min(s1, s0 + secs), text, color)

    write_timeline(items, os.path.join(work, "timeline.json"))
    ass_path = os.path.join(work, "overlay.ass")
    with open(ass_path, "w", encoding="utf-8") as f:
        f.write(ASS_HEAD)
        for layer, s0, s1, style, text in sorted(events, key=lambda e: (e[1], e[0])):
            f.write(f"Dialogue: {layer},{ts(s0)},{ts(s1)},{style},,0,0,0,,{text}\n")
    srt_events = [e for e in events if e[3] == "Sub"]
    with open(os.path.splitext(out_path)[0] + ".srt", "w", encoding="utf-8") as f:
        for i, (_, s0, s1, _, text) in enumerate(sorted(srt_events, key=lambda e: e[1]), 1):
            f.write(f"{i}\n{rx.ts_srt(s0)} --> {rx.ts_srt(s1)}\n{text.replace(chr(92) + 'N', chr(10))}\n\n")

    # join the pieces frame by frame and sample by sample (concat filter), so picture and
    # sound cannot drift; the concat demuxer rounds every piece to whole milliseconds and
    # lets the two streams slide apart over many pieces
    esc = ass_path.replace("\\", "/").replace(":", "\\:").replace("'", "\\'")
    cmd = ["ffmpeg", "-v", "error", "-stats", "-y"]
    for c in concat:
        cmd += ["-i", c]
    # every piece is forced to exactly its planned number of frames and samples (the
    # encoder can drop the last ~20 ms of audio, and interpolated clips can end a frame or
    # two early), so overlays timed from the plan stay on their words to the last frame
    per_frame = 48000 // FPS
    fc = ""
    for i, (kind, it) in enumerate(items):
        n = round(seconds(kind, it) * FPS)
        # fps with start_time=0 fills a late first frame by repeating it, instead of
        # shifting the picture ahead of its sound
        fc += (f"[{i}:v:0]fps={FPS}:start_time=0,tpad=stop_mode=clone:stop_duration=1,"
               f"trim=end_frame={n},setpts=PTS-STARTPTS[v{i}];"
               f"[{i}:a:0]asetpts=PTS-STARTPTS,apad,atrim=end_sample={n * per_frame},"
               f"asetpts=PTS-STARTPTS[a{i}];")
    fc += "".join(f"[v{i}][a{i}]" for i in range(len(concat)))
    fc += f"concat=n={len(concat)}:v=1:a=1[vc][ac];[vc]ass='{esc}'[vout];"
    fc += "[ac]alimiter=limit=0.89:level=false[aout]"
    script = os.path.join(work, "final_filter.txt")
    with open(script, "w") as f:
        f.write(fc)
    cmd += ["-filter_complex_script", script, "-map", "[vout]", "-map", "[aout]",
            "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-maxrate", "8M", "-bufsize", "16M",
            "-profile:v", "high", "-pix_fmt", "yuv420p", "-color_primaries", "bt709",
            "-color_trc", "bt709", "-colorspace", "bt709", "-r", str(FPS),
            "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", out_path]
    run(cmd)
    print(f"wrote {out_path}: {t / 60:.2f} min, {len(srt_events)} subtitles")


if __name__ == "__main__":
    if len(sys.argv) not in (5, 6):
        sys.exit(__doc__)
    build(*sys.argv[1:6])
