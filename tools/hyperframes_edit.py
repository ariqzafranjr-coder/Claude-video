#!/usr/bin/env python3
"""Build a HyperFrames composition for one talking-head clip: word-highlighted subtitles,
zooms only where the plan asks, and sound effects placed under the voice.

  python3 tools/hyperframes_edit.py stt.json plan.json PROJECT_DIR/index.html

stt.json  - ElevenLabs Scribe output (words with start/end).
plan.json - {"duration": s, "video": "assets/video.mp4", "voice": "assets/voice.wav",
             "zooms": [{"at", "in", "scale", "origin", "until", "out", "ease"}],
             "sfx":   [{"at", "src", "volume"}]}
The video plays muted; the cleaned voice is its own <audio> at volume 1, so every sound
effect's data-volume is relative to the voice.
"""
import html
import json
import sys

MAX_WORDS, GAP, HOLD = 5, 0.6, 0.7


def phrases(words):
    out, cur = [], []
    for w in words:
        # a comma ends a phrase only once it has two words, so "Takpa, takpa," stays together
        if cur and (len(cur) >= MAX_WORDS or w["start"] - cur[-1]["end"] > GAP
                    or cur[-1]["text"][-1] in ".?!" or (cur[-1]["text"][-1] == "," and len(cur) >= 2)):
            out.append(cur)
            cur = []
        cur.append(w)
    return out + ([cur] if cur else [])


def build(stt, plan):
    words = [w for w in stt["words"] if w["type"] == "word"]
    groups = phrases(words)
    caps, js = [], []
    for i, g in enumerate(groups):
        start = g[0]["start"] - 0.05
        nxt = groups[i + 1][0]["start"] - 0.05 if i + 1 < len(groups) else plan["duration"]
        end = min(g[-1]["end"] + HOLD, nxt) if i + 1 < len(groups) else nxt   # last line holds to the end
        spans = "".join(
            f'<span class="w" id="w{i}_{k}">{html.escape(w["text"])}</span> ' for k, w in enumerate(g))
        caps.append(f'<div class="cap clip" id="c{i}" data-start="{start:.3f}" '
                    f'data-duration="{end - start:.3f}" data-track-index="2">{spans.strip()}</div>')
        js.append(f'tl.fromTo("#c{i}",{{opacity:0,scale:0.92,y:12}},'
                  f'{{opacity:1,scale:1,y:0,duration:0.14,ease:"back.out(2)"}},{start:.3f});')
        for k, w in enumerate(g):
            js.append(f'tl.to("#w{i}_{k}",{{color:"#FFD84D",scale:1.05,duration:0.06}},{w["start"]:.3f});')
            if k < len(g) - 1:   # the phrase's last word stays lit until the phrase goes
                js.append(f'tl.to("#w{i}_{k}",{{color:"#fff",scale:1,duration:0.08}},{g[k + 1]["start"]:.3f});')

    for z in plan["zooms"]:
        js.append(f'tl.set("#cam",{{transformOrigin:"{z["origin"]}"}},{z["at"] - 0.01:.3f});')
        js.append(f'tl.to("#cam",{{scale:{z["scale"]},duration:{z["in"]},ease:"{z["ease"]}"}},{z["at"]:.3f});')
        js.append(f'tl.to("#cam",{{scale:1,duration:{z["out"]},ease:"power2.inOut"}},{z["until"]:.3f});')

    sfx = "\n      ".join(
        f'<audio id="s{i}" src="{s["src"]}" data-start="{s["at"]:.3f}" data-duration="{s.get("len", 2):.3f}" '
        f'data-volume="{s["volume"]}" data-track-index="{4 + i % 2}"></audio>'
        for i, s in enumerate(plan["sfx"]))
    d = plan["duration"]
    return f"""<!doctype html>
<html lang="ms">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      * {{ margin: 0; padding: 0; box-sizing: border-box; }}
      html, body {{ width: 1920px; height: 1080px; overflow: hidden; background: #000; }}
      #root {{ position: relative; width: 100%; height: 100%; overflow: hidden; }}
      #cam, #v {{ position: absolute; inset: 0; width: 1920px; height: 1080px; }}
      #v {{ object-fit: cover; }}
      .cap {{
        position: absolute; left: 160px; right: 160px; bottom: 90px;
        text-align: center; font-family: "Inter", sans-serif; font-weight: 900;
        font-size: 68px; line-height: 1.15; color: #fff; letter-spacing: -0.01em;
        -webkit-text-stroke: 3px #111; paint-order: stroke fill;
        text-shadow: 0 6px 18px rgba(0, 0, 0, 0.55);
      }}
      .w {{ display: inline-block; margin: 0 0.09em; }}
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="{d}" data-width="1920" data-height="1080">
      <div id="cam">
        <video id="v" class="clip" src="{plan["video"]}" muted data-start="0" data-duration="{d}" data-track-index="0"></video>
      </div>
      <audio id="voice" src="{plan["voice"]}" data-start="0" data-duration="{d}" data-volume="1" data-track-index="1"></audio>
      {sfx}
      {chr(10).join("      " + c for c in caps).lstrip()}
    </div>
    <script>
      const tl = gsap.timeline({{ paused: true }});
      {chr(10).join("      " + j for j in js).lstrip()}
      tl.set({{}}, {{}}, {d});
      window.__timelines = window.__timelines || {{}};
      window.__timelines["main"] = tl;
      tl.seek(0);
    </script>
  </body>
</html>
"""


if __name__ == "__main__":
    stt, plan = (json.load(open(p)) for p in sys.argv[1:3])
    g = phrases([w for w in stt["words"] if w["type"] == "word"])
    assert all(1 <= len(p) <= MAX_WORDS for p in g), "phrase sizes"
    open(sys.argv[3], "w").write(build(stt, plan))
    print(f"{len(g)} subtitle phrases, {len(plan['zooms'])} zooms, {len(plan['sfx'])} sound effects")
